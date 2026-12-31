import React, { useState } from 'react';
import { CalendarPlus, Check, Clock, MapPin, Plus, Sparkles, Trash2 } from 'lucide-react';
import type { FamilyMember, FamilyWorkspace, HangoutPlan, RSVPStatus } from '../../types';
import { formatCurrency, formatDateShort, formatTime12h, generateId, getTodayStr } from '../../utils/helpers';
import { findCommonFreeSlots } from '../../utils/intelligence';
import { AvatarDot, EmptyState, Label, Modal, Panel, Pill, SectionTitle, btnPrimary, btnSecondary, inputCls } from '../common/UIPrimitives';

interface HangoutsViewProps {
  data: FamilyWorkspace;
  viewer: FamilyMember;
  onUpdate: (updater: (prev: FamilyWorkspace) => FamilyWorkspace) => void;
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const HangoutsView: React.FC<HangoutsViewProps> = ({ data, viewer, onUpdate, onToast }) => {
  const today = getTodayStr();
  const plans = data.hangouts || [];
  const sym = data.family.currencySymbol;
  const [createOpen, setCreateOpen] = useState(false);

  const [title, setTitle] = useState('');
  const [activityType, setActivityType] = useState<HangoutPlan['activityType']>('dinner');
  const [preferredDate, setPreferredDate] = useState(today);
  const [preferredTime, setPreferredTime] = useState('19:00');
  const [locationSuggestion, setLocationSuggestion] = useState('');
  const [budget, setBudget] = useState('');
  const [spontaneous, setSpontaneous] = useState(false);

  const freeRightNow = data.members.filter((m) => {
    const st = data.availability[m.id]?.status;
    return st === 'Available' || st === 'Available to talk' || st === 'At home';
  });

  const commonSlots = findCommonFreeSlots(data, today).slice(0, 4);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const plan: HangoutPlan = {
      id: generateId('hang'),
      familyId: data.family.id,
      title: title.trim(),
      activityType,
      preferredDate,
      preferredTime,
      locationSuggestion: locationSuggestion.trim() || undefined,
      budgetPerPerson: budget ? Number(budget) : undefined,
      invitedMemberIds: data.members.map((m) => m.id),
      rsvp: { [viewer.id]: 'going' },
      status: 'planning',
      spontaneous,
      createdByMemberId: viewer.id,
      createdAt: new Date().toISOString(),
    };
    onUpdate((prev) => ({ ...prev, hangouts: [plan, ...(prev.hangouts || [])] }));
    setTitle('');
    setLocationSuggestion('');
    setBudget('');
    setSpontaneous(false);
    setCreateOpen(false);
    onToast('Hangout plan created.', 'success');
  };

  const setRsvp = (planId: string, status: RSVPStatus) => {
    onUpdate((prev) => ({
      ...prev,
      hangouts: (prev.hangouts || []).map((p) =>
        p.id === planId ? { ...p, rsvp: { ...p.rsvp, [viewer.id]: status } } : p
      ),
    }));
  };

  const approveToCalendar = (plan: HangoutPlan) => {
    if (plan.linkedEventId) return onToast('Already added to Calendar.', 'info');
    const evId = generateId('ev');
    const endH = Math.min(23, Number(plan.preferredTime.split(':')[0] || 19) + 2);
    const endTime = `${String(endH).padStart(2, '0')}:${plan.preferredTime.split(':')[1] || '00'}`;
    onUpdate((prev) => ({
      ...prev,
      hangouts: (prev.hangouts || []).map((p) =>
        p.id === plan.id ? { ...p, status: 'confirmed', linkedEventId: evId } : p
      ),
      events: [
        ...prev.events,
        {
          id: evId,
          familyId: prev.family.id,
          title: plan.title,
          location: plan.locationSuggestion,
          date: plan.preferredDate,
          startTime: plan.preferredTime,
          endTime,
          category: 'family',
          visibility: 'family',
          visibleToMemberIds: [],
          participantMemberIds: plan.invitedMemberIds,
          rsvp: plan.rsvp,
          recurrence: 'none',
          reminderMinutes: 60,
          createdByMemberId: viewer.id,
          createdAt: new Date().toISOString(),
        },
      ],
    }));
    onToast(`Approved "${plan.title}" and added to Calendar.`, 'success');
  };

  return (
    <div className="space-y-5 animate-subtle">
      <SectionTitle
        title="Hangout Planner"
        subtitle={`Fast group activity planning and spontaneous availability for ${data.family.name}.`}
        action={
          <button onClick={() => setCreateOpen(true)} className={btnPrimary}>
            <Plus className="w-4 h-4" /> Start a Plan
          </button>
        }
      />

      {/* Who's free right now? + Common free slots */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Panel className="p-4 space-y-2.5">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-accent" />
            <h2 className="text-xs font-semibold text-ink">Who’s free right now?</h2>
          </div>
          {freeRightNow.length === 0 ? (
            <p className="text-xs text-muted">No one has opted into Available / At home right now.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {freeRightNow.map((m) => (
                <div key={m.id} className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-full bg-subtle border border-line text-xs">
                  <AvatarDot initials={m.initials} color={m.color} size="xs" />
                  <span className="font-medium text-ink">{m.name}</span>
                  <span className="text-faint">{data.availability[m.id]?.status}</span>
                </div>
              ))}
            </div>
          )}
        </Panel>

        <Panel className="p-4 space-y-2.5">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-blueaccent" />
            <h2 className="text-xs font-semibold text-ink">Common free windows today</h2>
          </div>
          {commonSlots.length === 0 ? (
            <p className="text-xs text-muted">Schedules overlap across today’s open slots.</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {commonSlots.map((s) => (
                <button
                  key={s.startTime}
                  onClick={() => {
                    setPreferredDate(today);
                    setPreferredTime(s.startTime);
                    setCreateOpen(true);
                  }}
                  className="px-2.5 py-1 rounded-full border border-line bg-bg hover:border-accent/50 text-xs text-ink transition"
                >
                  {s.label}
                </button>
              ))}
            </div>
          )}
        </Panel>
      </div>

      {plans.length === 0 ? (
        <EmptyState
          icon={<CalendarPlus className="w-5 h-5" />}
          title="No group plans yet"
          description="Pitch a movie night, dinner, gaming session, or weekend outing."
          actionLabel="Start a Plan"
          onAction={() => setCreateOpen(true)}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {plans.map((p) => {
            const myRsvp = p.rsvp[viewer.id] || 'pending';
            const goingCount = Object.values(p.rsvp).filter((s) => s === 'going').length;
            return (
              <Panel key={p.id} className="p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5 mb-1">
                      <Pill tone={p.status === 'confirmed' ? 'accent' : 'amber'}>{p.status}</Pill>
                      <Pill>{p.activityType}</Pill>
                      {p.spontaneous && <Pill tone="blue">Spontaneous</Pill>}
                    </div>
                    <h3 className="text-sm font-semibold text-ink">{p.title}</h3>
                    <div className="text-xs text-muted mt-0.5 flex flex-wrap items-center gap-2">
                      <span>{formatDateShort(p.preferredDate, today)} at {formatTime12h(p.preferredTime)}</span>
                      {p.locationSuggestion && <span className="inline-flex items-center gap-1"><MapPin className="w-3 h-3" /> {p.locationSuggestion}</span>}
                      {p.budgetPerPerson ? <span>~{formatCurrency(p.budgetPerPerson, sym)}/person</span> : null}
                    </div>
                  </div>
                  {(viewer.role === 'admin' || p.createdByMemberId === viewer.id) && (
                    <button onClick={() => onUpdate((prev) => ({ ...prev, hangouts: (prev.hangouts || []).filter((x) => x.id !== p.id) }))} className="text-faint hover:text-danger">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-line">
                  <div className="flex gap-1.5">
                    {(['going', 'maybe', 'declined'] as RSVPStatus[]).map((r) => (
                      <button
                        key={r}
                        onClick={() => setRsvp(p.id, r)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-medium capitalize border transition ${
                          myRsvp === r ? 'bg-accent text-accent-text border-accent' : 'bg-bg border-line text-muted hover:text-ink'
                        }`}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-faint">{goingCount} going</span>
                    {p.linkedEventId ? (
                      <Pill tone="accent"><Check className="w-3 h-3" /> On Calendar</Pill>
                    ) : (
                      <button onClick={() => approveToCalendar(p)} className={btnSecondary}>
                        <CalendarPlus className="w-3.5 h-3.5" /> Confirm
                      </button>
                    )}
                  </div>
                </div>
              </Panel>
            );
          })}
        </div>
      )}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Start a hangout plan">
        <form onSubmit={handleCreate} className="space-y-3">
          <div><Label>Plan title</Label><input className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g., Friday Night Pizza & Movie" required /></div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <Label>Type</Label>
              <select className={inputCls} value={activityType} onChange={(e) => setActivityType(e.target.value as any)}>
                {['movie', 'dinner', 'restaurant', 'shopping', 'sports', 'gaming', 'outing', 'birthday', 'custom'].map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div><Label>Budget / person ({sym})</Label><input type="number" className={inputCls} value={budget} onChange={(e) => setBudget(e.target.value)} /></div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div><Label>Date</Label><input type="date" className={inputCls} value={preferredDate} onChange={(e) => setPreferredDate(e.target.value)} /></div>
            <div><Label>Time</Label><input type="time" className={inputCls} value={preferredTime} onChange={(e) => setPreferredTime(e.target.value)} /></div>
          </div>
          <div><Label>Location suggestion</Label><input className={inputCls} value={locationSuggestion} onChange={(e) => setLocationSuggestion(e.target.value)} placeholder="Optional" /></div>
          <label className="inline-flex items-center gap-2 text-xs text-ink cursor-pointer">
            <input type="checkbox" checked={spontaneous} onChange={(e) => setSpontaneous(e.target.checked)} className="accent-accent" />
            Mark as spontaneous (“Free right now?”)
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setCreateOpen(false)} className={btnSecondary}>Cancel</button>
            <button type="submit" className={btnPrimary}>Create Plan</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

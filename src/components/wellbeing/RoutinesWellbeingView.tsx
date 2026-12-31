import React, { useEffect, useState } from 'react';
import { Droplets, Heart, Play, Plus, Pause, RotateCcw, Sun, Timer } from 'lucide-react';
import type { FamilyMember, FamilyWorkspace, WellbeingState } from '../../types';
import { generateId, getTodayStr } from '../../utils/helpers';
import { AnalogSunsetSection } from './AnalogSunsetSection';
import { Panel, Pill, SectionTitle, btnPrimary, btnSecondary, inputCls } from '../common/UIPrimitives';

interface RoutinesWellbeingViewProps {
  data: FamilyWorkspace;
  viewer: FamilyMember;
  onUpdate: (updater: (prev: FamilyWorkspace) => FamilyWorkspace) => void;
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const DEFAULT_WB: WellbeingState = {
  hydrationTargetGlasses: 8,
  hydrationByDate: {},
  gratitudeEntries: [],
  moodEntries: [],
  reflections: [],
  quietHours: { enabled: false, startTime: '22:00', endTime: '07:00' },
  focusSessions: [],
};

export const RoutinesWellbeingView: React.FC<RoutinesWellbeingViewProps> = ({ data, viewer, onUpdate, onToast }) => {
  const today = getTodayStr();
  const wb = data.wellbeing || DEFAULT_WB;
  const glasses = wb.hydrationByDate[today]?.[viewer.id] || 0;

  const [gratitude, setGratitude] = useState('');
  const [gratShared, setGratShared] = useState(false);
  const [mood, setMood] = useState<'calm' | 'happy' | 'focused' | 'tired' | 'stressed'>('calm');
  const [moodNote, setMoodNote] = useState('');

  // Focus Timer (25 min default Pomodoro)
  const [focusTitle, setFocusTitle] = useState('Study / Focus session');
  const [focusSec, setFocusSec] = useState(25 * 60);
  const [focusRunning, setFocusRunning] = useState(false);

  useEffect(() => {
    if (!focusRunning) return;
    const id = window.setInterval(() => {
      setFocusSec((prev) => {
        if (prev <= 1) {
          setFocusRunning(false);
          onUpdate((ws) => {
            const base = ws.wellbeing || DEFAULT_WB;
            return {
              ...ws,
              wellbeing: {
                ...base,
                focusSessions: [
                  { id: generateId('foc'), title: focusTitle, durationMin: 25, hostMemberId: viewer.id, participantMemberIds: [viewer.id], completedAt: new Date().toISOString() },
                  ...base.focusSessions,
                ],
              },
            };
          });
          onToast('Focus session completed!', 'success');
          return 25 * 60;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [focusRunning, focusTitle, onToast, onUpdate, viewer.id]);

  const updateHydration = (delta: number) => {
    const nextVal = Math.max(0, Math.min(20, glasses + delta));
    onUpdate((prev) => {
      const base = prev.wellbeing || DEFAULT_WB;
      const day = base.hydrationByDate[today] || {};
      return {
        ...prev,
        wellbeing: { ...base, hydrationByDate: { ...base.hydrationByDate, [today]: { ...day, [viewer.id]: nextVal } } },
      };
    });
  };

  const todayEvents = data.events.filter((e) => e.date === today).length;
  const myPending = data.tasks.filter((t) => !t.completed && (t.assignedMemberIds.includes(viewer.id) || t.ownerMemberId === viewer.id)).length;
  const mm = String(Math.floor(focusSec / 60)).padStart(2, '0');
  const ss = String(focusSec % 60).padStart(2, '0');

  return (
    <div className="space-y-5 animate-subtle">
      <SectionTitle
        title="Routines & Wellbeing"
        subtitle="Analog Sunset, Morning Launch, hydration, focus sessions, and private reflection journals."
      />

      {/* Morning Launch + Hydration + Focus Timer */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Panel className="p-4 space-y-2">
          <div className="flex items-center gap-2">
            <Sun className="w-4 h-4 text-accent" />
            <h2 className="text-xs font-semibold text-ink">Morning Launch</h2>
          </div>
          <p className="text-xs text-muted">Today: <strong className="text-ink">{todayEvents}</strong> event{todayEvents !== 1 ? 's' : ''} · <strong className="text-ink">{myPending}</strong> pending task{myPending !== 1 ? 's' : ''}.</p>
          <p className="text-[11px] text-faint">Quiet hours: {wb.quietHours?.enabled ? `${wb.quietHours.startTime} – ${wb.quietHours.endTime}` : 'Off'}</p>
        </Panel>

        <Panel className="p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-ink"><Droplets className="w-4 h-4 text-blueaccent" /> Hydration</span>
            <Pill tone="blue">{glasses}/{wb.hydrationTargetGlasses} glasses</Pill>
          </div>
          <div className="h-1.5 rounded-full bg-subtle overflow-hidden">
            <div className="h-full bg-blueaccent rounded-full transition-all" style={{ width: `${Math.min(100, Math.round((glasses / wb.hydrationTargetGlasses) * 100))}%` }} />
          </div>
          <div className="flex gap-2">
            <button onClick={() => updateHydration(-1)} className={btnSecondary}>−1</button>
            <button onClick={() => updateHydration(1)} className={btnPrimary}><Plus className="w-3.5 h-3.5" /> Glass</button>
          </div>
        </Panel>

        <Panel className="p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-ink"><Timer className="w-4 h-4 text-amberaccent" /> Focus Session</span>
            <span className="text-sm font-mono font-semibold text-ink">{mm}:{ss}</span>
          </div>
          <input className={`${inputCls} text-xs py-1.5`} value={focusTitle} onChange={(e) => setFocusTitle(e.target.value)} />
          <div className="flex gap-2">
            <button onClick={() => setFocusRunning(!focusRunning)} className={btnPrimary}>
              {focusRunning ? <><Pause className="w-3.5 h-3.5" /> Pause</> : <><Play className="w-3.5 h-3.5" /> Start</>}
            </button>
            <button onClick={() => { setFocusRunning(false); setFocusSec(25 * 60); }} className={btnSecondary}>
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </Panel>
      </div>

      {/* Analog Sunset Evening Wind-Down */}
      <AnalogSunsetSection data={data} viewer={viewer} onUpdate={onUpdate} onToast={onToast} />

      {/* Gratitude & Private Mood Check-In */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Panel className="p-5 space-y-3">
          <h2 className="text-sm font-semibold text-ink flex items-center gap-2"><Heart className="w-4 h-4 text-accent" /> Gratitude Journal</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!gratitude.trim()) return;
              onUpdate((prev) => {
                const base = prev.wellbeing || DEFAULT_WB;
                return {
                  ...prev,
                  wellbeing: {
                    ...base,
                    gratitudeEntries: [
                      { id: generateId('grat'), memberId: viewer.id, date: today, text: gratitude.trim(), visibility: gratShared ? 'family' : 'private', createdAt: new Date().toISOString() },
                      ...base.gratitudeEntries,
                    ],
                  },
                };
              });
              setGratitude('');
              onToast('Gratitude note saved.', 'success');
            }}
            className="space-y-2"
          >
            <textarea rows={2} className={inputCls} placeholder="One small thing you are grateful for today..." value={gratitude} onChange={(e) => setGratitude(e.target.value)} />
            <div className="flex items-center justify-between">
              <label className="inline-flex items-center gap-1.5 text-xs text-muted cursor-pointer">
                <input type="checkbox" checked={gratShared} onChange={(e) => setGratShared(e.target.checked)} className="accent-accent" />
                Share with group
              </label>
              <button type="submit" className={btnPrimary}>Save</button>
            </div>
          </form>
          <div className="space-y-1.5 pt-2 border-t border-line">
            {wb.gratitudeEntries
              .filter((g) => g.memberId === viewer.id || g.visibility === 'family')
              .slice(0, 4)
              .map((g) => (
                <div key={g.id} className="text-xs text-muted">
                  <strong className="text-ink">{data.members.find((m) => m.id === g.memberId)?.name}:</strong> {g.text}
                </div>
              ))}
          </div>
        </Panel>

        <Panel className="p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-ink">Private Mood Check-In</h2>
            <Pill>Private by default</Pill>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(['calm', 'happy', 'focused', 'tired', 'stressed'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMood(m)}
                className={`px-3 py-1 rounded-full text-xs capitalize border transition ${
                  mood === m ? 'bg-accent text-accent-text border-accent' : 'bg-bg border-line text-muted'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
          <input className={`${inputCls} text-xs`} placeholder="Optional private note..." value={moodNote} onChange={(e) => setMoodNote(e.target.value)} />
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                onUpdate((prev) => {
                  const base = prev.wellbeing || DEFAULT_WB;
                  return {
                    ...prev,
                    wellbeing: {
                      ...base,
                      moodEntries: [
                        { id: generateId('mood'), memberId: viewer.id, date: today, mood, note: moodNote.trim() || undefined, shared: false, createdAt: new Date().toISOString() },
                        ...base.moodEntries,
                      ],
                    },
                  };
                });
                setMoodNote('');
                onToast('Private mood check-in logged.', 'success');
              }}
              className={btnSecondary}
            >
              Log Check-In
            </button>
          </div>
          <p className="text-[11px] text-faint">Mood journaling is strictly personal and voluntary (no medical claims).</p>
        </Panel>
      </div>
    </div>
  );
};

import React, { useState } from 'react';
import { CalendarPlus, Check, Compass, MapPin, Plus, ThumbsUp, Trash2 } from 'lucide-react';
import type { FamilyMember, FamilyWorkspace, NavSection, TripPlan } from '../../types';
import { formatCurrency, generateId, getTodayStr } from '../../utils/helpers';
import { EmptyState, Label, Modal, Panel, Pill, SectionTitle, btnPrimary, btnSecondary, inputCls } from '../common/UIPrimitives';

interface TripsViewProps {
  data: FamilyWorkspace;
  viewer: FamilyMember;
  onUpdate: (updater: (prev: FamilyWorkspace) => FamilyWorkspace) => void;
  onNavigate: (section: NavSection) => void;
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const TripsView: React.FC<TripsViewProps> = ({ data, viewer, onUpdate, onNavigate, onToast }) => {
  const trips = data.trips || [];
  const sym = data.family.currencySymbol;
  const [selectedId, setSelectedId] = useState<string | null>(trips[0]?.id || null);
  const [createOpen, setCreateOpen] = useState(false);

  // Create form
  const [title, setTitle] = useState('');
  const [destination, setDestination] = useState('');
  const [startDate, setStartDate] = useState(getTodayStr());
  const [endDate, setEndDate] = useState(getTodayStr());
  const [budgetLimit, setBudgetLimit] = useState('');
  const [accommodation, setAccommodation] = useState('');
  const [transport, setTransport] = useState('');
  const [bookingNotes, setBookingNotes] = useState('');

  // Inline add states inside selected trip
  const [itinTitle, setItinTitle] = useState('');
  const [itinDate, setItinDate] = useState('');
  const [itinTime, setItinTime] = useState('09:00');
  const [actTitle, setActTitle] = useState('');
  const [actCost, setActCost] = useState('');
  const [packLabel, setPackLabel] = useState('');
  const [estLabel, setEstLabel] = useState('');
  const [estAmount, setEstAmount] = useState('');

  const active = trips.find((t) => t.id === selectedId) || trips[0] || null;

  const handleCreateTrip = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !destination.trim()) return;
    const trip: TripPlan = {
      id: generateId('trip'),
      familyId: data.family.id,
      title: title.trim(),
      destination: destination.trim(),
      startDate,
      endDate: endDate >= startDate ? endDate : startDate,
      participantMemberIds: data.members.map((m) => m.id),
      budgetLimit: budgetLimit ? Number(budgetLimit) : undefined,
      accommodation: accommodation.trim() || undefined,
      transport: transport.trim() || undefined,
      bookingNotes: bookingNotes.trim() || undefined,
      itinerary: [],
      activities: [],
      packingList: [],
      estimates: [],
      status: 'planning',
      createdByMemberId: viewer.id,
      createdAt: new Date().toISOString(),
    };
    onUpdate((prev) => ({ ...prev, trips: [trip, ...(prev.trips || [])] }));
    setSelectedId(trip.id);
    setCreateOpen(false);
    setTitle('');
    setDestination('');
    setBudgetLimit('');
    setAccommodation('');
    setTransport('');
    setBookingNotes('');
    onToast('Trip plan created.', 'success');
  };

  const patchTrip = (tripId: string, fn: (t: TripPlan) => TripPlan) => {
    onUpdate((prev) => ({
      ...prev,
      trips: (prev.trips || []).map((t) => (t.id === tripId ? fn(t) : t)),
    }));
  };

  const convertActivityToEvent = (trip: TripPlan, actId: string) => {
    const act = trip.activities.find((a) => a.id === actId);
    if (!act) return;
    const evId = generateId('ev');
    const date = act.date || trip.startDate;
    onUpdate((prev) => ({
      ...prev,
      trips: (prev.trips || []).map((t) =>
        t.id === trip.id
          ? {
              ...t,
              activities: t.activities.map((a) => (a.id === actId ? { ...a, status: 'approved', linkedEventId: evId } : a)),
            }
          : t
      ),
      events: [
        ...prev.events,
        {
          id: evId,
          familyId: prev.family.id,
          title: `${act.title} (${trip.destination})`,
          location: trip.destination,
          date,
          startTime: '10:00',
          endTime: '12:00',
          category: 'trip',
          visibility: 'family',
          visibleToMemberIds: [],
          participantMemberIds: trip.participantMemberIds,
          rsvp: { [viewer.id]: 'going' },
          recurrence: 'none',
          reminderMinutes: 60,
          createdByMemberId: viewer.id,
          linkedTripId: trip.id,
          createdAt: new Date().toISOString(),
        },
      ],
    }));
    onToast(`Added "${act.title}" to Calendar.`, 'success');
  };

  const totalEstimates = active ? active.estimates.reduce((s, e) => s + e.amount, 0) : 0;

  return (
    <div className="space-y-5 animate-subtle">
      <SectionTitle
        title="Trip Planner"
        subtitle={`Plan itineraries, vote on activities, pack together, and track budgets for ${data.family.name}.`}
        action={
          <button onClick={() => setCreateOpen(true)} className={btnPrimary}>
            <Plus className="w-4 h-4" /> New Trip
          </button>
        }
      />

      {!active ? (
        <EmptyState
          icon={<Compass className="w-5 h-5" />}
          title="No trips planned yet"
          description="Create a shared trip to coordinate destinations, stays, packing lists, and activity votes."
          actionLabel="Plan a Trip"
          onAction={() => setCreateOpen(true)}
        />
      ) : (
        <div className="space-y-4">
          {/* Trip selector pills */}
          {trips.length > 1 && (
            <div className="flex gap-2 overflow-x-auto pb-1">
              {trips.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setSelectedId(t.id)}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium border whitespace-nowrap transition ${
                    active.id === t.id ? 'bg-accent text-accent-text border-accent' : 'bg-surface border-line text-muted hover:text-ink'
                  }`}
                >
                  {t.title}
                </button>
              ))}
            </div>
          )}

          {/* Trip Overview Card */}
          <Panel className="p-5 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <Pill tone="accent">{active.status}</Pill>
                  <span className="text-xs text-muted flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5" /> {active.destination}
                  </span>
                </div>
                <h2 className="text-lg font-semibold text-ink">{active.title}</h2>
                <p className="text-xs text-muted mt-0.5">{active.startDate} → {active.endDate} · {active.participantMemberIds.length} travellers</p>
              </div>
              <div className="flex items-center gap-2">
                <button onClick={() => onNavigate('memories')} className={btnSecondary}>Memories</button>
                <button
                  onClick={() => {
                    onUpdate((prev) => ({ ...prev, trips: (prev.trips || []).filter((x) => x.id !== active.id) }));
                    setSelectedId(null);
                    onToast('Trip deleted.', 'info');
                  }}
                  className="p-2 rounded-xl text-faint hover:text-danger hover:bg-danger-soft"
                  aria-label="Delete trip"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs pt-2 border-t border-line">
              <div><span className="text-faint block">Accommodation</span><span className="text-ink font-medium">{active.accommodation || 'Not added'}</span></div>
              <div><span className="text-faint block">Transport</span><span className="text-ink font-medium">{active.transport || 'Not added'}</span></div>
              <div>
                <span className="text-faint block">Estimated Budget</span>
                <span className="text-ink font-medium">
                  {formatCurrency(totalEstimates, sym)}{active.budgetLimit ? ` / ${formatCurrency(active.budgetLimit, sym)}` : ''}
                </span>
              </div>
            </div>
            {active.bookingNotes && <p className="text-xs text-muted bg-subtle border border-line rounded-xl px-3 py-2">{active.bookingNotes}</p>}
          </Panel>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Shared Itinerary */}
            <Panel className="p-5 space-y-3">
              <h3 className="text-sm font-semibold text-ink">Itinerary</h3>
              <div className="space-y-2">
                {active.itinerary.length === 0 ? (
                  <p className="text-xs text-muted">No itinerary stops added yet.</p>
                ) : (
                  active.itinerary.map((it) => (
                    <div key={it.id} className="flex items-start justify-between gap-2 text-xs p-2.5 rounded-xl bg-subtle border border-line">
                      <div>
                        <div className="font-medium text-ink">{it.title}</div>
                        <div className="text-faint">{it.dayDate}{it.startTime ? ` · ${it.startTime}` : ''}{it.location ? ` · ${it.location}` : ''}</div>
                      </div>
                      <button onClick={() => patchTrip(active.id, (t) => ({ ...t, itinerary: t.itinerary.filter((x) => x.id !== it.id) }))} className="text-faint hover:text-danger">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!itinTitle.trim()) return;
                  patchTrip(active.id, (t) => ({
                    ...t,
                    itinerary: [...t.itinerary, { id: generateId('ti'), dayDate: itinDate || active.startDate, startTime: itinTime, title: itinTitle.trim() }],
                  }));
                  setItinTitle('');
                }}
                className="flex gap-2"
              >
                <input className={`${inputCls} text-xs flex-1`} placeholder="Add stop..." value={itinTitle} onChange={(e) => setItinTitle(e.target.value)} />
                <input type="date" className={`${inputCls} text-xs w-32`} value={itinDate || active.startDate} onChange={(e) => setItinDate(e.target.value)} />
                <input type="time" className={`${inputCls} text-xs w-24`} value={itinTime} onChange={(e) => setItinTime(e.target.value)} />
                <button type="submit" className={btnSecondary}><Plus className="w-3.5 h-3.5" /></button>
              </form>
            </Panel>

            {/* Activity Suggestions & Voting */}
            <Panel className="p-5 space-y-3">
              <h3 className="text-sm font-semibold text-ink">Activity Ideas &amp; Voting</h3>
              <div className="space-y-2">
                {active.activities.length === 0 ? (
                  <p className="text-xs text-muted">Suggest activities for everyone to vote on.</p>
                ) : (
                  active.activities.map((a) => {
                    const voted = a.voterMemberIds.includes(viewer.id);
                    return (
                      <div key={a.id} className="flex items-center justify-between gap-2 text-xs p-2.5 rounded-xl bg-subtle border border-line">
                        <div className="min-w-0">
                          <div className="font-medium text-ink truncate">{a.title}</div>
                          <div className="text-faint">
                            {a.voterMemberIds.length} vote{a.voterMemberIds.length !== 1 ? 's' : ''}
                            {a.estimatedCost ? ` · ${formatCurrency(a.estimatedCost, sym)}` : ''}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            onClick={() =>
                              patchTrip(active.id, (t) => ({
                                ...t,
                                activities: t.activities.map((x) =>
                                  x.id === a.id
                                    ? {
                                        ...x,
                                        voterMemberIds: voted
                                          ? x.voterMemberIds.filter((id) => id !== viewer.id)
                                          : [...x.voterMemberIds, viewer.id],
                                      }
                                    : x
                                ),
                              }))
                            }
                            className={`px-2 py-1 rounded-lg border text-[11px] inline-flex items-center gap-1 ${
                              voted ? 'bg-accent-soft text-accent border-accent/40' : 'bg-surface border-line text-muted'
                            }`}
                          >
                            <ThumbsUp className="w-3 h-3" /> {a.voterMemberIds.length}
                          </button>
                          {a.linkedEventId ? (
                            <Pill tone="accent">On calendar</Pill>
                          ) : (
                            <button
                              onClick={() => convertActivityToEvent(active, a.id)}
                              className="p-1.5 rounded-lg border border-line bg-surface text-accent hover:bg-accent-soft"
                              title="Add to Calendar"
                            >
                              <CalendarPlus className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!actTitle.trim()) return;
                  patchTrip(active.id, (t) => ({
                    ...t,
                    activities: [
                      ...t.activities,
                      {
                        id: generateId('ta'),
                        title: actTitle.trim(),
                        suggestedByMemberId: viewer.id,
                        estimatedCost: actCost ? Number(actCost) : undefined,
                        voterMemberIds: [viewer.id],
                        status: 'suggested',
                      },
                    ],
                  }));
                  setActTitle('');
                  setActCost('');
                }}
                className="flex gap-2"
              >
                <input className={`${inputCls} text-xs flex-1`} placeholder="Suggest activity..." value={actTitle} onChange={(e) => setActTitle(e.target.value)} />
                <input type="number" className={`${inputCls} text-xs w-24`} placeholder={`Cost ${sym}`} value={actCost} onChange={(e) => setActCost(e.target.value)} />
                <button type="submit" className={btnSecondary}><Plus className="w-3.5 h-3.5" /></button>
              </form>
            </Panel>

            {/* Packing List */}
            <Panel className="p-5 space-y-3">
              <h3 className="text-sm font-semibold text-ink">Packing List</h3>
              <div className="space-y-1.5">
                {active.packingList.map((pk) => (
                  <div key={pk.id} className="flex items-center justify-between gap-2 text-xs py-1">
                    <button
                      onClick={() =>
                        patchTrip(active.id, (t) => ({
                          ...t,
                          packingList: t.packingList.map((x) => (x.id === pk.id ? { ...x, packed: !x.packed } : x)),
                        }))
                      }
                      className="flex items-center gap-2 text-left"
                    >
                      <span
                        className={`w-4 h-4 rounded-md border flex items-center justify-center ${
                          pk.packed ? 'bg-accent border-accent text-accent-text' : 'border-line bg-surface'
                        }`}
                      >
                        {pk.packed && <Check className="w-3 h-3" />}
                      </span>
                      <span className={pk.packed ? 'line-through text-faint' : 'text-ink'}>{pk.label}</span>
                    </button>
                    <button onClick={() => patchTrip(active.id, (t) => ({ ...t, packingList: t.packingList.filter((x) => x.id !== pk.id) }))} className="text-faint hover:text-danger">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!packLabel.trim()) return;
                  patchTrip(active.id, (t) => ({
                    ...t,
                    packingList: [...t.packingList, { id: generateId('tp'), label: packLabel.trim(), packed: false }],
                  }));
                  setPackLabel('');
                }}
                className="flex gap-2"
              >
                <input className={`${inputCls} text-xs flex-1`} placeholder="Add item to pack..." value={packLabel} onChange={(e) => setPackLabel(e.target.value)} />
                <button type="submit" className={btnSecondary}><Plus className="w-3.5 h-3.5" /></button>
              </form>
            </Panel>

            {/* Expense Estimates */}
            <Panel className="p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-ink">Expense Estimates</h3>
                <span className="text-xs font-semibold text-ink">{formatCurrency(totalEstimates, sym)}</span>
              </div>
              <div className="space-y-1.5">
                {active.estimates.map((es) => (
                  <div key={es.id} className="flex items-center justify-between text-xs py-1">
                    <span className="text-ink">{es.label} <span className="text-faint">({es.category})</span></span>
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-ink">{formatCurrency(es.amount, sym)}</span>
                      <button onClick={() => patchTrip(active.id, (t) => ({ ...t, estimates: t.estimates.filter((x) => x.id !== es.id) }))} className="text-faint hover:text-danger">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!estLabel.trim() || !Number(estAmount)) return;
                  patchTrip(active.id, (t) => ({
                    ...t,
                    estimates: [...t.estimates, { id: generateId('te'), category: 'Trip', label: estLabel.trim(), amount: Number(estAmount) }],
                  }));
                  setEstLabel('');
                  setEstAmount('');
                }}
                className="flex gap-2"
              >
                <input className={`${inputCls} text-xs flex-1`} placeholder="Estimate label..." value={estLabel} onChange={(e) => setEstLabel(e.target.value)} />
                <input type="number" className={`${inputCls} text-xs w-24`} placeholder={sym} value={estAmount} onChange={(e) => setEstAmount(e.target.value)} />
                <button type="submit" className={btnSecondary}><Plus className="w-3.5 h-3.5" /></button>
              </form>
            </Panel>
          </div>
        </div>
      )}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Plan a new trip">
        <form onSubmit={handleCreateTrip} className="space-y-3">
          <div><Label>Trip name</Label><input className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g., Goa Weekend" required /></div>
          <div><Label>Destination</Label><input className={inputCls} value={destination} onChange={(e) => setDestination(e.target.value)} placeholder="City / Region" required /></div>
          <div className="grid grid-cols-2 gap-2.5">
            <div><Label>Start date</Label><input type="date" className={inputCls} value={startDate} onChange={(e) => setStartDate(e.target.value)} /></div>
            <div><Label>End date</Label><input type="date" className={inputCls} value={endDate} onChange={(e) => setEndDate(e.target.value)} /></div>
          </div>
          <div><Label>Budget limit ({sym}, optional)</Label><input type="number" className={inputCls} value={budgetLimit} onChange={(e) => setBudgetLimit(e.target.value)} /></div>
          <div className="grid grid-cols-2 gap-2.5">
            <div><Label>Accommodation</Label><input className={inputCls} value={accommodation} onChange={(e) => setAccommodation(e.target.value)} /></div>
            <div><Label>Transport</Label><input className={inputCls} value={transport} onChange={(e) => setTransport(e.target.value)} /></div>
          </div>
          <div><Label>Booking notes</Label><textarea rows={2} className={inputCls} value={bookingNotes} onChange={(e) => setBookingNotes(e.target.value)} /></div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setCreateOpen(false)} className={btnSecondary}>Cancel</button>
            <button type="submit" className={btnPrimary}>Create Trip</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

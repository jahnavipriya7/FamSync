import React, { useState } from 'react';
import { Car, Check, HeartPulse, MapPin, Pause, Phone, Play, Plus, ShieldAlert, Trash2 } from 'lucide-react';
import type {
  AvailabilityStatus,
  EmergencyContact,
  FamilyMember,
  FamilyRequest,
  FamilyWorkspace,
} from '../../types';
import { formatDateShort, formatTime12h, generateId, getTodayStr } from '../../utils/helpers';
import { AvatarDot, EmptyState, Label, Modal, Panel, Pill, SectionTitle, btnDanger, btnPrimary, btnSecondary, inputCls } from '../common/UIPrimitives';

interface ConnectViewProps {
  data: FamilyWorkspace;
  viewer: FamilyMember;
  onUpdate: (updater: (prev: FamilyWorkspace) => FamilyWorkspace) => void;
  onTriggerSOS: () => void;
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const STATUSES: AvailabilityStatus[] = [
  'At home',
  'At work',
  'At college',
  'Busy',
  'Sleeping',
  'Travelling',
  'Available',
  'Coming home',
  'Running late',
  'Need a pickup',
  'Reached safely',
  'Available to talk',
];

export const ConnectView: React.FC<ConnectViewProps> = ({
  data,
  viewer,
  onUpdate,
  onTriggerSOS,
  onToast,
}) => {
  const today = getTodayStr();
  const [reqModal, setReqModal] = useState(false);
  const [ecModal, setEcModal] = useState(false);
  const [editProfile, setEditProfile] = useState<FamilyMember | null>(null);
  const [locBusy, setLocBusy] = useState(false);

  const myAv = data.availability[viewer.id];
  const myLoc = data.locations[viewer.id];
  const [returnTime, setReturnTime] = useState(myAv?.expectedReturnTime || '');

  // Request form
  const [rType, setRType] = useState<FamilyRequest['type']>('pickup');
  const [rTitle, setRTitle] = useState('');
  const [rFrom, setRFrom] = useState('');
  const [rDest, setRDest] = useState('Home');
  const [rDate, setRDate] = useState(today);
  const [rTime, setRTime] = useState('17:00');

  // Emergency contact form
  const [ecName, setEcName] = useState('');
  const [ecRel, setEcRel] = useState('');
  const [ecPhone, setEcPhone] = useState('');
  const [ecNotify, setEcNotify] = useState(true);

  // Health profile edit
  const [blood, setBlood] = useState('');
  const [allergies, setAllergies] = useState('');
  const [conditions, setConditions] = useState('');
  const [doctor, setDoctor] = useState('');
  const [doctorPhone, setDoctorPhone] = useState('');
  const [insurance, setInsurance] = useState('');

  const updateStatus = (status: AvailabilityStatus) => {
    onUpdate((prev) => ({
      ...prev,
      availability: {
        ...prev.availability,
        [viewer.id]: {
          memberId: viewer.id,
          status,
          expectedReturnTime: returnTime || undefined,
          updatedAt: new Date().toISOString(),
        },
      },
    }));
    onToast(`Status updated to "${status}".`, 'success');
  };

  const shareCurrentLocation = () => {
    if (!navigator.geolocation) {
      return onToast('Browser geolocation is unavailable on this device.', 'error');
    }
    setLocBusy(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocBusy(false);
        onUpdate((prev) => ({
          ...prev,
          locations: {
            ...prev.locations,
            [viewer.id]: {
              memberId: viewer.id,
              enabled: true,
              paused: false,
              shareWithMemberIds: data.members.map((m) => m.id),
              lat: Number(pos.coords.latitude.toFixed(5)),
              lng: Number(pos.coords.longitude.toFixed(5)),
              accuracyM: Math.round(pos.coords.accuracy),
              label: `${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)}`,
              lastUpdatedAt: new Date().toISOString(),
            },
          },
        }));
        onToast('Location shared with authorized family members.', 'success');
      },
      () => {
        setLocBusy(false);
        onToast('Location permission denied. No coordinates were stored.', 'info');
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  };

  const togglePauseLocation = () => {
    onUpdate((prev) => {
      const cur = prev.locations[viewer.id];
      if (!cur) return prev;
      return {
        ...prev,
        locations: { ...prev.locations, [viewer.id]: { ...cur, paused: !cur.paused } },
      };
    });
  };

  const stopLocation = () => {
    onUpdate((prev) => ({
      ...prev,
      locations: {
        ...prev.locations,
        [viewer.id]: { memberId: viewer.id, enabled: false, paused: false, shareWithMemberIds: [], label: 'Sharing off' },
      },
    }));
    onToast('Location sharing turned off.', 'info');
  };

  const handleCreateRequest = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rTitle.trim()) return;
    const reqId = generateId('req');
    const evId = generateId('ev');
    const req: FamilyRequest = {
      id: reqId,
      familyId: data.family.id,
      type: rType,
      title: rTitle.trim(),
      fromLocation: rFrom.trim() || undefined,
      destination: rDest.trim() || undefined,
      requestedDate: rDate,
      requestedTime: rTime,
      requesterMemberId: viewer.id,
      status: 'open',
      linkedEventId: evId,
      createdAt: new Date().toISOString(),
    };
    onUpdate((prev) => ({
      ...prev,
      requests: [req, ...prev.requests],
      events: [
        ...prev.events,
        {
          id: evId,
          familyId: data.family.id,
          title: `${rType === 'pickup' ? 'Pickup' : 'Help'}: ${rTitle.trim()}`,
          location: rFrom.trim() || rDest.trim() || undefined,
          date: rDate,
          startTime: rTime,
          endTime: `${String(Math.min(23, Number(rTime.split(':')[0]) + 1)).padStart(2, '0')}:${rTime.split(':')[1] || '00'}`,
          category: 'errand',
          visibility: 'family',
          visibleToMemberIds: [],
          participantMemberIds: [viewer.id],
          rsvp: { [viewer.id]: 'going' },
          recurrence: 'none',
          reminderMinutes: 30,
          createdByMemberId: viewer.id,
          linkedRequestId: reqId,
          createdAt: new Date().toISOString(),
        },
      ],
    }));
    setRTitle('');
    setRFrom('');
    setReqModal(false);
    onToast('Request posted & synced to calendar.', 'success');
  };

  const advanceRequest = (r: FamilyRequest, next: FamilyRequest['status']) => {
    onUpdate((prev) => ({
      ...prev,
      requests: prev.requests.map((x) =>
        x.id === r.id
          ? { ...x, status: next, volunteerMemberId: next === 'accepted' ? viewer.id : x.volunteerMemberId }
          : x
      ),
    }));
    onToast(`Request marked ${next.replace('_', ' ')}.`, 'success');
  };

  const handleSaveContact = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ecName.trim() || !ecPhone.trim()) return;
    const ec: EmergencyContact = {
      id: generateId('ec'),
      familyId: data.family.id,
      name: ecName.trim(),
      relation: ecRel.trim() || 'Contact',
      phone: ecPhone.trim(),
      notifyOnSOS: ecNotify,
    };
    onUpdate((prev) => ({ ...prev, emergencyContacts: [...prev.emergencyContacts, ec] }));
    setEcName('');
    setEcRel('');
    setEcPhone('');
    setEcModal(false);
    onToast('Emergency contact added.', 'success');
  };

  const handleSaveHealth = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editProfile) return;
    onUpdate((prev) => ({
      ...prev,
      members: prev.members.map((m) =>
        m.id === editProfile.id
          ? {
              ...m,
              emergencyProfile: {
                bloodGroup: blood || undefined,
                allergies: allergies || undefined,
                medicalConditions: conditions || undefined,
                doctorName: doctor || undefined,
                doctorPhone: doctorPhone || undefined,
                insuranceProvider: insurance || undefined,
              },
            }
          : m
      ),
    }));
    setEditProfile(null);
    onToast('Emergency card updated.', 'success');
  };

  const activeIncidents = data.emergencyIncidents.filter((i) => i.status === 'active');

  return (
    <div className="space-y-5 animate-subtle">
      <SectionTitle
        title="Connect & Safety"
        subtitle="Voluntary availability, location sharing, pickup coordination, and emergency readiness."
        action={
          <button onClick={onTriggerSOS} className={btnDanger}>
            <ShieldAlert className="w-4 h-4" /> Trigger SOS
          </button>
        }
      />

      {activeIncidents.length > 0 && (
        <Panel className="p-4 bg-danger-soft border-danger/30 space-y-2">
          {activeIncidents.map((inc) => (
            <div key={inc.id} className="flex flex-wrap items-center justify-between gap-2 text-xs text-danger">
              <div>
                <strong className="font-semibold">
                  Active SOS — {data.members.find((m) => m.id === inc.triggeredByMemberId)?.name}
                </strong>
                <span className="ml-2">{new Date(inc.triggeredAt).toLocaleTimeString()}</span>
                {inc.locationLabel && <span className="ml-2">· {inc.locationLabel}</span>}
              </div>
              <button
                onClick={() =>
                  onUpdate((prev) => ({
                    ...prev,
                    emergencyIncidents: prev.emergencyIncidents.map((x) =>
                      x.id === inc.id ? { ...x, status: 'resolved', resolvedAt: new Date().toISOString() } : x
                    ),
                  }))
                }
                className="px-3 py-1 rounded-lg bg-surface text-danger font-medium border border-danger/30"
              >
                Mark Resolved
              </button>
            </div>
          ))}
        </Panel>
      )}

      {/* Your Status & Location */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Panel className="p-5 lg:col-span-7 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-ink">Your availability</h2>
            <div className="flex items-center gap-2 text-xs text-muted">
              <span>Expected return:</span>
              <input
                type="time"
                value={returnTime}
                onChange={(e) => setReturnTime(e.target.value)}
                className="px-2 py-1 rounded-lg border border-line bg-bg text-ink text-xs"
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {STATUSES.map((s) => (
              <button
                key={s}
                onClick={() => updateStatus(s)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium border transition ${
                  myAv?.status === s
                    ? 'bg-accent text-accent-text border-accent'
                    : 'bg-bg border-line text-muted hover:text-ink'
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        </Panel>

        <Panel className="p-5 lg:col-span-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-ink flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-accent" /> Location sharing
            </h2>
            <Pill tone={myLoc?.enabled && !myLoc.paused ? 'accent' : 'neutral'}>
              {myLoc?.enabled ? (myLoc.paused ? 'Paused' : 'Active') : 'Off'}
            </Pill>
          </div>
          <p className="text-xs text-muted leading-relaxed">
            Strictly voluntary with visible status indicators. Web browsers only update location while open; background GPS requires native mobile apps.
          </p>
          {myLoc?.enabled && myLoc.label && (
            <div className="text-xs bg-bg border border-line rounded-xl px-3 py-2 text-ink">
              {myLoc.label} {myLoc.lastUpdatedAt && <span className="text-faint">· {new Date(myLoc.lastUpdatedAt).toLocaleTimeString()}</span>}
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <button onClick={shareCurrentLocation} disabled={locBusy} className={btnPrimary}>
              <MapPin className="w-3.5 h-3.5" /> {locBusy ? 'Locating…' : myLoc?.enabled ? 'Refresh Location' : 'Share Location'}
            </button>
            {myLoc?.enabled && (
              <>
                <button onClick={togglePauseLocation} className={btnSecondary}>
                  {myLoc.paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                  {myLoc.paused ? 'Resume' : 'Pause'}
                </button>
                <button onClick={stopLocation} className={btnSecondary}>Stop</button>
              </>
            )}
          </div>
        </Panel>
      </div>

      {/* Family Members Availability Grid */}
      <Panel className="p-5 space-y-3">
        <h2 className="text-sm font-semibold text-ink">Household status</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {data.members.map((m) => {
            const av = data.availability[m.id];
            const loc = data.locations[m.id];
            return (
              <div
                key={m.id}
                className="p-3.5 rounded-2xl border border-line bg-subtle/60 flex items-center gap-3"
              >
                <AvatarDot initials={m.initials} color={m.color} size="md" />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium text-ink truncate">{m.name}</div>
                  <div className="text-xs text-muted">
                    {av?.status || 'No update'}
                    {av?.expectedReturnTime ? ` · Back ${formatTime12h(av.expectedReturnTime)}` : ''}
                  </div>
                  {loc?.enabled && !loc.paused && loc.label && (
                    <div className="text-[11px] text-accent truncate mt-0.5">📍 {loc.label}</div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </Panel>

      {/* Pickup & Help Requests */}
      <Panel className="p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-ink flex items-center gap-1.5">
            <Car className="w-4 h-4 text-muted" /> Pickup & Help Requests
          </h2>
          <button onClick={() => setReqModal(true)} className={btnSecondary}>
            <Plus className="w-3.5 h-3.5" /> Request Help
          </button>
        </div>
        {data.requests.length === 0 ? (
          <EmptyState icon={<Car className="w-5 h-5" />} title="No open requests" description="Ask for a ride, pickup, or quick household help." />
        ) : (
          <div className="divide-y divide-line">
            {data.requests.map((r) => (
              <div key={r.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-ink">{r.title}</span>
                    <Pill tone={r.status === 'completed' ? 'accent' : r.status === 'open' ? 'amber' : 'blue'}>{r.status.replace('_', ' ')}</Pill>
                  </div>
                  <div className="text-xs text-muted mt-0.5">
                    {data.members.find((m) => m.id === r.requesterMemberId)?.name} · {formatDateShort(r.requestedDate, today)} at {formatTime12h(r.requestedTime)}
                    {r.fromLocation ? ` · ${r.fromLocation} → ${r.destination || 'Home'}` : ''}
                    {r.volunteerMemberId ? ` · Driver: ${data.members.find((m) => m.id === r.volunteerMemberId)?.name}` : ''}
                  </div>
                </div>
                <div className="flex gap-1.5">
                  {r.status === 'open' && (
                    <button onClick={() => advanceRequest(r, 'accepted')} className={btnSecondary}>Accept</button>
                  )}
                  {r.status === 'accepted' && (
                    <button onClick={() => advanceRequest(r, 'completed')} className={btnPrimary}><Check className="w-3.5 h-3.5" /> Complete</button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Panel>

      {/* Emergency Contacts + Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Panel className="p-5 lg:col-span-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-ink">Emergency Contacts</h2>
            {viewer.role === 'admin' && (
              <button onClick={() => setEcModal(true)} className="text-xs text-accent font-medium hover:underline">+ Add</button>
            )}
          </div>
          <div className="divide-y divide-line">
            {data.emergencyContacts.map((ec) => (
              <div key={ec.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                <div>
                  <div className="font-medium text-ink">{ec.name}</div>
                  <div className="text-muted">{ec.relation}</div>
                </div>
                <div className="flex items-center gap-2">
                  <a href={`tel:${ec.phone}`} className="inline-flex items-center gap-1 text-accent font-medium hover:underline">
                    <Phone className="w-3 h-3" /> {ec.phone}
                  </a>
                  {viewer.role === 'admin' && (
                    <button onClick={() => onUpdate((prev) => ({ ...prev, emergencyContacts: prev.emergencyContacts.filter((x) => x.id !== ec.id) }))} className="text-faint hover:text-danger">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </Panel>

        <Panel className="p-5 lg:col-span-7 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-ink flex items-center gap-1.5">
              <HeartPulse className="w-4 h-4 text-muted" /> Emergency Info Cards
            </h2>
            <span className="text-[11px] text-faint">Organizational only — not medical advice</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {data.members
              .filter((m) => viewer.role === 'admin' || viewer.role === 'adult' || m.id === viewer.id)
              .map((m) => (
                <div key={m.id} className="p-3 rounded-xl border border-line bg-bg/50 space-y-1 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-ink">{m.name}</span>
                    {(viewer.role === 'admin' || m.id === viewer.id) && (
                      <button
                        onClick={() => {
                          setEditProfile(m);
                          setBlood(m.emergencyProfile?.bloodGroup || '');
                          setAllergies(m.emergencyProfile?.allergies || '');
                          setConditions(m.emergencyProfile?.medicalConditions || '');
                          setDoctor(m.emergencyProfile?.doctorName || '');
                          setDoctorPhone(m.emergencyProfile?.doctorPhone || '');
                          setInsurance(m.emergencyProfile?.insuranceProvider || '');
                        }}
                        className="text-accent hover:underline"
                      >
                        Edit
                      </button>
                    )}
                  </div>
                  <div className="text-muted">Blood: <span className="text-ink">{m.emergencyProfile?.bloodGroup || '—'}</span> · Allergies: <span className="text-ink">{m.emergencyProfile?.allergies || '—'}</span></div>
                  {m.emergencyProfile?.insuranceProvider && <div className="text-muted truncate">Insurance: {m.emergencyProfile.insuranceProvider}</div>}
                  {m.emergencyProfile?.doctorName && <div className="text-muted truncate">Doctor: {m.emergencyProfile.doctorName}</div>}
                </div>
              ))}
          </div>
        </Panel>
      </div>

      {/* Request Modal */}
      <Modal open={reqModal} onClose={() => setReqModal(false)} title="New pickup or help request">
        <form onSubmit={handleCreateRequest} className="space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <Label>Type</Label>
              <select className={inputCls} value={rType} onChange={(e) => setRType(e.target.value as any)}>
                <option value="pickup">Pickup</option>
                <option value="ride">Ride</option>
                <option value="appointment">Appointment help</option>
                <option value="household">Household help</option>
              </select>
            </div>
            <div><Label>Date</Label><input type="date" className={inputCls} value={rDate} onChange={(e) => setRDate(e.target.value)} /></div>
          </div>
          <div><Label>Title</Label><input className={inputCls} value={rTitle} onChange={(e) => setRTitle(e.target.value)} placeholder="e.g., College gate pickup" required /></div>
          <div className="grid grid-cols-3 gap-2.5">
            <div><Label>From</Label><input className={inputCls} value={rFrom} onChange={(e) => setRFrom(e.target.value)} /></div>
            <div><Label>To</Label><input className={inputCls} value={rDest} onChange={(e) => setRDest(e.target.value)} /></div>
            <div><Label>Time</Label><input type="time" className={inputCls} value={rTime} onChange={(e) => setRTime(e.target.value)} /></div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setReqModal(false)} className={btnSecondary}>Cancel</button>
            <button type="submit" className={btnPrimary}>Post Request</button>
          </div>
        </form>
      </Modal>

      {/* Emergency Contact Modal */}
      <Modal open={ecModal} onClose={() => setEcModal(false)} title="Add emergency contact">
        <form onSubmit={handleSaveContact} className="space-y-3">
          <div><Label>Name</Label><input className={inputCls} value={ecName} onChange={(e) => setEcName(e.target.value)} required /></div>
          <div className="grid grid-cols-2 gap-2.5">
            <div><Label>Relation / Role</Label><input className={inputCls} value={ecRel} onChange={(e) => setEcRel(e.target.value)} /></div>
            <div><Label>Phone</Label><input className={inputCls} value={ecPhone} onChange={(e) => setEcPhone(e.target.value)} required /></div>
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-muted cursor-pointer">
            <input type="checkbox" checked={ecNotify} onChange={(e) => setEcNotify(e.target.checked)} className="accent-accent" />
            Include in SOS notification list
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setEcModal(false)} className={btnSecondary}>Cancel</button>
            <button type="submit" className={btnPrimary}>Save</button>
          </div>
        </form>
      </Modal>

      {/* Member Emergency Profile Modal */}
      <Modal open={Boolean(editProfile)} onClose={() => setEditProfile(null)} title={`Emergency info · ${editProfile?.name || ''}`}>
        <form onSubmit={handleSaveHealth} className="space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <div><Label>Blood group</Label><input className={inputCls} value={blood} onChange={(e) => setBlood(e.target.value)} /></div>
            <div><Label>Allergies</Label><input className={inputCls} value={allergies} onChange={(e) => setAllergies(e.target.value)} /></div>
          </div>
          <div><Label>Conditions / notes</Label><input className={inputCls} value={conditions} onChange={(e) => setConditions(e.target.value)} /></div>
          <div className="grid grid-cols-2 gap-2.5">
            <div><Label>Doctor</Label><input className={inputCls} value={doctor} onChange={(e) => setDoctor(e.target.value)} /></div>
            <div><Label>Doctor phone</Label><input className={inputCls} value={doctorPhone} onChange={(e) => setDoctorPhone(e.target.value)} /></div>
          </div>
          <div><Label>Insurance provider</Label><input className={inputCls} value={insurance} onChange={(e) => setInsurance(e.target.value)} /></div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setEditProfile(null)} className={btnSecondary}>Cancel</button>
            <button type="submit" className={btnPrimary}>Save</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

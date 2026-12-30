import React, { useEffect, useRef, useState } from 'react';
import { Mic, ShieldAlert, Square, X } from 'lucide-react';
import type { EmergencyIncident, FamilyMember, FamilyWorkspace } from '../../types';
import { generateId } from '../../utils/helpers';
import { saveBlob } from '../../services/blobStorage';
import { btnDanger, btnSecondary, inputCls, Label, Pill } from '../common/UIPrimitives';

interface SOSModalProps {
  open: boolean;
  onClose: () => void;
  data: FamilyWorkspace;
  viewer: FamilyMember;
  onUpdate: (updater: (prev: FamilyWorkspace) => FamilyWorkspace) => void;
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const SOSModal: React.FC<SOSModalProps> = ({ open, onClose, data, viewer, onUpdate, onToast }) => {
  const [phase, setPhase] = useState<'confirm' | 'active'>('confirm');
  const [note, setNote] = useState('');
  const [activeIncident, setActiveIncident] = useState<EmergencyIncident | null>(null);
  const [consentRecord, setConsentRecord] = useState(false);
  const [recording, setRecording] = useState(false);
  const mrRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);

  useEffect(() => {
    if (!open) {
      setPhase('confirm');
      setNote('');
      setActiveIncident(null);
      setConsentRecord(false);
      if (mrRef.current && mrRef.current.state !== 'inactive') mrRef.current.stop();
      setRecording(false);
    }
  }, [open]);

  if (!open) return null;

  const sosContacts = data.emergencyContacts.filter((c) => c.notifyOnSOS);

  const startEmergencyRecording = async (incidentId: string) => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      chunksRef.current = [];
      mr.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      mr.onstop = async () => {
        const blob = new Blob(chunksRef.current, { type: mr.mimeType || 'audio/webm' });
        const key = `${data.family.id}_sos_${incidentId}`;
        await saveBlob(key, blob);
        onUpdate((prev) => ({
          ...prev,
          emergencyIncidents: prev.emergencyIncidents.map((i) =>
            i.id === incidentId ? { ...i, recordingStorageId: key, recordingMimeType: blob.type } : i
          ),
        }));
        stream.getTracks().forEach((t) => t.stop());
      };
      mr.start();
      mrRef.current = mr;
      setRecording(true);
    } catch {
      onToast('Microphone permission denied or unavailable.', 'info');
    }
  };

  const trigger = async () => {
    const incidentId = generateId('sos');
    let locationLabel = 'Location permission unavailable';
    let lat: number | undefined;
    let lng: number | undefined;

    if (navigator.geolocation) {
      try {
        const pos = await new Promise<GeolocationPosition>((res, rej) =>
          navigator.geolocation.getCurrentPosition(res, rej, { timeout: 4000 })
        );
        lat = pos.coords.latitude;
        lng = pos.coords.longitude;
        locationLabel = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
      } catch {
        // continue without coordinates
      }
    }

    const inc: EmergencyIncident = {
      id: incidentId,
      familyId: data.family.id,
      triggeredByMemberId: viewer.id,
      triggeredAt: new Date().toISOString(),
      status: 'active',
      locationLabel,
      lat,
      lng,
      notifiedContactIds: sosContacts.map((c) => c.id),
      notes: note.trim() || undefined,
    };

    onUpdate((prev) => ({ ...prev, emergencyIncidents: [inc, ...prev.emergencyIncidents] }));
    setActiveIncident(inc);
    setPhase('active');
    if (consentRecord) await startEmergencyRecording(incidentId);
    onToast('SOS recorded in FamSync workspace. (SMS/email require configured provider.)', 'info');
  };

  const cancelFalseAlarm = () => {
    if (mrRef.current && mrRef.current.state !== 'inactive') mrRef.current.stop();
    setRecording(false);
    if (activeIncident) {
      onUpdate((prev) => ({
        ...prev,
        emergencyIncidents: prev.emergencyIncidents.map((i) =>
          i.id === activeIncident.id ? { ...i, status: 'false_alarm', resolvedAt: new Date().toISOString() } : i
        ),
      }));
    }
    onToast('SOS cancelled as false alarm.', 'info');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-surface border border-danger/30 rounded-2xl shadow-modal p-6 space-y-4">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-2 text-danger">
            <ShieldAlert className="w-5 h-5" />
            <h2 className="text-base font-semibold">Emergency SOS</h2>
          </div>
          <button onClick={onClose} className="p-1 text-muted hover:text-ink"><X className="w-4 h-4" /></button>
        </div>

        {phase === 'confirm' ? (
          <>
            <p className="text-xs text-muted leading-relaxed">
              Activating SOS creates an emergency incident visible inside FamSync, captures your location if permitted, and lists your configured contacts ({sosContacts.length}). Note: external SMS/email dispatch requires configured backend providers.
            </p>
            <div>
              <Label>Optional note</Label>
              <input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Brief context if safe to type…" />
            </div>
            <label className="flex items-start gap-2 text-xs text-ink cursor-pointer">
              <input type="checkbox" checked={consentRecord} onChange={(e) => setConsentRecord(e.target.checked)} className="mt-0.5 accent-danger" />
              <span>Start optional audio recording with explicit browser permission (stops when cancelled or closed).</span>
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={onClose} className={btnSecondary}>Cancel</button>
              <button onClick={trigger} className={btnDanger}>Activate SOS</button>
            </div>
          </>
        ) : (
          <>
            <div className="p-3.5 rounded-xl bg-danger-soft text-danger text-xs space-y-1">
              <div className="font-semibold">SOS Active · {new Date(activeIncident!.triggeredAt).toLocaleTimeString()}</div>
              <div>Location: {activeIncident?.locationLabel}</div>
              <div>Contacts queued: {sosContacts.map((c) => `${c.name} (${c.phone})`).join(', ') || 'None configured'}</div>
            </div>
            {recording && (
              <div className="flex items-center justify-between px-3 py-2 rounded-xl border border-danger/30 text-xs text-danger">
                <span className="inline-flex items-center gap-1.5"><Mic className="w-3.5 h-3.5 animate-pulse" /> Recording audio…</span>
                <button onClick={() => { mrRef.current?.stop(); setRecording(false); }} className="inline-flex items-center gap-1 font-medium">
                  <Square className="w-3 h-3" /> Stop
                </button>
              </div>
            )}
            <div className="flex flex-wrap gap-2 justify-between pt-2">
              <Pill tone="neutral">Call local services: 112 / 108</Pill>
              <button onClick={cancelFalseAlarm} className={btnSecondary}>Cancel False Alarm</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

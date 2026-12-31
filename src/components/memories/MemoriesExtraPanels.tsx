import React, { useState } from 'react';
import { BookOpen, Clock, Lock, Plus, Sparkles, Unlock } from 'lucide-react';
import type { FamilyMember, FamilyWorkspace, LifeChapter, TimeCapsule } from '../../types';
import { addDays, generateId, getTodayStr } from '../../utils/helpers';
import { Label, Modal, Panel, Pill, btnPrimary, btnSecondary, inputCls } from '../common/UIPrimitives';

interface MemoriesExtraPanelsProps {
  data: FamilyWorkspace;
  viewer: FamilyMember;
  onUpdate: (updater: (prev: FamilyWorkspace) => FamilyWorkspace) => void;
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const MemoriesExtraPanels: React.FC<MemoriesExtraPanelsProps> = ({
  data,
  viewer,
  onUpdate,
  onToast,
}) => {
  const today = getTodayStr();
  const capsules = data.timeCapsules || [];
  const chapters = data.lifeChapters || [];

  const [capOpen, setCapOpen] = useState(false);
  const [capTitle, setCapTitle] = useState('');
  const [capUnlock, setCapUnlock] = useState(addDays(today, 365));
  const [capMsg, setCapMsg] = useState('');

  const [chapOpen, setChapOpen] = useState(false);
  const [chapTitle, setChapTitle] = useState('');
  const [chapCat, setChapCat] = useState<LifeChapter['category']>('milestone');
  const [chapNotes, setChapNotes] = useState('');

  const year = today.slice(0, 4);
  const yearMemories = data.memories.filter((m) => m.date.startsWith(year) && m.visibility !== 'private');

  const handleCreateCapsule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!capTitle.trim() || !capMsg.trim()) return;
    const cap: TimeCapsule = {
      id: generateId('cap'),
      familyId: data.family.id,
      title: capTitle.trim(),
      unlockDate: capUnlock,
      createdByMemberId: viewer.id,
      participantMemberIds: data.members.map((m) => m.id),
      visibility: 'family',
      contributions: [{ id: generateId('cc'), memberId: viewer.id, message: capMsg.trim(), createdAt: new Date().toISOString() }],
      createdAt: new Date().toISOString(),
    };
    onUpdate((prev) => ({ ...prev, timeCapsules: [cap, ...(prev.timeCapsules || [])] }));
    setCapTitle('');
    setCapMsg('');
    setCapOpen(false);
    onToast(`Time capsule sealed until ${capUnlock}.`, 'success');
  };

  const handleCreateChapter = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chapTitle.trim()) return;
    const chap: LifeChapter = {
      id: generateId('chap'),
      familyId: data.family.id,
      title: chapTitle.trim(),
      category: chapCat,
      startDate: today,
      notes: chapNotes.trim() || undefined,
      ownerMemberId: viewer.id,
      visibility: 'family',
      createdAt: new Date().toISOString(),
    };
    onUpdate((prev) => ({ ...prev, lifeChapters: [chap, ...(prev.lifeChapters || [])] }));
    setChapTitle('');
    setChapNotes('');
    setChapOpen(false);
    onToast('Life chapter added.', 'success');
  };

  return (
    <div className="space-y-4 pt-3 border-t border-line">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Time Capsules */}
        <Panel className="p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-ink flex items-center gap-2"><Clock className="w-4 h-4 text-accent" /> Time Capsules</h3>
            <button onClick={() => setCapOpen(true)} className={btnSecondary}><Plus className="w-3.5 h-3.5" /> Seal Capsule</button>
          </div>
          {capsules.length === 0 ? (
            <p className="text-xs text-muted">Seal messages or predictions that unlock together on a future date.</p>
          ) : (
            <div className="space-y-2.5">
              {capsules.map((cap) => {
                const unlocked = cap.unlockDate <= today;
                return (
                  <div key={cap.id} className="p-3 rounded-xl bg-subtle border border-line text-xs space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-ink flex items-center gap-1.5">
                        {unlocked ? <Unlock className="w-3.5 h-3.5 text-accent" /> : <Lock className="w-3.5 h-3.5 text-muted" />}
                        {cap.title}
                      </span>
                      <Pill tone={unlocked ? 'accent' : 'amber'}>{unlocked ? 'Unlocked' : `Unlocks ${cap.unlockDate}`}</Pill>
                    </div>
                    {unlocked ? (
                      cap.contributions.map((c) => (
                        <p key={c.id} className="text-muted">
                          <strong className="text-ink">{data.members.find((m) => m.id === c.memberId)?.name}:</strong> {c.message}
                        </p>
                      ))
                    ) : (
                      <p className="text-faint">{cap.contributions.length} sealed message{cap.contributions.length !== 1 ? 's' : ''} hidden until {cap.unlockDate}.</p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </Panel>

        {/* Life Chapters */}
        <Panel className="p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-ink flex items-center gap-2"><BookOpen className="w-4 h-4 text-blueaccent" /> Life Chapters</h3>
            <button onClick={() => setChapOpen(true)} className={btnSecondary}><Plus className="w-3.5 h-3.5" /> Add Chapter</button>
          </div>
          {chapters.length === 0 ? (
            <p className="text-xs text-muted">Organize memories into chapters like School Years, College Life, First Job, or Vacations.</p>
          ) : (
            <div className="space-y-2">
              {chapters.map((ch) => (
                <div key={ch.id} className="p-3 rounded-xl bg-subtle border border-line text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-ink">{ch.title}</span>
                    <Pill>{ch.category}</Pill>
                  </div>
                  {ch.notes && <p className="text-muted mt-1">{ch.notes}</p>}
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>

      {/* Yearbook Recap */}
      <Panel className="p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <h3 className="text-sm font-semibold text-ink flex items-center gap-2"><Sparkles className="w-4 h-4 text-amberaccent" /> {year} Yearbook Recap</h3>
          <p className="text-xs text-muted">
            {yearMemories.length} shared memor{yearMemories.length !== 1 ? 'ies' : 'y'} · {(data.trips || []).length} trip{(data.trips || []).length !== 1 ? 's' : ''} · {(data.challenges || []).length} challenge/goal record{(data.challenges || []).length !== 1 ? 's' : ''}.
          </p>
        </div>
        <Pill tone="accent">Private Archive</Pill>
      </Panel>

      <Modal open={capOpen} onClose={() => setCapOpen(false)} title="Seal a time capsule">
        <form onSubmit={handleCreateCapsule} className="space-y-3">
          <div><Label>Capsule title</Label><input className={inputCls} value={capTitle} onChange={(e) => setCapTitle(e.target.value)} placeholder="e.g., Letters for 2028" required /></div>
          <div><Label>Unlock date</Label><input type="date" className={inputCls} value={capUnlock} onChange={(e) => setCapUnlock(e.target.value)} required /></div>
          <div><Label>Your sealed message / prediction</Label><textarea rows={3} className={inputCls} value={capMsg} onChange={(e) => setCapMsg(e.target.value)} required /></div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setCapOpen(false)} className={btnSecondary}>Cancel</button>
            <button type="submit" className={btnPrimary}>Seal Capsule</button>
          </div>
        </form>
      </Modal>

      <Modal open={chapOpen} onClose={() => setChapOpen(false)} title="Add life chapter">
        <form onSubmit={handleCreateChapter} className="space-y-3">
          <div><Label>Chapter title</Label><input className={inputCls} value={chapTitle} onChange={(e) => setChapTitle(e.target.value)} placeholder="e.g., College Years" required /></div>
          <div>
            <Label>Category</Label>
            <select className={inputCls} value={chapCat} onChange={(e) => setChapCat(e.target.value as any)}>
              {['school', 'college', 'career', 'travel', 'milestone', 'growth', 'custom'].map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div><Label>Notes (optional)</Label><textarea rows={2} className={inputCls} value={chapNotes} onChange={(e) => setChapNotes(e.target.value)} /></div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setChapOpen(false)} className={btnSecondary}>Cancel</button>
            <button type="submit" className={btnPrimary}>Save Chapter</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

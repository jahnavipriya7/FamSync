import React, { useState } from 'react';
import { Check, Megaphone, Pin, Plus, Trash2 } from 'lucide-react';
import type { Announcement, FamilyMember, FamilyWorkspace } from '../../types';
import { generateId, getTodayStr } from '../../utils/helpers';
import { EmptyState, Label, Modal, Panel, Pill, SectionTitle, btnPrimary, btnSecondary, inputCls } from '../common/UIPrimitives';

interface AnnouncementsViewProps {
  data: FamilyWorkspace;
  viewer: FamilyMember;
  onUpdate: (updater: (prev: FamilyWorkspace) => FamilyWorkspace) => void;
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const AnnouncementsView: React.FC<AnnouncementsViewProps> = ({ data, viewer, onUpdate, onToast }) => {
  const today = getTodayStr();
  const [modalOpen, setModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [pinned, setPinned] = useState(false);
  const [expiresAt, setExpiresAt] = useState('');

  const active = [...data.announcements]
    .filter((a) => !a.expiresAt || a.expiresAt >= today)
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt));

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !message.trim()) return;
    const item: Announcement = {
      id: generateId('ann'),
      familyId: data.family.id,
      title: title.trim(),
      message: message.trim(),
      authorMemberId: viewer.id,
      pinned,
      expiresAt: expiresAt || undefined,
      acknowledgedByIds: [viewer.id],
      createdAt: new Date().toISOString(),
    };
    onUpdate((prev) => ({ ...prev, announcements: [item, ...prev.announcements] }));
    setTitle('');
    setMessage('');
    setPinned(false);
    setExpiresAt('');
    setModalOpen(false);
    onToast('Announcement published.', 'success');
  };

  const acknowledge = (id: string) => {
    onUpdate((prev) => ({
      ...prev,
      announcements: prev.announcements.map((a) =>
        a.id === id && !a.acknowledgedByIds.includes(viewer.id)
          ? { ...a, acknowledgedByIds: [...a.acknowledgedByIds, viewer.id] }
          : a
      ),
    }));
  };

  return (
    <div className="space-y-5 animate-subtle">
      <SectionTitle
        title="Announcements"
        subtitle="Household updates, visitors, travel notices, and pinned reminders."
        action={
          <button onClick={() => setModalOpen(true)} className={btnPrimary}>
            <Plus className="w-4 h-4" /> Post Update
          </button>
        }
      />

      {active.length === 0 ? (
        <EmptyState
          icon={<Megaphone className="w-5 h-5" />}
          title="No announcements"
          description="Share important updates with everyone in the household."
          actionLabel="Post Update"
          onAction={() => setModalOpen(true)}
        />
      ) : (
        <div className="space-y-3">
          {active.map((a) => {
            const read = a.acknowledgedByIds.includes(viewer.id);
            const author = data.members.find((m) => m.id === a.authorMemberId)?.name || 'Member';
            return (
              <Panel key={a.id} className="p-5 space-y-2.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm font-semibold text-ink">{a.title}</h3>
                    {a.pinned && <Pill tone="amber"><Pin className="w-3 h-3" /> Pinned</Pill>}
                    {a.expiresAt && <Pill>Expires {a.expiresAt}</Pill>}
                  </div>
                  {(viewer.role === 'admin' || a.authorMemberId === viewer.id) && (
                    <button onClick={() => onUpdate((prev) => ({ ...prev, announcements: prev.announcements.filter((x) => x.id !== a.id) }))} className="text-faint hover:text-danger">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <p className="text-[13px] text-muted leading-relaxed whitespace-pre-line">{a.message}</p>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-line text-xs text-faint">
                  <span>{author} · {a.acknowledgedByIds.length}/{data.members.length} acknowledged</span>
                  {read ? (
                    <span className="inline-flex items-center gap-1 text-accent font-medium"><Check className="w-3.5 h-3.5" /> Read</span>
                  ) : (
                    <button onClick={() => acknowledge(a.id)} className="text-accent font-medium hover:underline">Mark as read</button>
                  )}
                </div>
              </Panel>
            );
          })}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="New announcement">
        <form onSubmit={handleCreate} className="space-y-3.5">
          <div><Label>Title</Label><input className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} required /></div>
          <div><Label>Message</Label><textarea rows={3} className={inputCls} value={message} onChange={(e) => setMessage(e.target.value)} required /></div>
          <div className="grid grid-cols-2 gap-2.5 items-center">
            <div><Label>Expires (optional)</Label><input type="date" className={inputCls} value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} /></div>
            <label className="inline-flex items-center gap-2 text-xs text-muted pt-4 cursor-pointer">
              <input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} className="accent-accent" /> Pin to top
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className={btnSecondary}>Cancel</button>
            <button type="submit" className={btnPrimary}>Publish</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

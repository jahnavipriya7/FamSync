import React, { useState } from 'react';
import { CheckCircle2, Circle, MessageSquare, Plus, Trash2 } from 'lucide-react';
import type { FamilyMember, FamilyWorkspace, TaskItem } from '../../types';
import { diffDays, formatDateShort, generateId, getTodayStr } from '../../utils/helpers';
import { AvatarDot, EmptyState, Label, Modal, Panel, Pill, SectionTitle, btnPrimary, btnSecondary, inputCls } from '../common/UIPrimitives';

interface TasksViewProps {
  data: FamilyWorkspace;
  viewer: FamilyMember;
  onUpdate: (updater: (prev: FamilyWorkspace) => FamilyWorkspace) => void;
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const TasksView: React.FC<TasksViewProps> = ({ data, viewer, onUpdate, onToast }) => {
  const today = getTodayStr();
  const [tab, setTab] = useState<'my' | 'assigned' | 'shared' | 'completed'>('my');
  const [modalOpen, setModalOpen] = useState(false);
  const [commentTask, setCommentTask] = useState<TaskItem | null>(null);
  const [commentText, setCommentText] = useState('');

  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [scope, setScope] = useState<TaskItem['scope']>('personal');
  const [assigneeId, setAssigneeId] = useState<string>(viewer.id);
  const [dueDate, setDueDate] = useState(today);
  const [priority, setPriority] = useState<TaskItem['priority']>('medium');

  const isAdminOrAdult = viewer.role === 'admin' || viewer.role === 'adult';
  const memberMap = new Map(data.members.map((m) => [m.id, m]));

  const filtered = data.tasks.filter((t) => {
    if (tab === 'completed') return t.completed && (t.scope !== 'personal' || t.ownerMemberId === viewer.id);
    if (t.completed) return false;
    if (tab === 'my') {
      return (t.scope === 'personal' && t.ownerMemberId === viewer.id) || t.assignedMemberIds.includes(viewer.id) || t.claimedByMemberId === viewer.id;
    }
    if (tab === 'assigned') return t.scope === 'assigned' && (t.ownerMemberId === viewer.id || t.assignedMemberIds.includes(viewer.id) || viewer.role === 'admin');
    return t.scope === 'shared';
  }).sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'));

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const item: TaskItem = {
      id: generateId('task'),
      familyId: data.family.id,
      title: title.trim(),
      notes: notes.trim() || undefined,
      scope,
      ownerMemberId: viewer.id,
      assignedMemberIds: scope === 'shared' ? [] : scope === 'personal' ? [viewer.id] : [assigneeId],
      dueDate: dueDate || undefined,
      priority,
      completed: false,
      comments: [],
      createdAt: new Date().toISOString(),
    };
    onUpdate((prev) => ({ ...prev, tasks: [item, ...prev.tasks] }));
    setTitle('');
    setNotes('');
    setModalOpen(false);
    onToast(scope === 'assigned' ? 'Task assigned.' : 'Task added.', 'success');
  };

  const toggleDone = (t: TaskItem) => {
    onUpdate((prev) => ({
      ...prev,
      tasks: prev.tasks.map((item) =>
        item.id === t.id
          ? {
              ...item,
              completed: !item.completed,
              completedAt: !item.completed ? new Date().toISOString() : undefined,
              completedByMemberId: !item.completed ? viewer.id : undefined,
            }
          : item
      ),
    }));
  };

  const claimShared = (t: TaskItem) => {
    onUpdate((prev) => ({
      ...prev,
      tasks: prev.tasks.map((item) =>
        item.id === t.id ? { ...item, claimedByMemberId: viewer.id } : item
      ),
    }));
    onToast('You claimed this shared task.', 'success');
  };

  const addComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentTask || !commentText.trim()) return;
    const c = { id: generateId('cmt'), memberId: viewer.id, text: commentText.trim(), createdAt: new Date().toISOString() };
    onUpdate((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (t.id === commentTask.id ? { ...t, comments: [...t.comments, c] } : t)),
    }));
    setCommentTask((prev) => (prev ? { ...prev, comments: [...prev.comments, c] } : prev));
    setCommentText('');
  };

  return (
    <div className="space-y-5 animate-subtle">
      <SectionTitle
        title="Tasks"
        subtitle="Personal to-dos, assigned responsibilities, and shared household items. Deadlines appear on your calendar."
        action={
          <button onClick={() => { setScope('personal'); setAssigneeId(viewer.id); setModalOpen(true); }} className={btnPrimary}>
            <Plus className="w-4 h-4" /> New Task
          </button>
        }
      />

      <div className="inline-flex rounded-xl bg-subtle p-1 border border-line/60 overflow-x-auto max-w-full">
        {([
          ['my', 'My List'],
          ['assigned', 'Assigned'],
          ['shared', 'Shared'],
          ['completed', 'Completed'],
        ] as const).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition ${
              tab === id ? 'bg-surface text-ink shadow-xs' : 'text-muted hover:text-ink'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          showBee
          title="Nothing here"
          description="Create a personal task, assign one to a family member, or post a shared household item."
          actionLabel="Add Task"
          onAction={() => setModalOpen(true)}
        />
      ) : (
        <Panel className="divide-y divide-line">
          {filtered.map((task) => {
            const overdue = !task.completed && task.dueDate && diffDays(task.dueDate, today) < 0;
            const assignees = task.assignedMemberIds.map((id) => memberMap.get(id)).filter(Boolean) as FamilyMember[];
            const claimer = task.claimedByMemberId ? memberMap.get(task.claimedByMemberId) : null;
            return (
              <div key={task.id} className="p-4 flex items-start gap-3 hover:bg-bg/40 transition">
                <button
                  onClick={() => toggleDone(task)}
                  className="mt-0.5 text-faint hover:text-accent transition shrink-0"
                  aria-label="Toggle task completion"
                >
                  {task.completed ? <CheckCircle2 className="w-5 h-5 text-accent" /> : <Circle className="w-5 h-5" />}
                </button>
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`text-sm font-medium ${task.completed ? 'line-through text-muted' : 'text-ink'}`}>
                      {task.title}
                    </span>
                    <Pill tone={task.priority === 'high' ? 'danger' : task.priority === 'medium' ? 'amber' : 'neutral'}>
                      {task.priority}
                    </Pill>
                    <Pill>{task.scope}</Pill>
                  </div>
                  {task.notes && <p className="text-xs text-muted">{task.notes}</p>}
                  <div className="flex flex-wrap items-center gap-3 text-xs text-muted pt-0.5">
                    {task.dueDate && (
                      <span className={overdue ? 'text-danger font-medium' : ''}>
                        Due {formatDateShort(task.dueDate, today)}
                      </span>
                    )}
                    {assignees.length > 0 && (
                      <span className="inline-flex items-center gap-1">
                        {assignees.map((a) => (
                          <AvatarDot key={a.id} initials={a.initials} color={a.color} size="xs" />
                        ))}
                        {assignees.map((a) => a.name).join(', ')}
                      </span>
                    )}
                    {task.scope === 'shared' && (
                      claimer ? (
                        <span className="text-accent font-medium">Claimed by {claimer.name}</span>
                      ) : (
                        <button onClick={() => claimShared(task)} className="text-accent font-medium hover:underline">
                          Volunteer / claim
                        </button>
                      )
                    )}
                    <button
                      onClick={() => setCommentTask(task)}
                      className="inline-flex items-center gap-1 hover:text-ink"
                    >
                      <MessageSquare className="w-3.5 h-3.5" /> {task.comments.length}
                    </button>
                  </div>
                </div>
                {(task.ownerMemberId === viewer.id || viewer.role === 'admin') && (
                  <button
                    onClick={() => onUpdate((prev) => ({ ...prev, tasks: prev.tasks.filter((x) => x.id !== task.id) }))}
                    className="p-1 text-faint hover:text-danger"
                    aria-label="Delete task"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            );
          })}
        </Panel>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="New task">
        <form onSubmit={handleCreate} className="space-y-3.5">
          <div>
            <Label>Task title</Label>
            <input className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g., Submit lab report, Pick up groceries" required />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <Label>Type</Label>
              <select className={inputCls} value={scope} onChange={(e) => setScope(e.target.value as TaskItem['scope'])}>
                <option value="personal">Personal</option>
                {isAdminOrAdult && <option value="assigned">Assign to member</option>}
                <option value="shared">Shared (claimable)</option>
              </select>
            </div>
            <div>
              <Label>Priority</Label>
              <select className={inputCls} value={priority} onChange={(e) => setPriority(e.target.value as any)}>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </div>
          </div>
          {scope === 'assigned' && (
            <div>
              <Label>Assign to</Label>
              <select className={inputCls} value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)}>
                {data.members.map((m) => <option key={m.id} value={m.id}>{m.name} ({m.relation})</option>)}
              </select>
            </div>
          )}
          <div>
            <Label>Due date</Label>
            <input type="date" className={inputCls} value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </div>
          <div>
            <Label>Notes (optional)</Label>
            <textarea rows={2} className={inputCls} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className={btnSecondary}>Cancel</button>
            <button type="submit" className={btnPrimary}>Save Task</button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(commentTask)} onClose={() => setCommentTask(null)} title={commentTask?.title || 'Comments'}>
        <div className="space-y-4">
          <div className="space-y-2 max-h-56 overflow-y-auto">
            {commentTask?.comments.length === 0 && <p className="text-xs text-muted">No comments yet.</p>}
            {commentTask?.comments.map((c) => (
              <div key={c.id} className="p-2.5 rounded-xl bg-bg border border-line text-xs">
                <span className="font-semibold text-ink">{memberMap.get(c.memberId)?.name || 'Member'}: </span>
                <span className="text-ink">{c.text}</span>
              </div>
            ))}
          </div>
          <form onSubmit={addComment} className="flex gap-2">
            <input className={inputCls} value={commentText} onChange={(e) => setCommentText(e.target.value)} placeholder="Add a note or update…" />
            <button type="submit" className={btnPrimary}>Post</button>
          </form>
        </div>
      </Modal>
    </div>
  );
};

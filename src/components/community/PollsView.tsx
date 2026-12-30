import React, { useState } from 'react';
import { CalendarPlus, Plus, Trash2, Vote } from 'lucide-react';
import type { FamilyMember, FamilyPoll, FamilyWorkspace, NavSection } from '../../types';
import { addDays, generateId, getTodayStr } from '../../utils/helpers';
import { EmptyState, Label, Modal, Panel, Pill, SectionTitle, btnPrimary, btnSecondary, inputCls } from '../common/UIPrimitives';

interface PollsViewProps {
  data: FamilyWorkspace;
  viewer: FamilyMember;
  onUpdate: (updater: (prev: FamilyWorkspace) => FamilyWorkspace) => void;
  onNavigate: (section: NavSection) => void;
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const PollsView: React.FC<PollsViewProps> = ({ data, viewer, onUpdate, onNavigate, onToast }) => {
  const today = getTodayStr();
  const [modalOpen, setModalOpen] = useState(false);
  const [question, setQuestion] = useState('');
  const [category, setCategory] = useState<FamilyPoll['category']>('outing');
  const [deadline, setDeadline] = useState(addDays(today, 3));
  const [optionsText, setOptionsText] = useState('');

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const opts = optionsText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    if (!question.trim() || opts.length < 2) {
      return onToast('Add a question and at least 2 options (one per line).', 'error');
    }
    const poll: FamilyPoll = {
      id: generateId('poll'),
      familyId: data.family.id,
      question: question.trim(),
      category,
      options: opts.map((label) => ({ id: generateId('opt'), label, voterMemberIds: [] })),
      deadline,
      eligibleRoles: ['admin', 'adult', 'child'],
      createdByMemberId: viewer.id,
      closed: false,
      createdAt: new Date().toISOString(),
    };
    onUpdate((prev) => ({ ...prev, polls: [poll, ...prev.polls] }));
    setQuestion('');
    setOptionsText('');
    setModalOpen(false);
    onToast('Poll created.', 'success');
  };

  const handleVote = (pollId: string, optionId: string) => {
    onUpdate((prev) => ({
      ...prev,
      polls: prev.polls.map((p) => {
        if (p.id !== pollId || p.closed) return p;
        return {
          ...p,
          options: p.options.map((o) => ({
            ...o,
            voterMemberIds:
              o.id === optionId
                ? Array.from(new Set([...o.voterMemberIds, viewer.id]))
                : o.voterMemberIds.filter((id) => id !== viewer.id),
          })),
        };
      }),
    }));
  };

  const convertToEvent = (poll: FamilyPoll) => {
    const winner = [...poll.options].sort((a, b) => b.voterMemberIds.length - a.voterMemberIds.length)[0];
    if (!winner) return;
    const evId = generateId('ev');
    onUpdate((prev) => ({
      ...prev,
      polls: prev.polls.map((p) => (p.id === poll.id ? { ...p, closed: true, convertedEventId: evId } : p)),
      events: [
        ...prev.events,
        {
          id: evId,
          familyId: data.family.id,
          title: winner.label,
          description: `Decided via family poll: "${poll.question}"`,
          date: poll.deadline >= today ? poll.deadline : addDays(today, 1),
          startTime: '18:00',
          endTime: '20:00',
          category: 'family',
          visibility: 'family',
          visibleToMemberIds: [],
          participantMemberIds: data.members.map((m) => m.id),
          rsvp: { [viewer.id]: 'going' },
          recurrence: 'none',
          reminderMinutes: 60,
          createdByMemberId: viewer.id,
          createdAt: new Date().toISOString(),
        },
      ],
    }));
    onToast(`Added "${winner.label}" to the shared calendar.`, 'success');
  };

  return (
    <div className="space-y-5 animate-subtle">
      <SectionTitle
        title="Plans & Polls"
        subtitle="Decide together on outings, restaurants, trips, and family plans — then send the winner straight to your calendar."
        action={
          <button onClick={() => setModalOpen(true)} className={btnPrimary}>
            <Plus className="w-4 h-4" /> New Poll
          </button>
        }
      />

      {data.polls.length === 0 ? (
        <EmptyState
          icon={<Vote className="w-5 h-5" />}
          title="No active polls"
          description="Create a quick poll so everyone has a voice in weekend plans."
          actionLabel="Create Poll"
          onAction={() => setModalOpen(true)}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {data.polls.map((poll) => {
            const totalVotes = poll.options.reduce((s, o) => s + o.voterMemberIds.length, 0);
            return (
              <Panel key={poll.id} className="p-5 space-y-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5 mb-1">
                      <Pill>{poll.category}</Pill>
                      <Pill tone={poll.closed ? 'neutral' : 'accent'}>
                        {poll.closed ? 'Decided' : `Closes ${poll.deadline}`}
                      </Pill>
                    </div>
                    <h3 className="text-sm font-semibold text-ink">{poll.question}</h3>
                  </div>
                  {(viewer.role === 'admin' || poll.createdByMemberId === viewer.id) && (
                    <button onClick={() => onUpdate((prev) => ({ ...prev, polls: prev.polls.filter((x) => x.id !== poll.id) }))} className="text-faint hover:text-danger">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <div className="space-y-2">
                  {poll.options.map((o) => {
                    const voted = o.voterMemberIds.includes(viewer.id);
                    const pct = totalVotes > 0 ? Math.round((o.voterMemberIds.length / totalVotes) * 100) : 0;
                    return (
                      <button
                        key={o.id}
                        disabled={poll.closed}
                        onClick={() => handleVote(poll.id, o.id)}
                        className={`w-full text-left p-2.5 rounded-xl border transition relative overflow-hidden ${
                          voted ? 'border-accent bg-accent-soft/40' : 'border-line bg-bg/50 hover:border-accent/40'
                        }`}
                      >
                        <div className="relative z-10 flex items-center justify-between text-xs">
                          <span className={`font-medium ${voted ? 'text-accent' : 'text-ink'}`}>{o.label}</span>
                          <span className="text-muted">{o.voterMemberIds.length} ({pct}%)</span>
                        </div>
                        <div className="mt-1.5 h-1 rounded-full bg-subtle overflow-hidden">
                          <div className="h-full bg-accent rounded-full transition-all" style={{ width: `${pct}%` }} />
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-line text-xs">
                  <span className="text-faint">{totalVotes} vote{totalVotes !== 1 ? 's' : ''}</span>
                  {poll.convertedEventId ? (
                    <button onClick={() => onNavigate('calendar')} className="text-accent font-medium hover:underline">
                      View on calendar
                    </button>
                  ) : (
                    totalVotes > 0 && !poll.closed && (
                      <button onClick={() => convertToEvent(poll)} className="inline-flex items-center gap-1 text-accent font-medium hover:underline">
                        <CalendarPlus className="w-3.5 h-3.5" /> Add winner to calendar
                      </button>
                    )
                  )}
                </div>
              </Panel>
            );
          })}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Create family poll">
        <form onSubmit={handleCreate} className="space-y-3.5">
          <div><Label>Question</Label><input className={inputCls} value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="e.g., Where should we go this weekend?" required /></div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <Label>Category</Label>
              <select className={inputCls} value={category} onChange={(e) => setCategory(e.target.value as any)}>
                {['outing', 'restaurant', 'destination', 'movie', 'activity', 'decision'].map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div><Label>Deadline</Label><input type="date" className={inputCls} value={deadline} onChange={(e) => setDeadline(e.target.value)} required /></div>
          </div>
          <div>
            <Label>Options (one per line)</Label>
            <textarea rows={4} className={inputCls} value={optionsText} onChange={(e) => setOptionsText(e.target.value)} placeholder={'Beach drive\nBotanical garden\nMovie night'} required />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className={btnSecondary}>Cancel</button>
            <button type="submit" className={btnPrimary}>Create Poll</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

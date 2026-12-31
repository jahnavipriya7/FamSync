import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  Edit3,
  History,
  Plus,
  RotateCcw,
  Target,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import type {
  ChallengeCategory,
  ChallengeDuration,
  ChallengeFormat,
  ChallengeMode,
  ChallengeOrGoal,
  ChallengeRecurrence,
  ChallengeVerification,
  FamilyMember,
  FamilyWorkspace,
} from '../../types';
import {
  buildDefaultMilestones,
  computeMilestonesAfterProgress,
  computePeriodEndDate,
  getChallengeLeaderboard,
  getCombinedGoalProgress,
  proposeRewardChange,
  respondToRewardChange,
  rolloverChallengePeriod,
} from '../../utils/challenges';
import { diffDays, formatDateShort, generateId, getTodayStr } from '../../utils/helpers';
import {
  AvatarDot,
  EmptyState,
  Label,
  Modal,
  Panel,
  Pill,
  SectionTitle,
  btnPrimary,
  btnSecondary,
  inputCls,
} from '../common/UIPrimitives';

interface ChallengesViewProps {
  data: FamilyWorkspace;
  viewer: FamilyMember;
  onUpdate: (updater: (prev: FamilyWorkspace) => FamilyWorkspace) => void;
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const CATEGORIES: ChallengeCategory[] = [
  'fitness',
  'steps',
  'running',
  'sports',
  'academic',
  'subject_marks',
  'reading',
  'productivity',
  'gaming',
  'household',
  'personal',
  'custom',
];

const DURATIONS: ChallengeDuration[] = ['daily', 'weekly', 'monthly', 'quarterly', 'yearly', 'custom', 'ongoing'];

export const ChallengesView: React.FC<ChallengesViewProps> = ({ data, viewer, onUpdate, onToast }) => {
  const today = getTodayStr();
  const challenges = data.challenges || [];
  const memberMap = useMemo(() => new Map(data.members.map((m) => [m.id, m])), [data.members]);

  const [tab, setTab] = useState<'active' | 'goals' | 'upcoming' | 'completed'>('active');
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Create form
  const [mode, setMode] = useState<ChallengeMode>('challenge');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<ChallengeCategory>('steps');
  const [format, setFormat] = useState<ChallengeFormat>('individual');
  const [duration, setDuration] = useState<ChallengeDuration>('weekly');
  const [recurrence, setRecurrence] = useState<ChallengeRecurrence>('weekly');
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(computePeriodEndDate(today, 'weekly'));
  const [targetValue, setTargetValue] = useState('10000');
  const [unit, setUnit] = useState('steps');
  const [metricMode, setMetricMode] = useState<ChallengeOrGoal['metricMode']>('sum');
  const [winningCriteria, setWinningCriteria] = useState('Highest total progress wins.');
  const [tieBreaker, setTieBreaker] = useState('');
  const [rules, setRules] = useState('');
  const [reward, setReward] = useState('');
  const [friendlyStake, setFriendlyStake] = useState('');
  const [verification, setVerification] = useState<ChallengeVerification>('manual');
  const [reminderDay, setReminderDay] = useState('Sunday');
  const [participants, setParticipants] = useState<string[]>(data.members.map((m) => m.id));

  // Progress log form inside detail modal
  const [logVal, setLogVal] = useState('');
  const [logNote, setLogNote] = useState('');
  const [logEvidence, setLogEvidence] = useState('');

  // Reward edit proposal
  const [rewardEditOpen, setRewardEditOpen] = useState(false);
  const [newReward, setNewReward] = useState('');
  const [newStake, setNewStake] = useState('');
  const [changeReason, setChangeReason] = useState('');

  // Dispute form
  const [disputeText, setDisputeText] = useState('');

  const selected = challenges.find((c) => c.id === selectedId) || null;

  const filtered = useMemo(() => {
    if (tab === 'goals') return challenges.filter((c) => c.mode === 'goal' && c.status !== 'completed');
    if (tab === 'active') return challenges.filter((c) => c.mode === 'challenge' && c.status === 'active');
    if (tab === 'upcoming') return challenges.filter((c) => c.status === 'upcoming');
    return challenges.filter((c) => c.status === 'completed' || c.periods.some((p) => p.status === 'completed'));
  }, [challenges, tab]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const target = Number(targetValue);
    if (!title.trim() || !Number.isFinite(target) || target <= 0) {
      return onToast('Enter a valid title and positive target.', 'error');
    }
    const chosenParticipants = participants.length ? participants : [viewer.id];
    const perId = generateId('per');
    const resolvedEnd = duration === 'custom' ? endDate : computePeriodEndDate(startDate, duration);
    const created: ChallengeOrGoal = {
      id: generateId('ch'),
      familyId: data.family.id,
      mode,
      title: title.trim(),
      description: description.trim() || undefined,
      category,
      rules: rules.trim() || undefined,
      format: mode === 'goal' ? (format === 'individual' ? 'individual' : 'collaborative') : format,
      duration,
      recurrence,
      startDate,
      endDate: resolvedEnd,
      participantMemberIds: chosenParticipants,
      targetValue: target,
      unit: unit.trim() || 'points',
      metricMode,
      winningCriteria: winningCriteria.trim() || `Reach ${target} ${unit.trim() || 'units'}`,
      tieBreaker: tieBreaker.trim() || undefined,
      reward: reward.trim() || (mode === 'goal' ? 'Shared celebration' : 'Winner picks weekend activity'),
      friendlyStake: friendlyStake.trim() || undefined,
      verificationMethod: verification,
      reminderDay: reminderDay || undefined,
      currentPeriodId: perId,
      periods: [
        {
          id: perId,
          label: `${startDate.slice(5)} – ${resolvedEnd.slice(5)}`,
          startDate,
          endDate: resolvedEnd,
          status: startDate > today ? 'upcoming' : 'active',
          winnerMemberIds: [],
          totalsByMember: {},
        },
      ],
      entries: [],
      milestones: buildDefaultMilestones(target),
      rewardChanges: [],
      disputes: [],
      status: startDate > today ? 'upcoming' : 'active',
      createdByMemberId: viewer.id,
      createdAt: new Date().toISOString(),
    };
    onUpdate((prev) => ({ ...prev, challenges: [created, ...(prev.challenges || [])] }));
    setCreateOpen(false);
    setTitle('');
    setDescription('');
    setReward('');
    setFriendlyStake('');
    setRules('');
    onToast(`${mode === 'goal' ? 'Goal' : 'Challenge'} created.`, 'success');
  };

  const handleLogProgress = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    const val = Number(logVal);
    if (!Number.isFinite(val) || val <= 0) return onToast('Enter a positive progress value.', 'error');

    const entry = {
      id: generateId('ce'),
      periodId: selected.currentPeriodId,
      memberId: viewer.id,
      value: val,
      note: logNote.trim() || undefined,
      evidenceRef: logEvidence.trim() || undefined,
      verified: selected.verificationMethod === 'manual',
      verifiedByMemberIds: [],
      createdAt: new Date().toISOString(),
    };

    onUpdate((prev) => ({
      ...prev,
      challenges: (prev.challenges || []).map((c) => {
        if (c.id !== selected.id) return c;
        const updated = { ...c, entries: [entry, ...c.entries] };
        return { ...updated, milestones: computeMilestonesAfterProgress(updated) };
      }),
    }));
    setLogVal('');
    setLogNote('');
    setLogEvidence('');
    onToast('Progress logged.', 'success');
  };

  const handleProposeReward = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !newReward.trim()) return;
    onUpdate((prev) => ({
      ...prev,
      challenges: (prev.challenges || []).map((c) =>
        c.id === selected.id
          ? proposeRewardChange(c, {
              proposedByMemberId: viewer.id,
              newReward,
              newStake,
              reason: changeReason,
            })
          : c
      ),
    }));
    setRewardEditOpen(false);
    setChangeReason('');
    onToast('Change proposed — waiting for participants to accept.', 'info');
  };

  const handleRollover = (ch: ChallengeOrGoal) => {
    onUpdate((prev) => ({
      ...prev,
      challenges: (prev.challenges || []).map((c) => (c.id === ch.id ? rolloverChallengePeriod(c, today) : c)),
    }));
    onToast(
      ch.recurrence === 'none'
        ? 'Period completed & winner saved to history.'
        : 'Saved past period winner & started the next recurring period.',
      'success'
    );
  };

  return (
    <div className="space-y-5 animate-subtle">
      <SectionTitle
        title="Challenges & Goals"
        subtitle={`Friendly competitions and recurring goals for ${data.family.name}. Non-monetary rewards only.`}
        action={
          <button
            onClick={() => {
              setMode(tab === 'goals' ? 'goal' : 'challenge');
              setStartDate(today);
              setEndDate(computePeriodEndDate(today, duration));
              setParticipants(data.members.map((m) => m.id));
              setCreateOpen(true);
            }}
            className={btnPrimary}
          >
            <Plus className="w-4 h-4" /> New {tab === 'goals' ? 'Goal' : 'Challenge'}
          </button>
        }
      />

      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <div className="inline-flex rounded-xl bg-subtle p-1 border border-line/60">
          {(
            [
              ['active', 'Challenges'],
              ['goals', 'Goals'],
              ['upcoming', 'Upcoming'],
              ['completed', 'History'],
            ] as const
          ).map(([id, label]) => (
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
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={tab === 'goals' ? <Target className="w-5 h-5" /> : <Trophy className="w-5 h-5" />}
          title={`No ${tab === 'goals' ? 'active goals' : `${tab} challenges`} yet`}
          description="Create a step sprint, reading goal, academic target, or custom friendly challenge."
          actionLabel={tab === 'goals' ? 'Create Goal' : 'Create Challenge'}
          onAction={() => {
            setMode(tab === 'goals' ? 'goal' : 'challenge');
            setCreateOpen(true);
          }}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((ch) => {
            const board = getChallengeLeaderboard(ch);
            const combined = getCombinedGoalProgress(ch);
            const daysLeft = diffDays(ch.endDate, today);
            const pendingChangeCount = ch.rewardChanges.filter((rc) => rc.status === 'pending').length;

            return (
              <div key={ch.id} onClick={() => setSelectedId(ch.id)} className="cursor-pointer">
                <Panel className="p-5 space-y-3.5 hover:border-accent/45 transition h-full">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 mb-1">
                      <Pill tone={ch.mode === 'goal' ? 'blue' : 'accent'}>
                        {ch.mode === 'goal' ? 'Goal' : 'Challenge'}
                      </Pill>
                      <Pill>{ch.category.replace('_', ' ')}</Pill>
                      {ch.recurrence !== 'none' && <Pill>{ch.recurrence}</Pill>}
                      {pendingChangeCount > 0 && <Pill tone="amber">Approval needed</Pill>}
                    </div>
                    <h3 className="text-sm font-semibold text-ink truncate">{ch.title}</h3>
                  </div>
                  <span className="text-[11px] text-muted shrink-0">
                    {ch.status === 'completed'
                      ? 'Completed'
                      : daysLeft < 0
                      ? 'Ended'
                      : daysLeft === 0
                      ? 'Ends today'
                      : `${daysLeft}d left`}
                  </span>
                </div>

                {ch.format === 'collaborative' ? (
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="text-muted">Combined progress</span>
                      <span className="font-semibold text-ink">
                        {combined.total.toLocaleString('en-IN')} / {ch.targetValue.toLocaleString('en-IN')} {ch.unit} ({combined.percent}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-subtle overflow-hidden">
                      <div className="h-full bg-accent rounded-full transition-all" style={{ width: `${combined.percent}%` }} />
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {board.slice(0, 3).map((row) => {
                      const m = memberMap.get(row.memberId);
                      return (
                        <div key={row.memberId} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="flex items-center gap-2 text-ink truncate">
                              <span className="text-[11px] text-faint w-4">#{row.rank}</span>
                              {m && <AvatarDot initials={m.initials} color={m.color} size="xs" />}
                              <span className="truncate font-medium">{m?.name || 'Member'}</span>
                            </span>
                            <span className="text-muted shrink-0">
                              {row.value.toLocaleString('en-IN')} {ch.unit}
                            </span>
                          </div>
                          <div className="h-1.5 rounded-full bg-subtle overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all"
                              style={{ width: `${row.percent}%`, backgroundColor: m?.color || 'var(--accent)' }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="pt-2 border-t border-line flex items-center justify-between text-[11px] text-muted">
                  <span className="truncate">Reward: <strong className="text-ink font-medium">{ch.reward}</strong></span>
                  <span className="shrink-0 ml-2 text-accent font-medium">View &amp; Log →</span>
                </div>
                </Panel>
              </div>
            );
          })}
        </div>
      )}

      {/* Detail Modal */}
      {selected && (() => {
        const board = getChallengeLeaderboard(selected);
        const combined = getCombinedGoalProgress(selected);
        const periodEntries = selected.entries.filter((e) => e.periodId === selected.currentPeriodId);
        const pastPeriods = selected.periods.filter((p) => p.status === 'completed');

        return (
          <Modal
            open
            onClose={() => setSelectedId(null)}
            title={selected.title}
            subtitle={`${selected.mode === 'goal' ? 'Goal' : 'Challenge'} · ${selected.startDate} to ${selected.endDate} · Target: ${selected.targetValue.toLocaleString('en-IN')} ${selected.unit}`}
          >
            <div className="space-y-4">
              {selected.description && <p className="text-xs text-muted leading-relaxed">{selected.description}</p>}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <div className="p-3 rounded-xl bg-subtle border border-line">
                  <div className="text-[10px] uppercase tracking-wider text-faint font-semibold">Reward</div>
                  <div className="text-ink font-medium mt-0.5">{selected.reward}</div>
                </div>
                {selected.friendlyStake && (
                  <div className="p-3 rounded-xl bg-subtle border border-line">
                    <div className="text-[10px] uppercase tracking-wider text-faint font-semibold">Friendly Stake</div>
                    <div className="text-ink font-medium mt-0.5">{selected.friendlyStake}</div>
                  </div>
                )}
              </div>

              {/* Pending Reward/Rule Changes requiring approval */}
              {selected.rewardChanges.map((rc) => {
                const proposer = memberMap.get(rc.proposedByMemberId)?.name || 'Member';
                const myDecision = rc.approvals[viewer.id];
                return (
                  <div
                    key={rc.id}
                    className={`p-3 rounded-xl border text-xs space-y-2 ${
                      rc.status === 'pending' ? 'border-amberaccent/40 bg-amberaccent-soft/50' : 'border-line bg-bg/60'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-ink">
                        Reward update proposed by {proposer}
                      </span>
                      <Pill tone={rc.status === 'approved' ? 'accent' : rc.status === 'rejected' ? 'danger' : 'amber'}>
                        {rc.status}
                      </Pill>
                    </div>
                    <div className="text-muted">
                      <span className="line-through">{rc.previousReward}</span> → <strong className="text-ink">{rc.newReward}</strong>
                      {rc.reason ? ` (${rc.reason})` : ''}
                    </div>
                    {rc.status === 'pending' && myDecision === 'pending' && (
                      <div className="flex gap-2">
                        <button
                          onClick={() =>
                            onUpdate((prev) => ({
                              ...prev,
                              challenges: (prev.challenges || []).map((c) =>
                                c.id === selected.id ? respondToRewardChange(c, rc.id, viewer.id, 'accepted') : c
                              ),
                            }))
                          }
                          className={btnPrimary}
                        >
                          <Check className="w-3.5 h-3.5" /> Accept
                        </button>
                        <button
                          onClick={() =>
                            onUpdate((prev) => ({
                              ...prev,
                              challenges: (prev.challenges || []).map((c) =>
                                c.id === selected.id ? respondToRewardChange(c, rc.id, viewer.id, 'rejected') : c
                              ),
                            }))
                          }
                          className={btnSecondary}
                        >
                          <X className="w-3.5 h-3.5" /> Decline
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Leaderboard or Combined Progress */}
              <div className="space-y-2 pt-2 border-t border-line">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                  {selected.format === 'collaborative'
                    ? `Combined Progress (${combined.total} / ${selected.targetValue} ${selected.unit})`
                    : 'Current Leaderboard'}
                </div>
                {board.map((row) => {
                  const m = memberMap.get(row.memberId);
                  return (
                    <div key={row.memberId} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="flex items-center gap-2 text-ink">
                          <span className="text-faint w-4">#{row.rank}</span>
                          {m && <AvatarDot initials={m.initials} color={m.color} size="xs" />}
                          <span className="font-medium">{m?.name}</span>
                        </span>
                        <span className="text-muted">
                          {row.value.toLocaleString('en-IN')} {selected.unit} ({row.percent}%)
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-subtle overflow-hidden">
                        <div className="h-full rounded-full" style={{ width: `${row.percent}%`, backgroundColor: m?.color || 'var(--accent)' }} />
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Milestones */}
              <div className="flex flex-wrap gap-1.5">
                {selected.milestones.map((ms) => (
                  <Pill key={ms.percent} tone={ms.reachedByMemberIds.length > 0 ? 'accent' : 'neutral'}>
                    {ms.percent}% · {ms.reachedByMemberIds.length} reached
                  </Pill>
                ))}
              </div>

              {/* Log Progress Form */}
              {selected.status !== 'completed' && (
                <form onSubmit={handleLogProgress} className="p-3 rounded-xl border border-line bg-subtle/50 space-y-2">
                  <div className="text-xs font-semibold text-ink">Log progress ({viewer.name})</div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="number"
                      step="any"
                      className={inputCls}
                      placeholder={`Value (${selected.unit})`}
                      value={logVal}
                      onChange={(e) => setLogVal(e.target.value)}
                      required
                    />
                    <input
                      className={inputCls}
                      placeholder="Note (optional)"
                      value={logNote}
                      onChange={(e) => setLogNote(e.target.value)}
                    />
                    <input
                      className={inputCls}
                      placeholder="Evidence link/ref (opt.)"
                      value={logEvidence}
                      onChange={(e) => setLogEvidence(e.target.value)}
                    />
                  </div>
                  <div className="flex justify-end">
                    <button type="submit" className={btnPrimary}>Log Entry</button>
                  </div>
                </form>
              )}

              {/* Recent Entries */}
              {periodEntries.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">Recent Logs</div>
                  <div className="divide-y divide-line max-h-36 overflow-y-auto">
                    {periodEntries.slice(0, 8).map((en) => (
                      <div key={en.id} className="py-1.5 flex items-center justify-between text-xs gap-2">
                        <span className="text-ink truncate">
                          <strong>{memberMap.get(en.memberId)?.name}</strong> +{en.value} {selected.unit}
                          {en.note ? ` · ${en.note}` : ''}
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {selected.verificationMethod === 'participant_confirm' && !en.verified && en.memberId !== viewer.id && (
                            <button
                              onClick={() =>
                                onUpdate((prev) => ({
                                  ...prev,
                                  challenges: (prev.challenges || []).map((c) =>
                                    c.id === selected.id
                                      ? {
                                          ...c,
                                          entries: c.entries.map((x) =>
                                            x.id === en.id
                                              ? {
                                                  ...x,
                                                  verified: true,
                                                  verifiedByMemberIds: Array.from(new Set([...x.verifiedByMemberIds, viewer.id])),
                                                }
                                              : x
                                          ),
                                        }
                                      : c
                                  ),
                                }))
                              }
                              className="text-accent font-medium hover:underline"
                            >
                              Verify
                            </button>
                          )}
                          <span className="text-[10px] text-faint">{en.verified ? 'Verified' : 'Pending'}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Past Period History */}
              {pastPeriods.length > 0 && (
                <div className="space-y-1.5 pt-2 border-t border-line">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-muted flex items-center gap-1">
                    <History className="w-3 h-3" /> Past Periods
                  </div>
                  {pastPeriods.map((p) => (
                    <div key={p.id} className="flex items-center justify-between text-xs p-2 rounded-lg bg-bg border border-line">
                      <span className="font-medium text-ink">{p.label}</span>
                      <span className="text-muted">
                        Winner: {p.winnerMemberIds.length ? p.winnerMemberIds.map((id) => memberMap.get(id)?.name).join(', ') : '—'}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {/* Dispute Box */}
              <div className="flex gap-2 pt-1">
                <input
                  className={`${inputCls} text-xs`}
                  placeholder="Flag a dispute or note for admin review…"
                  value={disputeText}
                  onChange={(e) => setDisputeText(e.target.value)}
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!disputeText.trim()) return;
                    onUpdate((prev) => ({
                      ...prev,
                      challenges: (prev.challenges || []).map((c) =>
                        c.id === selected.id
                          ? {
                              ...c,
                              disputes: [
                                { id: generateId('disp'), memberId: viewer.id, message: disputeText.trim(), resolved: false, createdAt: new Date().toISOString() },
                                ...c.disputes,
                              ],
                            }
                          : c
                      ),
                    }));
                    setDisputeText('');
                    onToast('Dispute logged for review.', 'info');
                  }}
                  className={btnSecondary}
                >
                  <AlertCircle className="w-3.5 h-3.5" /> Flag
                </button>
              </div>

              {/* Actions */}
              <div className="flex flex-wrap justify-between gap-2 pt-3 border-t border-line">
                <div className="flex gap-2">
                  <button
                    onClick={() => {
                      setNewReward(selected.reward);
                      setNewStake(selected.friendlyStake || '');
                      setRewardEditOpen(true);
                    }}
                    className={btnSecondary}
                  >
                    <Edit3 className="w-3.5 h-3.5" /> Edit Reward
                  </button>
                  {selected.status !== 'completed' && (
                    <button onClick={() => handleRollover(selected)} className={btnSecondary}>
                      <RotateCcw className="w-3.5 h-3.5" /> {selected.recurrence === 'none' ? 'Finish' : 'Close & Roll Next'}
                    </button>
                  )}
                </div>
                {(viewer.role === 'admin' || selected.createdByMemberId === viewer.id) && (
                  <button
                    onClick={() => {
                      onUpdate((prev) => ({ ...prev, challenges: (prev.challenges || []).filter((c) => c.id !== selected.id) }));
                      setSelectedId(null);
                      onToast('Removed.', 'info');
                    }}
                    className="px-3 py-1.5 rounded-xl text-xs font-medium text-danger hover:bg-danger-soft inline-flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Delete
                  </button>
                )}
              </div>
            </div>
          </Modal>
        );
      })()}

      {/* Reward Edit Proposal Modal */}
      <Modal
        open={rewardEditOpen}
        onClose={() => setRewardEditOpen(false)}
        title="Propose reward change"
        subtitle="Original terms stay preserved until all participants accept the updated reward."
      >
        <form onSubmit={handleProposeReward} className="space-y-3">
          <div><Label>Updated reward</Label><input className={inputCls} value={newReward} onChange={(e) => setNewReward(e.target.value)} required /></div>
          <div><Label>Friendly non-monetary stake (optional)</Label><input className={inputCls} value={newStake} onChange={(e) => setNewStake(e.target.value)} /></div>
          <div><Label>Reason for change</Label><input className={inputCls} value={changeReason} onChange={(e) => setChangeReason(e.target.value)} placeholder="Optional explanation" /></div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setRewardEditOpen(false)} className={btnSecondary}>Cancel</button>
            <button type="submit" className={btnPrimary}>Send for Approval</button>
          </div>
        </form>
      </Modal>

      {/* Create Challenge / Goal Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={`Create ${mode === 'goal' ? 'Goal' : 'Challenge'}`}
        subtitle="Non-monetary, friendly rewards only. Manual tracking is supported (no fake device sync)."
      >
        <form onSubmit={handleCreate} className="space-y-3">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-subtle">
            <button type="button" onClick={() => setMode('challenge')} className={`py-1.5 rounded-lg text-xs font-medium ${mode === 'challenge' ? 'bg-surface text-ink' : 'text-muted'}`}>
              Challenge (Leaderboard)
            </button>
            <button type="button" onClick={() => setMode('goal')} className={`py-1.5 rounded-lg text-xs font-medium ${mode === 'goal' ? 'bg-surface text-ink' : 'text-muted'}`}>
              Goal (Progress)
            </button>
          </div>
          <div><Label>Title</Label><input className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g., Weekly 50k Steps Sprint" required /></div>
          <div><Label>Description</Label><textarea rows={2} className={inputCls} value={description} onChange={(e) => setDescription(e.target.value)} /></div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <Label>Category</Label>
              <select className={inputCls} value={category} onChange={(e) => setCategory(e.target.value as ChallengeCategory)}>
                {CATEGORIES.map((c) => <option key={c} value={c}>{c.replace('_', ' ')}</option>)}
              </select>
            </div>
            <div>
              <Label>Format</Label>
              <select className={inputCls} value={format} onChange={(e) => setFormat(e.target.value as ChallengeFormat)}>
                <option value="individual">Individual</option>
                <option value="team">Team</option>
                <option value="collaborative">Collaborative (combined)</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <Label>Target</Label>
              <input type="number" className={inputCls} value={targetValue} onChange={(e) => setTargetValue(e.target.value)} required />
            </div>
            <div>
              <Label>Unit</Label>
              <input className={inputCls} value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="steps, books, km" />
            </div>
            <div>
              <Label>Metric</Label>
              <select className={inputCls} value={metricMode} onChange={(e) => setMetricMode(e.target.value as any)}>
                <option value="sum">Sum total</option>
                <option value="highest">Highest score</option>
                <option value="count">Count entries</option>
                <option value="first_to_target">First to target</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <Label>Duration</Label>
              <select
                className={inputCls}
                value={duration}
                onChange={(e) => {
                  const d = e.target.value as ChallengeDuration;
                  setDuration(d);
                  if (d !== 'custom') setEndDate(computePeriodEndDate(startDate, d));
                }}
              >
                {DURATIONS.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            </div>
            <div>
              <Label>Recurrence</Label>
              <select className={inputCls} value={recurrence} onChange={(e) => setRecurrence(e.target.value as ChallengeRecurrence)}>
                <option value="none">One-time</option>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
                <option value="quarterly">Quarterly</option>
                <option value="yearly">Yearly</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div><Label>Start date</Label><input type="date" className={inputCls} value={startDate} onChange={(e) => setStartDate(e.target.value)} /></div>
            <div><Label>End date</Label><input type="date" className={inputCls} value={endDate} onChange={(e) => setEndDate(e.target.value)} /></div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div><Label>Reward</Label><input className={inputCls} value={reward} onChange={(e) => setReward(e.target.value)} placeholder="Winner chooses movie" /></div>
            <div><Label>Friendly stake (non-monetary)</Label><input className={inputCls} value={friendlyStake} onChange={(e) => setFriendlyStake(e.target.value)} placeholder="e.g., Buy coffee" /></div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <Label>Verification</Label>
              <select className={inputCls} value={verification} onChange={(e) => setVerification(e.target.value as ChallengeVerification)}>
                <option value="manual">Manual honour system</option>
                <option value="evidence">Evidence note/link</option>
                <option value="participant_confirm">Participant confirmation</option>
                <option value="admin_moderation">Admin moderation</option>
              </select>
            </div>
            <div><Label>Reminder day</Label><input className={inputCls} value={reminderDay} onChange={(e) => setReminderDay(e.target.value)} placeholder="Sunday" /></div>
          </div>
          <div>
            <Label>Winning criteria / Tie-breaker</Label>
            <input className={inputCls} value={winningCriteria} onChange={(e) => setWinningCriteria(e.target.value)} />
          </div>
          <div>
            <Label>Participants</Label>
            <div className="flex flex-wrap gap-1.5">
              {data.members.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() =>
                    setParticipants((prev) => prev.includes(m.id) ? prev.filter((x) => x !== m.id) : [...prev, m.id])
                  }
                  className={`px-2.5 py-1 rounded-full text-xs border ${
                    participants.includes(m.id) ? 'bg-accent-soft text-accent border-accent/40' : 'border-line text-muted'
                  }`}
                >
                  {m.name}
                </button>
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setCreateOpen(false)} className={btnSecondary}>Cancel</button>
            <button type="submit" className={btnPrimary}>Create</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

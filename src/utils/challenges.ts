import type {
  ChallengeOrGoal,
  ChallengePeriod,
  ChallengeRecurrence,
  ChallengeRewardChange,
} from '../types/index.ts';
import { addDays, generateId, getTodayStr } from './helpers.ts';

export function buildDefaultMilestones(targetValue: number) {
  return [25, 50, 75, 100].map((percent) => ({
    percent,
    label: `${percent}% (${Math.round((targetValue * percent) / 100)})`,
    reachedByMemberIds: [] as string[],
  }));
}

export function computePeriodEndDate(startDate: string, duration: ChallengeOrGoal['duration']): string {
  switch (duration) {
    case 'daily':
      return startDate;
    case 'weekly':
      return addDays(startDate, 6);
    case 'monthly':
      return addDays(startDate, 29);
    case 'quarterly':
      return addDays(startDate, 89);
    case 'yearly':
      return addDays(startDate, 364);
    case 'ongoing':
      return addDays(startDate, 3650);
    default:
      return addDays(startDate, 13);
  }
}

export function computeNextPeriodDates(prevEnd: string, recurrence: ChallengeRecurrence): { startDate: string; endDate: string; label: string } {
  const startDate = addDays(prevEnd, 1);
  let endDate = startDate;
  if (recurrence === 'daily') endDate = startDate;
  else if (recurrence === 'weekly') endDate = addDays(startDate, 6);
  else if (recurrence === 'monthly') endDate = addDays(startDate, 29);
  else if (recurrence === 'quarterly') endDate = addDays(startDate, 89);
  else if (recurrence === 'yearly') endDate = addDays(startDate, 364);
  else endDate = addDays(startDate, 6);

  const label = recurrence === 'daily'
    ? `Day ${startDate}`
    : recurrence === 'monthly'
    ? startDate.slice(0, 7)
    : recurrence === 'yearly'
    ? `Year ${startDate.slice(0, 4)}`
    : `${startDate.slice(5)} – ${endDate.slice(5)}`;
  return { startDate, endDate, label };
}

export function getChallengeTotalsForPeriod(
  ch: ChallengeOrGoal,
  periodId = ch.currentPeriodId
): Record<string, number> {
  const totals: Record<string, number> = {};
  for (const id of ch.participantMemberIds) totals[id] = 0;

  const periodEntries = ch.entries.filter((e) => e.periodId === periodId);
  for (const e of periodEntries) {
    if (ch.metricMode === 'highest') {
      totals[e.memberId] = Math.max(totals[e.memberId] || 0, e.value);
    } else if (ch.metricMode === 'count') {
      totals[e.memberId] = (totals[e.memberId] || 0) + 1;
    } else {
      totals[e.memberId] = (totals[e.memberId] || 0) + e.value;
    }
  }
  return totals;
}

export function getChallengeLeaderboard(
  ch: ChallengeOrGoal,
  periodId = ch.currentPeriodId
): { memberId: string; value: number; percent: number; rank: number }[] {
  const totals = getChallengeTotalsForPeriod(ch, periodId);
  const rows = ch.participantMemberIds
    .map((memberId) => {
      const value = Math.round((totals[memberId] || 0) * 100) / 100;
      const percent = ch.targetValue > 0 ? Math.min(100, Math.round((value / ch.targetValue) * 100)) : 0;
      return { memberId, value, percent, rank: 1 };
    })
    .sort((a, b) => b.value - a.value);

  // Assign tie-aware ranks
  for (let i = 0; i < rows.length; i++) {
    if (i > 0 && rows[i].value === rows[i - 1].value) {
      rows[i].rank = rows[i - 1].rank;
    } else {
      rows[i].rank = i + 1;
    }
  }
  return rows;
}

export function getCombinedGoalProgress(
  ch: ChallengeOrGoal,
  periodId = ch.currentPeriodId
): { total: number; percent: number } {
  const totals = getChallengeTotalsForPeriod(ch, periodId);
  const total = Math.round(Object.values(totals).reduce((s, v) => s + v, 0) * 100) / 100;
  const percent = ch.targetValue > 0 ? Math.min(100, Math.round((total / ch.targetValue) * 100)) : 0;
  return { total, percent };
}

export function computeMilestonesAfterProgress(ch: ChallengeOrGoal): ChallengeOrGoal['milestones'] {
  const totals = getChallengeTotalsForPeriod(ch, ch.currentPeriodId);
  return ch.milestones.map((ms) => {
    const threshold = (ch.targetValue * ms.percent) / 100;
    const reached = new Set(ms.reachedByMemberIds);
    for (const [memberId, val] of Object.entries(totals)) {
      if (val >= threshold) reached.add(memberId);
    }
    return { ...ms, reachedByMemberIds: Array.from(reached) };
  });
}

/**
 * Propose a reward/stake/rule change. Agreed terms are NOT silently overwritten —
 * participants must approve before the new reward takes effect.
 */
export function proposeRewardChange(
  ch: ChallengeOrGoal,
  params: {
    proposedByMemberId: string;
    newReward: string;
    newStake?: string;
    newRules?: string;
    reason?: string;
  }
): ChallengeOrGoal {
  const approvals: Record<string, 'pending' | 'accepted' | 'rejected'> = {};
  for (const id of ch.participantMemberIds) {
    approvals[id] = id === params.proposedByMemberId ? 'accepted' : 'pending';
  }
  const allAccepted = Object.values(approvals).every((s) => s === 'accepted');
  const change: ChallengeRewardChange = {
    id: generateId('rchg'),
    proposedByMemberId: params.proposedByMemberId,
    proposedAt: new Date().toISOString(),
    previousReward: ch.reward,
    newReward: params.newReward.trim(),
    previousStake: ch.friendlyStake,
    newStake: params.newStake?.trim(),
    previousRules: ch.rules,
    newRules: params.newRules?.trim(),
    reason: params.reason?.trim(),
    approvals,
    status: allAccepted ? 'approved' : 'pending',
  };

  return {
    ...ch,
    reward: allAccepted ? change.newReward : ch.reward,
    friendlyStake: allAccepted ? change.newStake : ch.friendlyStake,
    rules: allAccepted ? change.newRules : ch.rules,
    rewardChanges: [change, ...ch.rewardChanges],
  };
}

export function respondToRewardChange(
  ch: ChallengeOrGoal,
  changeId: string,
  memberId: string,
  decision: 'accepted' | 'rejected'
): ChallengeOrGoal {
  const updatedChanges = ch.rewardChanges.map((rc) => {
    if (rc.id !== changeId || rc.status !== 'pending') return rc;
    const approvals = { ...rc.approvals, [memberId]: decision };
    const anyRejected = Object.values(approvals).some((s) => s === 'rejected');
    const allAccepted = Object.values(approvals).every((s) => s === 'accepted');
    const status: ChallengeRewardChange['status'] = anyRejected
      ? 'rejected'
      : allAccepted
      ? 'approved'
      : 'pending';
    return { ...rc, approvals, status };
  });

  const target = updatedChanges.find((rc) => rc.id === changeId);
  if (target?.status === 'approved') {
    return {
      ...ch,
      reward: target.newReward,
      friendlyStake: target.newStake,
      rules: target.newRules ?? ch.rules,
      rewardChanges: updatedChanges,
    };
  }
  return { ...ch, rewardChanges: updatedChanges };
}

/**
 * Roll a recurring challenge/goal into its next period while preserving the
 * completed period snapshot (winner, totals, timestamp) in history.
 */
export function rolloverChallengePeriod(
  ch: ChallengeOrGoal,
  todayStr = getTodayStr()
): ChallengeOrGoal {
  const current = ch.periods.find((p) => p.id === ch.currentPeriodId);
  if (!current || current.status === 'completed') return ch;

  const totals = getChallengeTotalsForPeriod(ch, current.id);
  const board = getChallengeLeaderboard(ch, current.id);
  const topVal = board[0]?.value || 0;
  const winnerMemberIds = topVal > 0 ? board.filter((r) => r.value === topVal).map((r) => r.memberId) : [];

  const closedPeriod: ChallengePeriod = {
    ...current,
    status: 'completed',
    totalsByMember: totals,
    winnerMemberIds,
    completedAt: new Date().toISOString(),
  };

  if (ch.recurrence === 'none') {
    return {
      ...ch,
      status: 'completed',
      periods: ch.periods.map((p) => (p.id === current.id ? closedPeriod : p)),
    };
  }

  const nextDates = computeNextPeriodDates(current.endDate >= todayStr ? current.endDate : addDays(todayStr, -1), ch.recurrence);
  const nextPeriod: ChallengePeriod = {
    id: generateId('per'),
    label: nextDates.label,
    startDate: nextDates.startDate,
    endDate: nextDates.endDate,
    status: 'active',
    winnerMemberIds: [],
    totalsByMember: {},
  };

  return {
    ...ch,
    startDate: nextPeriod.startDate,
    endDate: nextPeriod.endDate,
    currentPeriodId: nextPeriod.id,
    status: 'active',
    periods: [...ch.periods.map((p) => (p.id === current.id ? closedPeriod : p)), nextPeriod],
    milestones: buildDefaultMilestones(ch.targetValue),
  };
}

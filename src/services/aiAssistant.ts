import type {
  AIChatMessage,
  AIDataCard,
  AIProposedAction,
  ChallengeOrGoal,
  ExpenseCategory,
  FamilyMember,
  FamilyPoll,
  FamilyWorkspace,
  NavSection,
  TimetableSlot,
} from '../types/index.ts';
import {
  addDays,
  canAccessFinance,
  canEditFinance,
  canViewMemory,
  canViewVaultDoc,
  computeMonthlyExpenses,
  computeSubscriptionTotals,
  detectConflictsForDate,
  eventOccursOnDate,
  formatCurrency,
  formatDateShort,
  formatTime12h,
  generateId,
  getEventDisplayForViewer,
  getMonthStr,
  getTodayStr,
  getUpcomingBirthdays,
  isFriendsWorkspace,
} from '../utils/helpers.ts';
import {
  buildDefaultMilestones,
  computeMilestonesAfterProgress,
  computePeriodEndDate,
  getChallengeLeaderboard,
  getCombinedGoalProgress,
} from '../utils/challenges.ts';
import { computeSimplifiedSettlements } from '../utils/financeSplits.ts';
import {
  findCommonFreeSlots,
  getVisibleWishlistItems,
  getWorkloadDistribution,
  searchDecisions,
} from '../utils/intelligence.ts';

export interface AssistantReply {
  reply: string;
  dataCards: AIDataCard[];
  proposedActions: AIProposedAction[];
  source: 'gemini-live' | 'local-engine';
}

export const SECTION_LABELS: Record<NavSection, string> = {
  calendar: 'Calendar',
  tasks: 'Tasks',
  timetable: 'Timetable',
  memories: 'Memories',
  wall: 'Family Wall',
  connect: 'Connect',
  hangouts: 'Hangouts',
  wishlist: 'Wishlist',
  challenges: 'Challenges',
  trips: 'Trips',
  education: 'Education',
  routines: 'Routines',
  finances: 'Finances',
  vault: 'Vault',
  announcements: 'Board',
  polls: 'Polls',
  ai: 'FamBee',
  settings: 'Settings',
};

export const SECTION_EXAMPLES: Record<NavSection, string[]> = {
  calendar: [
    'Create an event for cleaning my bike next Sunday at 5 PM',
    'Find a time when everyone is free today',
    'Summarize my family today',
  ],
  tasks: [
    'Assign grocery shopping for tomorrow',
    'Who has the lightest workload?',
    'Show my pending tasks',
  ],
  timetable: [
    'Add mathematics class on Monday and Wednesday from 10 to 11 AM',
    'Show weekly schedule conflicts',
  ],
  memories: [
    'Find all pictures from our last trip',
    'Show memories from last year',
  ],
  wall: [
    'Summarize my family today',
    'Show upcoming birthdays',
  ],
  connect: [
    'Show the current availability of everyone',
    'Request a pickup from college at 5 PM',
  ],
  hangouts: [
    'Find a time when everyone is free today',
    'What did we decide about weekend lunch?',
  ],
  wishlist: [
    'Add a MacBook to my wishlist',
    'Show unclaimed wishlist items',
  ],
  challenges: [
    'Create a weekly 50,000 step challenge',
    'Create a yearly goal to read 12 books',
    'Show my active challenges',
  ],
  trips: [
    'Summarize upcoming trips',
    'What is happening this week?',
  ],
  education: [
    'Show upcoming exams',
    'What is everyone doing tomorrow?',
  ],
  routines: [
    'Summarize my family today',
    'Show my pending tasks',
  ],
  finances: [
    'Record an expense of 3000 rupees for electricity',
    'How much did we spend this month?',
    'Who owes whom?',
  ],
  vault: [
    'Find my driving licence',
    'Search insurance documents',
    'Which documents expire soon?',
  ],
  announcements: [
    'Post an announcement about the family meeting tomorrow',
    'What did we decide?',
  ],
  polls: [
    'Create a poll asking everyone where they want to go this weekend',
    'What did we decide?',
  ],
  ai: [
    'Summarize my family today',
    'Find a time when everyone is free today',
    'What did we decide?',
  ],
  settings: [
    'Summarize my family today',
    'Show upcoming birthdays',
  ],
};

export async function checkAIStatus(): Promise<{ hasGeminiKey: boolean; aiService: string }> {
  try {
    const res = await fetch('/api/status');
    if (res.ok) {
      const json = await res.json();
      return { hasGeminiKey: Boolean(json.hasGeminiKey), aiService: json.aiService || 'Local Engine' };
    }
  } catch {
    // static mode
  }
  return { hasGeminiKey: false, aiService: 'Local Grounded Engine' };
}

export function buildAuthorizedContext(
  ws: FamilyWorkspace,
  viewer: FamilyMember,
  activeSection: NavSection = 'ai'
) {
  const allowFinance = canAccessFinance(ws.family, viewer.role);
  const month = getMonthStr();
  const today = getTodayStr();
  const albumMap = new Map(ws.albums.map((a) => [a.id, a]));

  const visibleEvents = ws.events
    .map((e) => {
      const proj = getEventDisplayForViewer(e, viewer, ws.family);
      if (!proj.visible) return null;
      return {
        id: e.id,
        title: proj.title,
        date: e.date,
        startTime: e.startTime,
        endTime: e.endTime,
        location: proj.location,
        category: e.category,
        redacted: proj.redacted,
      };
    })
    .filter(Boolean)
    .slice(0, 50);

  const visibleDocs = isFriendsWorkspace(ws.family)
    ? []
    : ws.documents
        .filter((d) => canViewVaultDoc(d, viewer, ws.family))
        .slice(0, 30)
        .map((d) => ({ id: d.id, title: d.title, category: d.category, fileName: d.fileName, expiryDate: d.expiryDate }));

  const visibleTimetables = ws.timetables
    .filter(
      (t) =>
        t.memberId === viewer.id ||
        t.visibleToFamily ||
        (viewer.role === 'admin' && ws.family.permissions.parentsCanViewChildTimetable)
    )
    .slice(0, 60)
    .map((t) => ({
      id: t.id,
      memberId: t.memberId,
      memberName: ws.members.find((m) => m.id === t.memberId)?.name,
      dayOfWeek: t.dayOfWeek,
      startTime: t.startTime,
      endTime: t.endTime,
      title: t.title,
      type: t.type,
      location: t.location,
    }));

  const visibleMemories = ws.memories
    .filter((m) => canViewMemory(m, m.albumId ? albumMap.get(m.albumId) : undefined, viewer))
    .slice(0, 40)
    .map((m) => ({ id: m.id, title: m.title, type: m.type, date: m.date, location: m.location, caption: m.caption }));

  return {
    today,
    month,
    activeSection,
    family: { name: ws.family.name, currencySymbol: ws.family.currencySymbol },
    viewer: { id: viewer.id, name: viewer.name, role: viewer.role },
    members: ws.members.map((m) => ({ id: m.id, name: m.name, relation: m.relation, role: m.role })),
    events: visibleEvents,
    timetables: visibleTimetables,
    birthdays: getUpcomingBirthdays(ws.members, today, 60).map((b) => ({
      name: b.member.name,
      kind: b.kind,
      date: b.nextDate,
      daysUntil: b.daysUntil,
    })),
    tasks: ws.tasks
      .filter((t) => !t.completed && (t.scope !== 'personal' || t.ownerMemberId === viewer.id))
      .slice(0, 40)
      .map((t) => ({ id: t.id, title: t.title, dueDate: t.dueDate, scope: t.scope, assignedMemberIds: t.assignedMemberIds })),
    availability: Object.values(ws.availability).map((a) => ({
      member: ws.members.find((m) => m.id === a.memberId)?.name,
      status: a.status,
      expectedReturnTime: a.expectedReturnTime,
    })),
    announcements: ws.announcements.slice(0, 10).map((a) => ({ title: a.title, message: a.message })),
    polls: ws.polls.slice(0, 10).map((p) => ({ question: p.question, closed: p.closed, deadline: p.deadline })),
    memories: visibleMemories,
    documents: visibleDocs,
    challenges: (ws.challenges || []).slice(0, 20).map((c) => ({
      id: c.id,
      title: c.title,
      mode: c.mode,
      category: c.category,
      targetValue: c.targetValue,
      unit: c.unit,
      endDate: c.endDate,
      status: c.status,
    })),
    trips: (ws.trips || []).slice(0, 10).map((t) => ({
      id: t.id,
      title: t.title,
      destination: t.destination,
      startDate: t.startDate,
      endDate: t.endDate,
      status: t.status,
    })),
    workspaceType: ws.family.workspaceType || 'family',
    financeAuthorized: allowFinance,
    expenseSummary: allowFinance ? computeMonthlyExpenses(ws, month) : null,
    subscriptionsSummary: allowFinance ? computeSubscriptionTotals(ws.subscriptions) : null,
  };
}

export async function askFamSyncAI(
  message: string,
  ws: FamilyWorkspace,
  viewer: FamilyMember,
  history: AIChatMessage[],
  activeSection: NavSection = 'ai'
): Promise<AssistantReply> {
  try {
    const res = await fetch('/api/assistant', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message,
        context: buildAuthorizedContext(ws, viewer, activeSection),
        history: history.slice(-6).map((h) => ({ role: h.role, content: h.content })),
      }),
    });
    if (res.ok) {
      const json = await res.json();
      if (json && typeof json.reply === 'string') {
        return {
          reply: json.reply,
          dataCards: Array.isArray(json.dataCards) ? json.dataCards : [],
          proposedActions: Array.isArray(json.proposedActions) ? json.proposedActions : [],
          source: 'gemini-live',
        };
      }
    }
  } catch {
    // static / offline fallback
  }
  return runLocalAssistant(message, ws, viewer, activeSection);
}

/**
 * Centralized, permission-checked executor for confirmed AI actions.
 * Used identically by both the full FamBee chat view and the universal
 * floating voice assistant so every mutation persists in the real workspace.
 */
export function executeProposedAIAction(
  prev: FamilyWorkspace,
  action: AIProposedAction,
  viewer: FamilyMember
): { next: FamilyWorkspace; ok: boolean; message: string } {
  const p = action.payload || {};
  const today = getTodayStr();

  switch (action.type) {
    case 'add_event': {
      const isShared = (p.visibility || 'family') === 'family';
      if (viewer.role === 'child' && isShared && !prev.family.permissions.childrenCanCreateSharedEvents) {
        return { next: prev, ok: false, message: 'You do not have permission to create shared family events.' };
      }
      const evTitle = String(p.title || 'Event').trim();
      const evDate = String(p.date || today);
      const evStart = String(p.startTime || '18:00');
      const evEnd = String(p.endTime || '19:00');

      // Duplicate guard: retrying the same confirmed command must never double-create
      const duplicate = prev.events.find(
        (e) =>
          !e.cancelled &&
          e.title.toLowerCase() === evTitle.toLowerCase() &&
          e.date === evDate &&
          e.startTime === evStart
      );
      if (duplicate) {
        return { next: prev, ok: true, message: `"${duplicate.title}" is already on your Calendar.` };
      }

      const next: FamilyWorkspace = {
        ...prev,
        events: [
          ...prev.events,
          {
            id: generateId('ev'),
            familyId: prev.family.id,
            title: evTitle,
            description: p.description ? String(p.description) : undefined,
            date: evDate,
            startTime: evStart,
            endTime: evEnd,
            location: p.location ? String(p.location) : undefined,
            category: p.category || 'family',
            visibility: p.visibility || 'family',
            visibleToMemberIds: [],
            participantMemberIds: Array.isArray(p.participantMemberIds) && p.participantMemberIds.length
              ? p.participantMemberIds
              : [viewer.id],
            rsvp: { [viewer.id]: 'going' },
            recurrence: p.recurrence || 'none',
            reminderMinutes: 30,
            createdByMemberId: viewer.id,
            createdAt: new Date().toISOString(),
          },
        ],
      };
      return { next, ok: true, message: `Added "${evTitle}" to Calendar.` };
    }

    case 'add_challenge': {
      const targetValue = Number(p.targetValue) || 10;
      const startDate = String(p.startDate || today);
      const duration = (p.duration || 'weekly') as ChallengeOrGoal['duration'];
      const endDate = String(p.endDate || computePeriodEndDate(startDate, duration));
      const perId = generateId('per');
      const created: ChallengeOrGoal = {
        id: generateId('ch'),
        familyId: prev.family.id,
        mode: p.mode === 'goal' ? 'goal' : 'challenge',
        title: String(p.title || 'New Challenge'),
        description: p.description ? String(p.description) : undefined,
        category: p.category || 'custom',
        format: p.format || (p.mode === 'goal' ? 'collaborative' : 'individual'),
        duration,
        recurrence: p.recurrence || 'none',
        startDate,
        endDate,
        participantMemberIds: Array.isArray(p.participantMemberIds) && p.participantMemberIds.length
          ? p.participantMemberIds
          : prev.members.map((m) => m.id),
        targetValue,
        unit: String(p.unit || 'points'),
        metricMode: 'sum',
        winningCriteria: `Reach ${targetValue} ${p.unit || 'points'}`,
        reward: String(p.reward || 'Friendly celebration'),
        verificationMethod: 'manual',
        reminderDay: p.reminderDay ? String(p.reminderDay) : undefined,
        currentPeriodId: perId,
        periods: [{ id: perId, label: `${startDate.slice(5)} – ${endDate.slice(5)}`, startDate, endDate, status: 'active', winnerMemberIds: [], totalsByMember: {} }],
        entries: [],
        milestones: buildDefaultMilestones(targetValue),
        rewardChanges: [],
        disputes: [],
        status: 'active',
        createdByMemberId: viewer.id,
        createdAt: new Date().toISOString(),
      };
      return {
        next: { ...prev, challenges: [created, ...(prev.challenges || [])] },
        ok: true,
        message: `Created ${created.mode} "${created.title}".`,
      };
    }

    case 'log_challenge_progress': {
      const ch = (prev.challenges || []).find((c) => c.id === p.challengeId);
      if (!ch) return { next: prev, ok: false, message: 'Challenge or goal not found.' };
      const val = Number(p.value);
      if (!Number.isFinite(val) || val <= 0) return { next: prev, ok: false, message: 'Enter a positive progress value.' };
      const entry = {
        id: generateId('ce'),
        periodId: ch.currentPeriodId,
        memberId: viewer.id,
        value: val,
        note: p.note ? String(p.note) : undefined,
        verified: true,
        verifiedByMemberIds: [],
        createdAt: new Date().toISOString(),
      };
      return {
        next: {
          ...prev,
          challenges: (prev.challenges || []).map((c) => {
            if (c.id !== ch.id) return c;
            const updated = { ...c, entries: [entry, ...c.entries] };
            return { ...updated, milestones: computeMilestonesAfterProgress(updated) };
          }),
        },
        ok: true,
        message: `Logged ${val} ${ch.unit} on "${ch.title}".`,
      };
    }

    case 'add_task': {
      const targetIds: string[] = Array.isArray(p.assignedMemberIds) ? p.assignedMemberIds : [viewer.id];
      const assigningOthers = targetIds.some((id) => id !== viewer.id);
      if (viewer.role === 'child' && assigningOthers && p.scope === 'assigned') {
        return { next: prev, ok: false, message: 'Only adults or administrators can assign tasks to other members.' };
      }
      const next: FamilyWorkspace = {
        ...prev,
        tasks: [
          {
            id: generateId('task'),
            familyId: prev.family.id,
            title: String(p.title || 'New Task'),
            scope: p.scope || (assigningOthers ? 'assigned' : 'personal'),
            ownerMemberId: viewer.id,
            assignedMemberIds: p.scope === 'shared' ? [] : targetIds,
            dueDate: p.dueDate || undefined,
            priority: p.priority || 'medium',
            completed: false,
            comments: [],
            createdAt: new Date().toISOString(),
          },
          ...prev.tasks,
        ],
      };
      return { next, ok: true, message: `Saved task "${p.title || 'task'}".` };
    }

    case 'add_timetable_slot': {
      const targetMemberId = String(p.memberId || viewer.id);
      const targetMember = prev.members.find((m) => m.id === targetMemberId);
      if (
        targetMemberId !== viewer.id &&
        !(viewer.role === 'admin' || (viewer.role === 'adult' && targetMember?.role === 'child'))
      ) {
        return { next: prev, ok: false, message: 'You can only edit your own timetable (or a child’s if permitted).' };
      }
      const days: number[] = Array.isArray(p.daysOfWeek) && p.daysOfWeek.length ? p.daysOfWeek : [1];
      const createdSlots: TimetableSlot[] = days.map((dow) => ({
        id: generateId('tt'),
        familyId: prev.family.id,
        memberId: targetMemberId,
        dayOfWeek: dow,
        startTime: String(p.startTime || '09:00'),
        endTime: String(p.endTime || '10:00'),
        title: String(p.title || 'Class'),
        type: (p.type || 'custom') as TimetableSlot['type'],
        location: p.location ? String(p.location) : undefined,
        instructor: p.instructor ? String(p.instructor) : undefined,
        recurrence: p.recurrence || 'weekly',
        visibleToFamily: true,
      }));
      return {
        next: { ...prev, timetables: [...prev.timetables, ...createdSlots] },
        ok: true,
        message: `Added ${createdSlots.length} timetable slot${createdSlots.length > 1 ? 's' : ''} for "${p.title || 'Class'}".`,
      };
    }

    case 'add_expense': {
      if (!canEditFinance(prev.family, viewer.role)) {
        return { next: prev, ok: false, message: 'You do not have permission to modify household finances.' };
      }
      const amount = Number(p.amount);
      if (!Number.isFinite(amount) || amount <= 0) {
        return { next: prev, ok: false, message: 'Expense amount must be greater than zero.' };
      }
      const next: FamilyWorkspace = {
        ...prev,
        expenses: [
          {
            id: generateId('ex'),
            familyId: prev.family.id,
            title: String(p.title || 'Expense'),
            amount,
            type: p.type === 'income' ? 'income' : 'expense',
            category: p.category || 'Household',
            date: p.date || today,
            ownerMemberId: viewer.id,
            isRecurring: false,
            paid: true,
            createdAt: new Date().toISOString(),
          },
          ...prev.expenses,
        ],
      };
      return { next, ok: true, message: `Recorded ${formatCurrency(amount, prev.family.currencySymbol)} in Finances.` };
    }

    case 'add_announcement': {
      const next: FamilyWorkspace = {
        ...prev,
        announcements: [
          {
            id: generateId('ann'),
            familyId: prev.family.id,
            title: String(p.title || 'Family Update'),
            message: String(p.message || ''),
            authorMemberId: viewer.id,
            pinned: Boolean(p.pinned),
            acknowledgedByIds: [viewer.id],
            createdAt: new Date().toISOString(),
          },
          ...prev.announcements,
        ],
      };
      return { next, ok: true, message: `Published announcement "${p.title || 'Family Update'}".` };
    }

    case 'add_poll': {
      const opts: string[] = Array.isArray(p.options)
        ? p.options.map((o: any) => String(o).trim()).filter(Boolean)
        : [];
      if (opts.length < 2) {
        return { next: prev, ok: false, message: 'A poll needs at least 2 options.' };
      }
      const poll: FamilyPoll = {
        id: generateId('poll'),
        familyId: prev.family.id,
        question: String(p.question || 'Family poll'),
        category: p.category || 'outing',
        options: opts.map((label) => ({ id: generateId('opt'), label, voterMemberIds: [] })),
        deadline: String(p.deadline || addDays(today, 3)),
        eligibleRoles: ['admin', 'adult', 'child'],
        createdByMemberId: viewer.id,
        closed: false,
        createdAt: new Date().toISOString(),
      };
      return { next: { ...prev, polls: [poll, ...prev.polls] }, ok: true, message: 'Created family poll.' };
    }

    case 'add_request': {
      const reqId = generateId('req');
      const evId = generateId('ev');
      const reqDate = String(p.requestedDate || today);
      const reqTime = String(p.requestedTime || '17:00');
      const endH = Math.min(23, Number(reqTime.split(':')[0] || 17) + 1);
      const next: FamilyWorkspace = {
        ...prev,
        requests: [
          {
            id: reqId,
            familyId: prev.family.id,
            type: p.type || 'pickup',
            title: String(p.title || 'Pickup request'),
            fromLocation: p.fromLocation ? String(p.fromLocation) : undefined,
            destination: p.destination ? String(p.destination) : 'Home',
            requestedDate: reqDate,
            requestedTime: reqTime,
            requesterMemberId: viewer.id,
            status: 'open',
            linkedEventId: evId,
            createdAt: new Date().toISOString(),
          },
          ...prev.requests,
        ],
        events: [
          ...prev.events,
          {
            id: evId,
            familyId: prev.family.id,
            title: `Pickup: ${p.title || 'Request'}`,
            location: p.fromLocation ? String(p.fromLocation) : undefined,
            date: reqDate,
            startTime: reqTime,
            endTime: `${String(endH).padStart(2, '0')}:${reqTime.split(':')[1] || '00'}`,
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
      };
      return { next, ok: true, message: 'Posted pickup request & synced to Calendar.' };
    }

    case 'add_wishlist': {
      const name = String(p.name || 'New Wish').trim();
      return {
        next: {
          ...prev,
          wishlist: [
            {
              id: generateId('wish'),
              familyId: prev.family.id,
              ownerMemberId: viewer.id,
              name,
              category: p.category || 'product',
              priority: p.priority || 'medium',
              visibility: 'shared',
              createdAt: new Date().toISOString(),
            },
            ...(prev.wishlist || []),
          ],
        },
        ok: true,
        message: `Added "${name}" to your Wishlist.`,
      };
    }

    case 'delete_event': {
      const ev = prev.events.find((e) => e.id === p.id);
      if (!ev) return { next: prev, ok: false, message: 'Event no longer exists.' };
      if (viewer.role !== 'admin' && ev.createdByMemberId !== viewer.id) {
        return { next: prev, ok: false, message: 'Only the creator or an administrator can delete this event.' };
      }
      return {
        next: { ...prev, events: prev.events.filter((e) => e.id !== ev.id) },
        ok: true,
        message: `Deleted event "${ev.title}".`,
      };
    }

    case 'delete_task': {
      const t = prev.tasks.find((x) => x.id === p.id);
      if (!t) return { next: prev, ok: false, message: 'Task no longer exists.' };
      if (viewer.role !== 'admin' && t.ownerMemberId !== viewer.id) {
        return { next: prev, ok: false, message: 'Only the owner or an administrator can delete this task.' };
      }
      return {
        next: { ...prev, tasks: prev.tasks.filter((x) => x.id !== t.id) },
        ok: true,
        message: `Deleted task "${t.title}".`,
      };
    }

    case 'delete_timetable_slot': {
      const s = prev.timetables.find((x) => x.id === p.id);
      if (!s) return { next: prev, ok: false, message: 'Timetable slot no longer exists.' };
      if (viewer.role !== 'admin' && s.memberId !== viewer.id) {
        return { next: prev, ok: false, message: 'You can only delete your own timetable slots.' };
      }
      return {
        next: { ...prev, timetables: prev.timetables.filter((x) => x.id !== s.id) },
        ok: true,
        message: `Deleted timetable entry "${s.title}".`,
      };
    }

    default:
      return { next: prev, ok: false, message: 'Unsupported action type.' };
  }
}

const DAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function extractDaysOfWeek(text: string): number[] {
  const l = text.toLowerCase();
  if (l.includes('weekday')) return [1, 2, 3, 4, 5];
  if (l.includes('weekend')) return [0, 6];
  if (l.includes('every day') || l.includes('daily')) return [0, 1, 2, 3, 4, 5, 6];
  const found: number[] = [];
  DAY_NAMES.forEach((d, idx) => {
    if (new RegExp(`\\b${d.slice(0, 3)}\\w*\\b`, 'i').test(l)) found.push(idx);
  });
  return found;
}

function resolveDateFromText(text: string, today: string): string {
  const l = text.toLowerCase();
  if (l.includes('today')) return today;
  if (l.includes('tomorrow')) return addDays(today, 1);
  if (l.includes('next week')) return addDays(today, 7);
  const [y, m, d] = today.split('-').map(Number);
  const now = new Date(y, m - 1, d);
  for (let i = 0; i < DAY_NAMES.length; i++) {
    if (l.includes(DAY_NAMES[i])) {
      let diff = i - now.getDay();
      if (diff <= 0) diff += 7;
      return addDays(today, diff);
    }
  }
  return addDays(today, 1);
}

function parseTimeRange(text: string): { start: string; end: string } | null {
  const range = text.match(/from\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*(?:to|-|–)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)/i);
  if (range) {
    const endAP = range[6].toLowerCase();
    const startAP = (range[3] || endAP).toLowerCase();
    const to24 = (hRaw: string, mRaw: string | undefined, ap: string) => {
      let h = parseInt(hRaw, 10);
      const min = mRaw ? parseInt(mRaw, 10) : 0;
      if (ap === 'pm' && h < 12) h += 12;
      if (ap === 'am' && h === 12) h = 0;
      return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
    };
    let start = to24(range[1], range[2], startAP);
    const end = to24(range[4], range[5], endAP);
    // Handle "from 11 to 1 PM" -> 11:00 to 13:00
    if (start >= end && !range[3] && endAP === 'pm') {
      start = to24(range[1], range[2], 'am');
    }
    if (start < end) return { start, end };
  }
  return null;
}

function parseSingleTime(text: string): string | null {
  const m = text.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i);
  if (m) {
    let h = parseInt(m[1], 10);
    const min = m[2] ? parseInt(m[2], 10) : 0;
    const ap = m[3].toLowerCase();
    if (ap === 'pm' && h < 12) h += 12;
    if (ap === 'am' && h === 12) h = 0;
    return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
  }
  return null;
}

function findMentionedMember(text: string, members: FamilyMember[]): FamilyMember | undefined {
  const l = text.toLowerCase();
  return members.find((m) => l.includes(m.name.toLowerCase())) || members.find((m) => l.includes(m.relation.toLowerCase()));
}

function inferTimetableType(text: string): TimetableSlot['type'] {
  const l = text.toLowerCase();
  if (/math/.test(l)) return 'mathematics';
  if (/lab/.test(l)) return 'laboratory';
  if (/gym|workout|yoga/.test(l)) return 'gym';
  if (/sport|cricket|football|swim|tennis|badminton/.test(l)) return 'sports';
  if (/college|lecture/.test(l)) return 'college';
  if (/school/.test(l)) return 'school';
  if (/tuition/.test(l)) return 'tuition';
  if (/coach/.test(l)) return 'coaching';
  if (/work|office/.test(l)) return 'work';
  if (/appoint|doctor|dentist/.test(l)) return 'appointment';
  return 'custom';
}

export function cleanEventTitleAndDescription(
  rawText: string,
  targetMember?: FamilyMember
): { title: string; description?: string } {
  const l = rawText.toLowerCase();
  if (l.includes('dentist')) {
    return { title: `Dentist Appointment${targetMember ? ` (${targetMember.name})` : ''}`, description: 'Scheduled dentist visit.' };
  }
  if (l.includes('family dinner') || /\bdinner\b/.test(l)) {
    return { title: 'Family Dinner' };
  }

  let body = rawText
    .trim()
    .replace(/^(please\s+)?(create|add|schedule|remind(?:\s+me)?|book|plan|make|set\s+up|put)\s+/i, '')
    .replace(/^(an?\s+|the\s+|my\s+)?(calendar\s+)?(event|appointment|meeting|reminder)\s*/i, '')
    .replace(/^(for|to|about|called|named|titled|regarding)\s+/i, '')
    .replace(/\s+(on\s+(monday|tuesday|wednesday|thursday|friday|saturday|sunday)|next\s+\w+|this\s+\w+|tomorrow|today|at\s+\d.*|from\s+\d.*).*$/i, '')
    .replace(/[.?]+$/, '')
    .trim();

  if (!body || body.length < 2) return { title: 'Event' };

  // Convert gerund phrasing like "cleaning my bike" -> title "Clean bike", description "Clean the bike."
  const gerundMatch = body.match(/^([a-z]{3,})ing\s+(my|our|the)?\s*(.+)$/i);
  if (gerundMatch) {
    const rawVerb = gerundMatch[1].toLowerCase();
    const baseVerb = rawVerb.endsWith('n') && rawVerb.length > 4 && rawVerb[rawVerb.length - 2] === rawVerb[rawVerb.length - 1]
      ? rawVerb.slice(0, -1)
      : rawVerb === 'mak' || rawVerb === 'tak' || rawVerb === 'driv' || rawVerb === 'organiz' || rawVerb === 'prepar'
      ? `${rawVerb}e`
      : rawVerb;
    const obj = gerundMatch[3].trim();
    const title = `${baseVerb.charAt(0).toUpperCase() + baseVerb.slice(1)} ${obj}`;
    return { title, description: `${baseVerb.charAt(0).toUpperCase() + baseVerb.slice(1)} the ${obj}.` };
  }

  const title = body.charAt(0).toUpperCase() + body.slice(1);
  return { title };
}

export function runLocalAssistant(
  raw: string,
  ws: FamilyWorkspace,
  viewer: FamilyMember,
  activeSection: NavSection = 'ai'
): AssistantReply {
  const text = raw.trim();
  const l = text.toLowerCase();
  const today = getTodayStr();
  const month = getMonthStr();
  const sym = ws.family.currencySymbol;
  const allowFinance = canAccessFinance(ws.family, viewer.role);
  const canWriteFinance = canEditFinance(ws.family, viewer.role);
  const albumMap = new Map(ws.albums.map((a) => [a.id, a]));
  const mentioned = findMentionedMember(text, ws.members);

  // 0. Smart Daily / Weekly Briefing ("Summarize my family today", "What is happening this week?")
  if (/(summarize|briefing|overview|what(?:'s|\s+is)\s+happening|daily summary|weekly summary)/.test(l)) {
    const isWeek = /week/.test(l);
    const evList = ws.events.filter((e) => {
      if (!isWeek) return eventOccursOnDate(e, today);
      for (let i = 0; i < 7; i++) if (eventOccursOnDate(e, addDays(today, i))) return true;
      return false;
    }).filter((e) => getEventDisplayForViewer(e, viewer, ws.family).visible);
    const pendingTasks = ws.tasks.filter((t) => !t.completed && (t.scope !== 'personal' || t.ownerMemberId === viewer.id));
    const activeChallenges = (ws.challenges || []).filter((c) => c.status === 'active');
    const upcomingTrips = (ws.trips || []).filter((t) => t.status !== 'completed');
    const bdays = getUpcomingBirthdays(ws.members, today, 14);
    const settlements = allowFinance ? computeSimplifiedSettlements(ws.expenses) : [];

    const items: { label: string; value: string; hint?: string }[] = [
      { label: isWeek ? 'Events (7 days)' : 'Events today', value: String(evList.length), hint: evList[0]?.title },
      { label: 'Pending tasks', value: String(pendingTasks.length), hint: pendingTasks[0]?.title },
      { label: 'Active challenges & goals', value: String(activeChallenges.length), hint: activeChallenges[0]?.title },
      { label: 'Upcoming trips', value: String(upcomingTrips.length), hint: upcomingTrips[0]?.title },
    ];
    if (bdays.length) items.push({ label: 'Birthdays soon', value: String(bdays.length), hint: `${bdays[0].member.name} (${bdays[0].daysUntil}d)` });
    if (settlements.length && allowFinance) items.push({ label: 'Open split settlements', value: String(settlements.length) });

    return {
      reply: `Here is your ${isWeek ? 'weekly' : 'daily'} briefing for ${ws.family.name} (${isFriendsWorkspace(ws.family) ? 'Friends' : 'Family'}):`,
      dataCards: [{ title: `${ws.family.name} Briefing`, items }],
      proposedActions: [],
      source: 'local-engine',
    };
  }

  // 0b. Challenges & Goals queries & creation via FamBee
  if (/(challenge|goal|books?\s+this\s+year|step\s+challenge)/.test(l) || activeSection === 'challenges') {
    if (/(create|start|add|set\s+up|new)\b/.test(l)) {
      const isGoal = /\bgoal\b|books?\s+this\s+year|read\s+\d+/.test(l);
      const isYearly = /year|annual/.test(l);
      const isMonthly = /month/.test(l);
      const isDaily = /daily|every\s+day/.test(l);
      const duration: ChallengeOrGoal['duration'] = isYearly ? 'yearly' : isMonthly ? 'monthly' : isDaily ? 'daily' : 'weekly';
      const numMatch = l.replace(/,/g, '').match(/(\d+)/);
      const targetValue = numMatch ? Number(numMatch[1]) : 10000;
      const category = /step/.test(l) ? 'steps' : /book|read/.test(l) ? 'reading' : /run/.test(l) ? 'running' : /sport|badminton/.test(l) ? 'sports' : /mark|math|exam/.test(l) ? 'academic' : 'custom';
      const unit = /step/.test(l) ? 'steps' : /book/.test(l) ? 'books' : /km/.test(l) ? 'km' : 'points';
      const title = category === 'steps'
        ? `${duration.charAt(0).toUpperCase() + duration.slice(1)} ${targetValue.toLocaleString('en-IN')} Steps Challenge`
        : category === 'reading'
        ? `Read ${targetValue} Books (${duration})`
        : text.replace(/^(please\s+)?(create|start|add|set\s+up)\s+(a|an)?\s*/i, '').trim() || 'New Challenge';
      return {
        reply: `I prepared a ${isGoal ? 'goal' : 'challenge'}: "${title}" (${duration}, target ${targetValue.toLocaleString('en-IN')} ${unit}). Confirm to create it.`,
        dataCards: [],
        proposedActions: [
          {
            id: generateId('act'),
            type: 'add_challenge',
            label: `Create ${isGoal ? 'Goal' : 'Challenge'}`,
            summary: `${title} · ${duration} · ${targetValue.toLocaleString('en-IN')} ${unit}`,
            payload: {
              mode: isGoal ? 'goal' : 'challenge',
              title,
              category,
              duration,
              recurrence: duration,
              startDate: today,
              targetValue,
              unit,
              format: isGoal ? 'collaborative' : 'individual',
              reminderDay: /sunday/.test(l) ? 'Sunday' : undefined,
            },
            status: 'pending',
          },
        ],
        source: 'local-engine',
      };
    }

    const list = ws.challenges || [];
    return {
      reply: list.length ? `Here are the challenges & goals in ${ws.family.name}:` : `No challenges or goals in ${ws.family.name} yet.`,
      dataCards: list.length
        ? [{
            title: 'Challenges & Goals',
            items: list.slice(0, 6).map((c) => {
              if (c.format === 'collaborative') {
                const comb = getCombinedGoalProgress(c);
                return { label: c.title, value: `${comb.total}/${c.targetValue} ${c.unit} (${comb.percent}%)` };
              }
              const top = getChallengeLeaderboard(c)[0];
              const leader = top ? ws.members.find((m) => m.id === top.memberId)?.name : undefined;
              return { label: c.title, value: leader ? `Leader: ${leader} (${top.value})` : `${c.targetValue} ${c.unit}` };
            }),
          }]
        : [],
      proposedActions: [],
      source: 'local-engine',
    };
  }

  // 0c. Who owes whom?
  if (/(who owes|split|settle|balances?)/.test(l)) {
    if (!allowFinance) {
      return { reply: 'Financial split information is restricted for your role.', dataCards: [], proposedActions: [], source: 'local-engine' };
    }
    const st = computeSimplifiedSettlements(ws.expenses);
    return {
      reply: st.length ? `Here are the pending split settlements in ${ws.family.name}:` : 'Everyone is all settled up!',
      dataCards: st.length
        ? [{
            title: 'Who Owes Whom',
            items: st.map((s) => ({
              label: `${ws.members.find((m) => m.id === s.fromMemberId)?.name || 'Member'} → ${ws.members.find((m) => m.id === s.toMemberId)?.name || 'Member'}`,
              value: formatCurrency(s.amount, sym),
            })),
          }]
        : [],
      proposedActions: [],
      source: 'local-engine',
    };
  }

  // 0d. Wishlist queries & additions (strictly respects secret reservations)
  if (l.includes('wishlist') || activeSection === 'wishlist') {
    if (/(add|put|save)\b/.test(l)) {
      const itemName = text
        .replace(/^(please\s+)?(add|put|save)\s+(a|an|the)?\s*/i, '')
        .replace(/\s+(to|on|in)\s+(my|our|the)?\s*wishlist.*$/i, '')
        .trim();
      if (itemName.length >= 2) {
        return {
          reply: `I can add "${itemName}" to your Wishlist. Confirm below.`,
          dataCards: [],
          proposedActions: [{
            id: generateId('act'),
            type: 'add_wishlist',
            label: `Add "${itemName}"`,
            summary: `Shared wishlist item for ${viewer.name}`,
            payload: { name: itemName, category: 'product', priority: 'medium' },
            status: 'pending',
          }],
          source: 'local-engine',
        };
      }
    }
    const items = getVisibleWishlistItems(ws.wishlist || [], viewer);
    const filtered = /unclaimed|available/.test(l)
      ? items.filter((w) => !w.isOwnItem && !w.reservedByMemberId)
      : items;
    return {
      reply: filtered.length ? `Here are ${filtered.length} visible wishlist item${filtered.length > 1 ? 's' : ''}:` : 'No matching wishlist items yet.',
      dataCards: filtered.length ? [{
        title: 'Wishlist',
        items: filtered.slice(0, 6).map((w) => ({
          label: w.name,
          value: ws.members.find((m) => m.id === w.ownerMemberId)?.name || 'Member',
          hint: w.isOwnItem ? 'Your wish' : w.reservedByMemberId ? 'Reserved (secret)' : 'Unclaimed',
        })),
      }] : [],
      proposedActions: [],
      source: 'local-engine',
    };
  }

  // 0e. Family Digital Twin — Find common free time
  if (/find.*time|everyone.*free|common.*free|when.*free/.test(l)) {
    const targetDate = resolveDateFromText(text, today);
    const slots = findCommonFreeSlots(ws, targetDate);
    return {
      reply: slots.length
        ? `Based on authorized schedules, everyone is free during these windows on ${formatDateShort(targetDate, today)}:`
        : `No common 1-hour free window found on ${formatDateShort(targetDate, today)}.`,
      dataCards: slots.length ? [{
        title: `Common Free Windows (${formatDateShort(targetDate, today)})`,
        items: slots.slice(0, 6).map((s) => ({ label: s.label, value: 'Free' })),
      }] : [],
      proposedActions: [],
      source: 'local-engine',
    };
  }

  // 0f. "What did we decide?"
  if (/what did we decide|what.*chose|what.*selected|what restaurant did/.test(l)) {
    const matches = searchDecisions(ws, text);
    return {
      reply: matches.length ? 'Here is what I found in your authorized polls and board:' : 'No matching decisions found in polls or announcements.',
      dataCards: matches.length ? [{ title: 'Decisions Found', items: matches.map((m) => ({ label: m.title, value: m.source, hint: m.detail })) }] : [],
      proposedActions: [],
      source: 'local-engine',
    };
  }

  // 0g. Smart workload fairness suggestion
  if (/busiest|workload|lightest|who should take|fair/.test(l)) {
    const load = getWorkloadDistribution(ws, today);
    return {
      reply: `Current authorized workload overview (least busy first):`,
      dataCards: [{
        title: 'Workload Distribution',
        items: load.map((row) => ({ label: row.name, value: `${row.pendingTasks} tasks · ${row.weeklyEvents} events` })),
      }],
      proposedActions: [],
      source: 'local-engine',
    };
  }

  // 0h. Upcoming exams query
  if (/exam|assignment|academic/.test(l) || activeSection === 'education') {
    const upcoming = [...ws.academics].filter((a) => !a.completed).sort((a, b) => a.date.localeCompare(b.date));
    return {
      reply: upcoming.length ? `There are ${upcoming.length} upcoming academic item${upcoming.length > 1 ? 's' : ''}:` : 'No pending exams or assignments.',
      dataCards: upcoming.length ? [{
        title: 'Education Tracker',
        items: upcoming.slice(0, 6).map((a) => ({ label: a.title, value: formatDateShort(a.date, today), hint: a.subject })),
      }] : [],
      proposedActions: [],
      source: 'local-engine',
    };
  }

  // 1. Delete commands (strictly confirmation-gated + RBAC)
  if (/^(delete|remove|cancel)\b/.test(l)) {
    if (activeSection === 'timetable' || l.includes('class') || l.includes('slot')) {
      const slot = ws.timetables.find((s) => l.includes(s.title.toLowerCase()));
      if (slot) {
        if (viewer.role !== 'admin' && slot.memberId !== viewer.id) {
          return { reply: 'You can only delete your own timetable entries.', dataCards: [], proposedActions: [], source: 'local-engine' };
        }
        return {
          reply: `Please confirm removing "${slot.title}" from ${DAY_SHORT[slot.dayOfWeek]}'s timetable.`,
          dataCards: [],
          proposedActions: [{ id: generateId('act'), type: 'delete_timetable_slot', label: `Delete "${slot.title}"`, summary: `${DAY_SHORT[slot.dayOfWeek]} · ${formatTime12h(slot.startTime)}`, payload: { id: slot.id, title: slot.title }, status: 'pending' }],
          source: 'local-engine',
        };
      }
    }
    const ev = ws.events.find((e) => l.includes(e.title.toLowerCase()));
    if (ev && (viewer.role === 'admin' || ev.createdByMemberId === viewer.id)) {
      return {
        reply: `Please confirm deleting "${ev.title}" from your calendar.`,
        dataCards: [],
        proposedActions: [{ id: generateId('act'), type: 'delete_event', label: `Delete "${ev.title}"`, summary: `${ev.date} · ${formatTime12h(ev.startTime)}`, payload: { id: ev.id, title: ev.title }, status: 'pending' }],
        source: 'local-engine',
      };
    }
    const tk = ws.tasks.find((t) => l.includes(t.title.toLowerCase()));
    if (tk && (viewer.role === 'admin' || tk.ownerMemberId === viewer.id)) {
      return {
        reply: `Please confirm deleting task "${tk.title}".`,
        dataCards: [],
        proposedActions: [{ id: generateId('act'), type: 'delete_task', label: `Delete "${tk.title}"`, summary: tk.dueDate || 'No deadline', payload: { id: tk.id, title: tk.title }, status: 'pending' }],
        source: 'local-engine',
      };
    }
  }

  // 2. Poll creation
  if (/(create|start|make|post)\b.*poll/.test(l) || (activeSection === 'polls' && /(create|ask|vote)/.test(l))) {
    const qMatch = text.match(/asking\s+(?:everyone\s+)?(.+)/i);
    const question = qMatch
      ? qMatch[1].replace(/[.?]+$/, '').trim().replace(/^./, (c) => c.toUpperCase()) + '?'
      : 'Where should we go this weekend?';
    const isTrip = /where|go|trip|weekend|outing|dinner|lunch/.test(l);
    const options = /restaurant|lunch|dinner|eat/.test(l)
      ? ['Home-cooked meal', 'Family restaurant', 'Café outing']
      : isTrip
      ? ['Beach drive', 'Park & café', 'Movie night']
      : ['Option A', 'Option B', 'Option C'];

    return {
      reply: `I prepared a family poll for everyone to vote on. Confirm to publish it.`,
      dataCards: [{ title: 'Poll Preview', items: options.map((o, i) => ({ label: `Option ${i + 1}`, value: o })) }],
      proposedActions: [
        {
          id: generateId('act'),
          type: 'add_poll',
          label: 'Create Poll',
          summary: `"${question}" · Closes ${formatDateShort(addDays(today, 3), today)}`,
          payload: {
            question,
            category: /dinner|lunch|restaurant/.test(l) ? 'restaurant' : 'outing',
            options,
            deadline: addDays(today, 3),
          },
          status: 'pending',
        },
      ],
      source: 'local-engine',
    };
  }

  // 3. Announcement posting
  if (/(post|publish|share|send)\b.*(announcement|notice|update)/.test(l) || (activeSection === 'announcements' && /(post|announce|meeting|remind)/.test(l) && !/summary|recent|show/.test(l))) {
    const about = text.match(/(?:about|regarding|that|:)\s+(.+)/i)?.[1]?.trim() || text.replace(/^(post|publish|share|send)\s+(an?\s+)?(announcement|notice|update)\s*/i, '').trim() || 'Family update';
    const title = about.length > 52 ? `${about.slice(0, 49)}...` : about.charAt(0).toUpperCase() + about.slice(1);
    return {
      reply: 'I drafted this announcement for the Family Board. Please confirm to publish.',
      dataCards: [],
      proposedActions: [
        {
          id: generateId('act'),
          type: 'add_announcement',
          label: 'Publish Announcement',
          summary: `${title} — "${about}"`,
          payload: { title, message: about.charAt(0).toUpperCase() + about.slice(1), pinned: /important|urgent|meeting/.test(l) },
          status: 'pending',
        },
      ],
      source: 'local-engine',
    };
  }

  // 4. Vault document search (e.g., "Find my driving licence")
  if (
    activeSection === 'vault' ||
    /(find|search|where|show|open)\b.*(licence|license|passport|certificate|insurance|policy|document|pdf|record|aadhar|pan|property)/.test(l)
  ) {
    if (/(find|search|where|show|open|expire)/.test(l)) {
      const accessible = ws.documents.filter((d) => canViewVaultDoc(d, viewer, ws.family));
      const keywords = l
        .replace(/find|search|show|where|is|my|our|the|open|document|documents|vault|please|me/g, '')
        .split(/\s+/)
        .filter((w) => w.length >= 3);
      const matches = l.includes('expire')
        ? accessible.filter((d) => d.expiryDate)
        : keywords.length
        ? accessible.filter((d) =>
            keywords.some(
              (k) =>
                d.title.toLowerCase().includes(k) ||
                d.category.toLowerCase().includes(k) ||
                d.fileName.toLowerCase().includes(k)
            )
          )
        : accessible;

      if (viewer.role === 'child' && !ws.family.permissions.childrenCanViewVault && accessible.length === 0) {
        return { reply: 'Vault documents are restricted for your role. Ask a family admin to update access permissions.', dataCards: [], proposedActions: [], source: 'local-engine' };
      }

      return {
        reply: matches.length
          ? `I found ${matches.length} accessible document${matches.length > 1 ? 's' : ''} in your Vault:`
          : 'I could not find any matching authorized documents in your Vault.',
        dataCards: matches.length
          ? [{
              title: 'Vault Matches',
              items: matches.slice(0, 6).map((d) => ({
                label: d.title,
                value: d.category,
                hint: d.expiryDate ? `Expires ${d.expiryDate}` : d.sensitive ? 'Password protected' : d.fileName,
              })),
            }]
          : [],
        proposedActions: [],
        source: 'local-engine',
      };
    }
  }

  // 5. Timetable slot creation (e.g. "Add mathematics class on Monday and Wednesday from 10 to 11 AM")
  const hasDays = extractDaysOfWeek(text);
  const range = parseTimeRange(text);
  if (
    (activeSection === 'timetable' && /(add|schedule|create|put)\b/.test(l)) ||
    (/(add|schedule|create)\b.*(class|lecture|lab|gym|tuition|coaching|timetable|mathematics|math|work|sports)/.test(l) && hasDays.length > 0)
  ) {
    const days = hasDays.length ? hasDays : [1];
    const start = range?.start || parseSingleTime(text) || '10:00';
    const end =
      range?.end ||
      `${String(Math.min(23, Number(start.split(':')[0]) + 1)).padStart(2, '0')}:${start.split(':')[1]}`;
    const targetMember = mentioned || viewer;
    const type = inferTimetableType(text);
    const cleanedTitle = text
      .replace(/^(please\s+)?(add|schedule|create|put)\s+(a|an|the)?\s*/i, '')
      .replace(/\b(for\s+\w+|on\s+(monday|tuesday|wednesday|thursday|friday|saturday|sunday|and|,|\s)+|from\s+.*|at\s+\d.*)/gi, '')
      .trim();
    const title = cleanedTitle.length >= 2 ? cleanedTitle.charAt(0).toUpperCase() + cleanedTitle.slice(1) : type.charAt(0).toUpperCase() + type.slice(1);

    if (
      targetMember.id !== viewer.id &&
      !(viewer.role === 'admin' || (viewer.role === 'adult' && targetMember.role === 'child'))
    ) {
      return { reply: `You do not have permission to edit ${targetMember.name}'s timetable.`, dataCards: [], proposedActions: [], source: 'local-engine' };
    }

    return {
      reply: `I can add "${title}" to ${targetMember.name}'s timetable on ${days.map((d) => DAY_SHORT[d]).join(', ')} (${formatTime12h(start)} – ${formatTime12h(end)}). Please confirm.`,
      dataCards: [],
      proposedActions: [
        {
          id: generateId('act'),
          type: 'add_timetable_slot',
          label: `Add "${title}"`,
          summary: `${targetMember.name} · ${days.map((d) => DAY_SHORT[d]).join(', ')} · ${formatTime12h(start)} – ${formatTime12h(end)}`,
          payload: { title, memberId: targetMember.id, daysOfWeek: days, startTime: start, endTime: end, type, recurrence: 'weekly' },
          status: 'pending',
        },
      ],
      source: 'local-engine',
    };
  }

  // 6. Connect availability & pickup requests
  if (/(availability|where is everyone|who is home|status of everyone|current status)/.test(l) || (activeSection === 'connect' && /(status|available|home|everyone)/.test(l))) {
    const items = ws.members.map((m) => {
      const av = ws.availability[m.id];
      return {
        label: m.name,
        value: av?.status || 'No update',
        hint: av?.expectedReturnTime ? `Back ${formatTime12h(av.expectedReturnTime)}` : undefined,
      };
    });
    return {
      reply: `Here is the current family availability (${ws.members.length} members):`,
      dataCards: [{ title: 'Family Availability', items }],
      proposedActions: [],
      source: 'local-engine',
    };
  }

  if (/(pickup|pick up|need a ride|drop me)/.test(l)) {
    const time = parseSingleTime(text) || '17:00';
    const date = resolveDateFromText(text, today);
    const fromLoc = text.match(/from\s+([a-zA-Z0-9\s]+?)(?:\s+at|\s+to|$)/i)?.[1]?.trim();
    return {
      reply: `I can post a pickup request for ${formatDateShort(date, today)} at ${formatTime12h(time)}${fromLoc ? ` from ${fromLoc}` : ''}. Confirm below.`,
      dataCards: [],
      proposedActions: [
        {
          id: generateId('act'),
          type: 'add_request',
          label: 'Post Pickup Request',
          summary: `${fromLoc ? `From ${fromLoc} · ` : ''}${formatDateShort(date, today)} at ${formatTime12h(time)}`,
          payload: { type: 'pickup', title: fromLoc ? `Pickup from ${fromLoc}` : 'Pickup request', fromLocation: fromLoc || '', destination: 'Home', requestedDate: date, requestedTime: time },
          status: 'pending',
        },
      ],
      source: 'local-engine',
    };
  }

  // 7. Record expense (e.g., "Record an expense of 3000 rupees for electricity")
  if (/(record|log|add|spent|paid)\b/.test(l) && /\d/.test(l) && (activeSection === 'finances' || /(rupee|rs\.?|₹|inr|expense|bill|paid|spent)/.test(l))) {
    if (!canWriteFinance) {
      return { reply: 'Only authorized adults or administrators can record household expenses.', dataCards: [], proposedActions: [], source: 'local-engine' };
    }
    const amt = l.replace(/,/g, '').match(/(\d+(?:\.\d{1,2})?)/);
    if (amt) {
      const amount = parseFloat(amt[1]);
      const category: ExpenseCategory = /electric|power|wifi|internet|water|gas|bill/.test(l)
        ? 'Utilities'
        : /grocer|veg|milk|market/.test(l)
        ? 'Groceries'
        : /rent|housing|emi/.test(l)
        ? 'Housing'
        : /trip|train|flight|hotel|travel/.test(l)
        ? 'Travel'
        : /doctor|dentist|med|pharmacy|health/.test(l)
        ? 'Healthcare'
        : /school|college|tuition|fee/.test(l)
        ? 'Education'
        : /dinner|lunch|food|cafe/.test(l)
        ? 'Dining'
        : 'Household';
      const titleFromFor = text.match(/for\s+([a-zA-Z0-9\s]+?)(?:\.|$)/i)?.[1]?.trim();
      const title = titleFromFor
        ? titleFromFor.charAt(0).toUpperCase() + titleFromFor.slice(1)
        : category;

      return {
        reply: `Please confirm recording an expense of ${formatCurrency(amount, sym)} for "${title}" (${category}).`,
        dataCards: [],
        proposedActions: [
          {
            id: generateId('act'),
            type: 'add_expense',
            label: `Record ${formatCurrency(amount, sym)}`,
            summary: `${title} · ${category} · ${formatDateShort(today, today)}`,
            payload: { title, amount, category, date: today, type: 'expense' },
            status: 'pending',
          },
        ],
        source: 'local-engine',
      };
    }
  }

  // 8. Assign / create task (e.g., "Assign grocery shopping to Akhil for tomorrow")
  if (/(create|add|assign)\b.*(task|to.?do|reminder|assignment|shopping)/.test(l) || (activeSection === 'tasks' && /(assign|add|create|remind)\b/.test(l))) {
    const targetMember = mentioned || viewer;
    const isAssignOther = targetMember.id !== viewer.id;
    if (viewer.role === 'child' && isAssignOther) {
      return { reply: 'Only adults or administrators can assign tasks to other family members.', dataCards: [], proposedActions: [], source: 'local-engine' };
    }
    const dueDate = resolveDateFromText(text, today);
    const cleaned = text
      .replace(/^(please\s+)?(create|add|assign)\s+(a\s+)?(task|to.?do|reminder)\s*(for\s+\w+\s+)?(to\s+)?/i, '')
      .replace(/\s+(to\s+\w+|for\s+(today|tomorrow|next\s+\w+|this\s+\w+|monday|tuesday|wednesday|thursday|friday|saturday|sunday)|by\s+.*|on\s+.*)$/gi, '')
      .trim();
    const cleanTitle = cleaned.length >= 2 ? cleaned.charAt(0).toUpperCase() + cleaned.slice(1) : 'New task';

    return {
      reply: `I prepared "${cleanTitle}" for ${targetMember.name}, due ${formatDateShort(dueDate, today)}. Confirm to save.`,
      dataCards: [],
      proposedActions: [
        {
          id: generateId('act'),
          type: 'add_task',
          label: `Save "${cleanTitle}"`,
          summary: `${targetMember.name} · Due ${formatDateShort(dueDate, today)}`,
          payload: {
            title: cleanTitle,
            dueDate,
            assignedMemberIds: [targetMember.id],
            scope: isAssignOther ? 'assigned' : 'personal',
            priority: 'medium',
          },
          status: 'pending',
        },
      ],
      source: 'local-engine',
    };
  }

  // 9. Schedule calendar event (e.g., "Create an event for cleaning my bike next Sunday at 5 PM.")
  if (
    /(schedule|remind|book|add|plan|create)\b.*(dinner|lunch|appointment|dentist|doctor|meeting|event|trip|visit|call|party)/.test(l) ||
    (activeSection === 'calendar' && /(add|schedule|book|create|plan)\b/.test(l))
  ) {
    const date = resolveDateFromText(text, today);
    const startTime = range?.start || parseSingleTime(text) || '17:00';
    const endH = Math.min(23, Number(startTime.split(':')[0]) + 1);
    const endTime = range?.end || `${String(endH).padStart(2, '0')}:${startTime.split(':')[1]}`;
    const target = mentioned;
    const isMedical = /dentist|doctor|clinic|checkup|medical|appointment/.test(l);
    const cleaned = cleanEventTitleAndDescription(text, target);
    const title = cleaned.title;

    const conflicts = detectConflictsForDate(ws.events, ws.timetables, date).filter(
      (c) => c.time >= startTime && c.time < endTime
    );

    return {
      reply: conflicts.length
        ? `I can add "${title}" on ${formatDateShort(date, today)} at ${formatTime12h(startTime)}, though there is a possible overlap. Please confirm.`
        : `I can add "${title}" to your Calendar for ${formatDateShort(date, today)} from ${formatTime12h(startTime)} to ${formatTime12h(endTime)}. Please confirm.`,
      dataCards: [],
      proposedActions: [
        {
          id: generateId('act'),
          type: 'add_event',
          label: `Add "${title}"`,
          summary: `${formatDateShort(date, today)} · ${formatTime12h(startTime)} – ${formatTime12h(endTime)}`,
          payload: {
            title,
            description: cleaned.description,
            date,
            startTime,
            endTime,
            category: isMedical ? 'medical' : l.includes('trip') ? 'trip' : 'family',
            visibility: 'family',
            participantMemberIds: target ? [target.id] : ws.members.map((m) => m.id),
          },
          status: 'pending',
        },
      ],
      source: 'local-engine',
    };
  }

  // 10. Memories search (e.g., "Find all pictures from our last vacation")
  if (/(photo|picture|memor|vacation|trip|last year|album)/.test(l) || activeSection === 'memories') {
    const visible = ws.memories.filter((m) =>
      canViewMemory(m, m.albumId ? albumMap.get(m.albumId) : undefined, viewer)
    );
    const matches = /(vacation|trip)/.test(l)
      ? visible.filter((m) => m.type === 'trip' || m.location || m.albumId)
      : visible;
    const list = matches.length ? matches : visible;
    return {
      reply: list.length
        ? `I found ${list.length} accessible memor${list.length > 1 ? 'ies' : 'y'}:`
        : 'No accessible family memories are saved yet.',
      dataCards: list.length
        ? [{ title: 'Memories', items: list.slice(0, 6).map((m) => ({ label: m.title, value: m.date, hint: m.location })) }]
        : [],
      proposedActions: [],
      source: 'local-engine',
    };
  }

  // 11. Pending tasks query
  if (/(pending|my task|to.?do|assigned)/.test(l)) {
    const list = ws.tasks.filter((t) => !t.completed && (t.scope !== 'personal' || t.ownerMemberId === viewer.id));
    return {
      reply: list.length ? `There are ${list.length} pending task${list.length > 1 ? 's' : ''}:` : 'All tasks are completed.',
      dataCards: list.length
        ? [{ title: 'Pending Tasks', items: list.slice(0, 6).map((t) => ({ label: t.title, value: t.dueDate ? formatDateShort(t.dueDate, today) : 'No date', hint: t.priority })) }]
        : [],
      proposedActions: [],
      source: 'local-engine',
    };
  }

  // 12. Expenses / budget summary
  if (/(spend|expense|budget|subscription|bill|money)/.test(l) || activeSection === 'finances') {
    if (!allowFinance) {
      return { reply: 'Financial information is restricted to authorized adult and admin members.', dataCards: [], proposedActions: [], source: 'local-engine' };
    }
    const exp = computeMonthlyExpenses(ws, month);
    const subs = computeSubscriptionTotals(ws.subscriptions);
    return {
      reply: `Recorded expenses for ${month} total ${formatCurrency(exp.totalExpense, sym)}${exp.budgetLimit ? ` (${exp.budgetPercent}% of your ${formatCurrency(exp.budgetLimit, sym)} budget)` : ''}.`,
      dataCards: [
        {
          title: `Monthly Finances (${month})`,
          items: [
            { label: 'Expenses', value: formatCurrency(exp.totalExpense, sym) },
            { label: 'Income', value: formatCurrency(exp.totalIncome, sym) },
            { label: 'Unpaid bills', value: String(exp.unpaidBills.length) },
            { label: 'Subscriptions', value: `${formatCurrency(subs.monthlyTotal, sym)}/mo` },
          ],
        },
      ],
      proposedActions: [],
      source: 'local-engine',
    };
  }

  // 13. Birthdays & anniversaries
  if (/(birthday|anniversary)/.test(l)) {
    const list = getUpcomingBirthdays(ws.members, today, 90);
    return {
      reply: list.length ? 'Upcoming family birthdays and anniversaries:' : 'No birthdays or anniversaries in the next 90 days.',
      dataCards: list.length
        ? [{ title: 'Upcoming Dates', items: list.map((b) => ({ label: `${b.member.name}’s ${b.kind}`, value: b.daysUntil === 0 ? 'Today' : `In ${b.daysUntil}d`, hint: b.nextDate })) }]
        : [],
      proposedActions: [],
      source: 'local-engine',
    };
  }

  // 14. Schedule & conflicts
  if (/(what.*doing|schedule|plan|tomorrow|today|week|conflict)/.test(l)) {
    const targetDate = l.includes('tomorrow') ? addDays(today, 1) : today;
    if (l.includes('conflict')) {
      const found: { label: string; value: string }[] = [];
      for (let i = 0; i < 7; i++) {
        const d = addDays(today, i);
        detectConflictsForDate(ws.events, ws.timetables, d).forEach((c) => {
          found.push({ label: `${formatDateShort(d, today)} · ${formatTime12h(c.time)}`, value: `${c.aTitle} & ${c.bTitle}` });
        });
      }
      return {
        reply: found.length ? `Found ${found.length} scheduling overlap${found.length > 1 ? 's' : ''} this week:` : 'No calendar or timetable conflicts found for the next 7 days.',
        dataCards: found.length ? [{ title: 'Conflicts Detected', items: found }] : [],
        proposedActions: [],
        source: 'local-engine',
      };
    }

    const items: { label: string; value: string; hint?: string }[] = [];
    const dow = new Date(Number(targetDate.split('-')[0]), Number(targetDate.split('-')[1]) - 1, Number(targetDate.split('-')[2])).getDay();
    ws.events
      .filter((e) => eventOccursOnDate(e, targetDate))
      .forEach((e) => {
        const proj = getEventDisplayForViewer(e, viewer, ws.family);
        if (!proj.visible) return;
        items.push({ label: proj.title, value: e.allDay ? 'All day' : formatTime12h(e.startTime), hint: proj.redacted ? 'Private' : proj.location });
      });
    ws.timetables
      .filter((t) => t.dayOfWeek === dow && (t.visibleToFamily || t.memberId === viewer.id))
      .forEach((t) => {
        const name = ws.members.find((m) => m.id === t.memberId)?.name || 'Member';
        items.push({ label: `${name}: ${t.title}`, value: `${formatTime12h(t.startTime)} – ${formatTime12h(t.endTime)}` });
      });

    return {
      reply: items.length ? `Schedule for ${formatDateShort(targetDate, today)}:` : `Nothing scheduled for ${formatDateShort(targetDate, today)}.`,
      dataCards: items.length ? [{ title: formatDateShort(targetDate, today), items }] : [],
      proposedActions: [],
      source: 'local-engine',
    };
  }

  // 15. Announcements summary
  if (/(announcement|notice|board)/.test(l) || activeSection === 'announcements') {
    return {
      reply: ws.announcements.length ? 'Recent family announcements:' : 'No announcements posted yet.',
      dataCards: ws.announcements.length
        ? [{ title: 'Board', items: ws.announcements.slice(0, 5).map((a) => ({ label: a.title, value: a.message })) }]
        : [],
      proposedActions: [],
      source: 'local-engine',
    };
  }

  // 16. Polls list
  if (/poll/.test(l) || activeSection === 'polls') {
    return {
      reply: ws.polls.length ? 'Current family polls:' : 'No polls created yet.',
      dataCards: ws.polls.length
        ? [{ title: 'Family Polls', items: ws.polls.slice(0, 5).map((p) => ({ label: p.question, value: p.closed ? 'Closed' : `Closes ${p.deadline}` })) }]
        : [],
      proposedActions: [],
      source: 'local-engine',
    };
  }

  const examples = SECTION_EXAMPLES[activeSection] || SECTION_EXAMPLES.ai;
  return {
    reply: `I'm aware you're in ${SECTION_LABELS[activeSection]}. Try asking:\n${examples.map((e) => `• "${e}"`).join('\n')}`,
    dataCards: [],
    proposedActions: [],
    source: 'local-engine',
  };
}

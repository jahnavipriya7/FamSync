import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_WIDGETS,
  canAccessFinance,
  canViewVaultDoc,
  computeMonthlyExpenses,
  computeSubscriptionTotals,
  detectConflictsForDate,
  eventOccursOnDate,
  getEventDisplayForViewer,
  getOnThisDayMemories,
  getUpcomingBirthdays,
  isFriendsWorkspace,
} from '../utils/helpers.ts';
import {
  buildDefaultMilestones,
  getChallengeLeaderboard,
  proposeRewardChange,
  respondToRewardChange,
  rolloverChallengePeriod,
} from '../utils/challenges.ts';
import {
  calculateExpenseSplits,
  computeMemberBalances,
  computeSimplifiedSettlements,
} from '../utils/financeSplits.ts';
import { DEFAULT_MEMBER_SUNSET_PREF, isAnalogSunsetActive } from '../utils/analogSunset.ts';
import {
  computeAnnualAwards,
  findCommonFreeSlots,
  getVisibleWishlistItems,
  searchDecisions,
} from '../utils/intelligence.ts';
import { executeProposedAIAction, runLocalAssistant } from '../services/aiAssistant.ts';
import type { CalendarEvent, ChallengeOrGoal, Family, FamilyMemory, FamilyMember, FamilyWorkspace, VaultDocument } from '../types/index.ts';

const baseFamily: Family = {
  id: 'fam-1',
  name: 'Test Family',
  inviteCode: 'TEST-1234',
  currency: 'INR',
  currencySymbol: '₹',
  primaryAdminUserId: 'u-1',
  primaryAdminMemberId: 'm-1',
  createdAt: '2026-01-01T00:00:00Z',
  permissions: {
    childrenCanViewFinance: false,
    childrenCanViewVault: false,
    childrenCanCreateSharedEvents: true,
    parentsCanViewChildPersonalEvents: false,
    parentsCanViewChildTimetable: true,
    parentsCanManageChildLocation: true,
    adultsCanManageBudget: true,
  },
};

const admin: FamilyMember = {
  id: 'm-1',
  familyId: 'fam-1',
  name: 'Admin',
  relation: 'Mother',
  role: 'admin',
  isPrimaryAdmin: true,
  color: '#4A7C64',
  initials: 'AD',
  birthday: '1985-05-10',
  joinedAt: '2026-01-01T00:00:00Z',
};

const adult: FamilyMember = {
  id: 'm-2',
  familyId: 'fam-1',
  name: 'Partner',
  relation: 'Father',
  role: 'adult',
  color: '#4A6FA5',
  initials: 'PT',
  joinedAt: '2026-01-01T00:00:00Z',
};

const child: FamilyMember = {
  id: 'm-3',
  familyId: 'fam-1',
  name: 'Teen',
  relation: 'Daughter',
  role: 'child',
  color: '#B88234',
  initials: 'TN',
  joinedAt: '2026-01-01T00:00:00Z',
};

test('event privacy strips private and busy-only details for non-owners', () => {
  const privateEv: CalendarEvent = {
    id: 'e-1',
    familyId: 'fam-1',
    title: 'Secret Gift Shopping',
    description: 'Buy watch',
    location: 'Downtown Mall',
    date: '2026-05-05',
    startTime: '14:00',
    endTime: '15:00',
    category: 'personal',
    visibility: 'private',
    visibleToMemberIds: [],
    participantMemberIds: ['m-1'],
    rsvp: {},
    recurrence: 'none',
    reminderMinutes: 30,
    createdByMemberId: 'm-1',
    createdAt: '2026-05-01T00:00:00Z',
  };

  assert.equal(getEventDisplayForViewer(privateEv, admin, baseFamily).visible, true);
  assert.equal(getEventDisplayForViewer(privateEv, adult, baseFamily).visible, false);
  assert.equal(getEventDisplayForViewer(privateEv, adult, baseFamily).title, '');

  const busyEv: CalendarEvent = { ...privateEv, visibility: 'busy_only' };
  const projected = getEventDisplayForViewer(busyEv, adult, baseFamily);
  assert.equal(projected.visible, true);
  assert.equal(projected.redacted, true);
  assert.equal(projected.title, 'Busy');
  assert.equal(projected.location, undefined);
});

test('recurring weekly event and conflict detection work across events and timetables', () => {
  const ev: CalendarEvent = {
    id: 'e-2',
    familyId: 'fam-1',
    title: 'Doctor Visit',
    date: '2026-12-28', // Monday
    startTime: '10:00',
    endTime: '11:30',
    category: 'medical',
    visibility: 'family',
    visibleToMemberIds: [],
    participantMemberIds: ['m-3'],
    rsvp: {},
    recurrence: 'weekly',
    reminderMinutes: 30,
    createdByMemberId: 'm-1',
    createdAt: '2026-12-01T00:00:00Z',
  };

  assert.equal(eventOccursOnDate(ev, '2027-01-04'), true);
  assert.equal(eventOccursOnDate(ev, '2027-01-05'), false);

  const conflicts = detectConflictsForDate(
    [ev],
    [
      {
        id: 'tt-1',
        familyId: 'fam-1',
        memberId: 'm-3',
        dayOfWeek: 1,
        startTime: '09:00',
        endTime: '12:00',
        title: 'College',
        type: 'college',
        visibleToFamily: true,
      },
    ],
    '2027-01-04'
  );
  assert.equal(conflicts.length, 1);
  assert.match(conflicts[0].aTitle, /College/);
  assert.equal(conflicts[0].bTitle, 'Doctor Visit');
});

test('upcoming birthdays calculate days accurately', () => {
  const list = getUpcomingBirthdays([admin, child], '2026-05-05', 14);
  assert.equal(list.length, 1);
  assert.equal(list[0].member.name, 'Admin');
  assert.equal(list[0].daysUntil, 5);
});

test('on-this-day memories respect private visibility', () => {
  const memories: FamilyMemory[] = [
    {
      id: 'mem-1',
      familyId: 'fam-1',
      type: 'trip',
      title: 'Goa Sunset',
      caption: 'Beach day',
      date: '2024-05-10',
      authorMemberId: 'm-1',
      visibility: 'family',
      allowedMemberIds: [],
      createdAt: '2024-05-10T00:00:00Z',
    },
    {
      id: 'mem-2',
      familyId: 'fam-1',
      type: 'photo',
      title: 'Private Note',
      caption: 'Hidden',
      date: '2025-05-10',
      authorMemberId: 'm-1',
      visibility: 'private',
      allowedMemberIds: [],
      createdAt: '2025-05-10T00:00:00Z',
    },
  ];
  const forAdult = getOnThisDayMemories(memories, [], adult, '2026-05-10');
  assert.equal(forAdult.length, 1);
  assert.equal(forAdult[0].yearsAgo, 2);

  const forAdmin = getOnThisDayMemories(memories, [], admin, '2026-05-10');
  assert.equal(forAdmin.length, 2);
});

test('RBAC blocks child from finance and vault by default', () => {
  assert.equal(canAccessFinance(baseFamily, 'admin'), true);
  assert.equal(canAccessFinance(baseFamily, 'adult'), true);
  assert.equal(canAccessFinance(baseFamily, 'child'), false);

  const doc: VaultDocument = {
    id: 'd-1',
    familyId: 'fam-1',
    title: 'Passport',
    category: 'Passport',
    fileName: 'p.pdf',
    fileType: 'application/pdf',
    fileSize: 1000,
    storageBackend: 'indexeddb',
    tags: [],
    sensitive: true,
    accessRoles: ['admin', 'adult'],
    allowedMemberIds: [],
    accessLog: [],
    uploadedByMemberId: 'm-1',
    uploadedAt: '2026-01-01T00:00:00Z',
  };
  assert.equal(canViewVaultDoc(doc, child, baseFamily), false);
  assert.equal(canViewVaultDoc(doc, adult, baseFamily), true);
});

test('subscription totals normalize monthly, quarterly, and yearly frequencies', () => {
  const totals = computeSubscriptionTotals([
    { id: '1', familyId: 'f', name: 'Fiber', amount: 1000, frequency: 'monthly', nextRenewalDate: '2026-06-01', category: 'Internet', responsibleMemberId: 'm-1', active: true, createdAt: '' },
    { id: '2', familyId: 'f', name: 'Water', amount: 300, frequency: 'quarterly', nextRenewalDate: '2026-06-01', category: 'Utility', responsibleMemberId: 'm-1', active: true, createdAt: '' },
    { id: '3', familyId: 'f', name: 'Insurance', amount: 12000, frequency: 'yearly', nextRenewalDate: '2026-06-01', category: 'Insurance', responsibleMemberId: 'm-1', active: true, createdAt: '' },
    { id: '4', familyId: 'f', name: 'Paused', amount: 500, frequency: 'monthly', nextRenewalDate: '2026-06-01', category: 'Other', responsibleMemberId: 'm-1', active: false, createdAt: '' },
  ]);
  assert.equal(totals.monthlyTotal, 2100);
  assert.equal(totals.annualTotal, 25200);
});

test('context-aware AI parses multi-day timetable, expense, poll, and enforces child RBAC', () => {
  const ws: FamilyWorkspace = {
    family: baseFamily,
    members: [admin, adult, child],
    events: [],
    tasks: [],
    timetables: [],
    academics: [],
    albums: [],
    memories: [],
    availability: {
      'm-1': { memberId: 'm-1', status: 'At home', updatedAt: '2026-05-05T10:00:00Z' },
    },
    locations: {},
    requests: [],
    emergencyContacts: [],
    emergencyIncidents: [],
    expenses: [],
    budgets: [],
    savingsGoals: [],
    subscriptions: [],
    documents: [
      {
        id: 'd-lic',
        familyId: 'fam-1',
        title: 'Driving Licence',
        category: 'Driving Licence',
        fileName: 'dl.pdf',
        fileType: 'application/pdf',
        fileSize: 500,
        storageBackend: 'sample',
        tags: [],
        sensitive: true,
        accessRoles: ['admin', 'adult'],
        allowedMemberIds: [],
        accessLog: [],
        uploadedByMemberId: 'm-1',
        uploadedAt: '2026-01-01T00:00:00Z',
      },
    ],
    announcements: [],
    polls: [],
    readNotificationIds: [],
    notificationPreferences: {
      calendar: true,
      tasks: true,
      birthdays: true,
      sos: true,
      requests: true,
      polls: true,
      expenses: true,
      documents: true,
      announcements: true,
      challenges: true,
      trips: true,
      analogSunset: true,
    },
    widgetOrder: DEFAULT_WIDGETS,
    aiHistory: [],
  };

  // Multi-day timetable command
  const ttRes = runLocalAssistant('Add mathematics class on Monday and Wednesday from 10 to 11 AM', ws, admin, 'timetable');
  assert.equal(ttRes.proposedActions.length, 1);
  assert.equal(ttRes.proposedActions[0].type, 'add_timetable_slot');
  assert.deepEqual(ttRes.proposedActions[0].payload.daysOfWeek, [1, 3]);
  assert.equal(ttRes.proposedActions[0].payload.startTime, '10:00');
  assert.equal(ttRes.proposedActions[0].payload.endTime, '11:00');
  const ttExec = executeProposedAIAction(ws, ttRes.proposedActions[0], admin);
  assert.equal(ttExec.ok, true);
  assert.equal(ttExec.next.timetables.length, 2);

  // Finance command succeeds for admin, blocked for child
  const finAdmin = runLocalAssistant('Record an expense of 3000 rupees for electricity', ws, admin, 'finances');
  assert.equal(finAdmin.proposedActions[0].type, 'add_expense');
  assert.equal(finAdmin.proposedActions[0].payload.amount, 3000);
  const finExec = executeProposedAIAction(ws, finAdmin.proposedActions[0], admin);
  assert.equal(finExec.ok, true);
  assert.equal(finExec.next.expenses.length, 1);

  const finChild = runLocalAssistant('Record an expense of 3000 rupees for electricity', ws, child, 'finances');
  assert.equal(finChild.proposedActions.length, 0);
  const finChildExec = executeProposedAIAction(ws, finAdmin.proposedActions[0], child);
  assert.equal(finChildExec.ok, false);

  // Vault search finds driving licence for admin, hides from child
  const vaultAdmin = runLocalAssistant('Find my driving licence', ws, admin, 'vault');
  assert.equal(vaultAdmin.dataCards[0].items[0].label, 'Driving Licence');
  const vaultChild = runLocalAssistant('Find my driving licence', ws, child, 'vault');
  assert.equal(vaultChild.dataCards.length, 0);

  // Connect availability query
  const avRes = runLocalAssistant('Show the current availability of everyone', ws, adult, 'connect');
  assert.equal(avRes.dataCards[0].items.length, 3);

  // Poll creation
  const pollRes = runLocalAssistant('Create a poll asking everyone where they want to go this weekend', ws, admin, 'polls');
  assert.equal(pollRes.proposedActions[0].type, 'add_poll');
  const pollExec = executeProposedAIAction(ws, pollRes.proposedActions[0], admin);
  assert.equal(pollExec.ok, true);
  assert.equal(pollExec.next.polls.length, 1);

  // Announcement creation
  const annRes = runLocalAssistant('Post an announcement about the family meeting tomorrow', ws, admin, 'announcements');
  assert.equal(annRes.proposedActions[0].type, 'add_announcement');
  const annExec = executeProposedAIAction(ws, annRes.proposedActions[0], admin);
  assert.equal(annExec.ok, true);
  assert.equal(annExec.next.announcements.length, 1);
});

test('voice command parses "Add an event for cleaning the bike next Sunday at 6 PM" cleanly', () => {
  const ws: FamilyWorkspace = {
    family: baseFamily,
    members: [admin, adult, child],
    events: [],
    tasks: [],
    timetables: [],
    academics: [],
    albums: [],
    memories: [],
    availability: {},
    locations: {},
    requests: [],
    emergencyContacts: [],
    emergencyIncidents: [],
    expenses: [],
    budgets: [],
    savingsGoals: [],
    subscriptions: [],
    documents: [],
    announcements: [],
    polls: [],
    readNotificationIds: [],
    notificationPreferences: {
      calendar: true,
      tasks: true,
      birthdays: true,
      sos: true,
      requests: true,
      polls: true,
      expenses: true,
      documents: true,
      announcements: true,
      challenges: true,
      trips: true,
      analogSunset: true,
    },
    widgetOrder: DEFAULT_WIDGETS,
    aiHistory: [],
  };

  const res = runLocalAssistant(
    'Create an event for cleaning my bike next Sunday at 5 PM.',
    ws,
    admin,
    'calendar'
  );
  assert.equal(res.proposedActions.length, 1);
  assert.equal(res.proposedActions[0].type, 'add_event');
  assert.equal(res.proposedActions[0].payload.title, 'Clean bike');
  assert.equal(res.proposedActions[0].payload.description, 'Clean the bike.');
  assert.equal(res.proposedActions[0].payload.startTime, '17:00');
  assert.equal(res.proposedActions[0].payload.endTime, '18:00');

  const exec = executeProposedAIAction(ws, res.proposedActions[0], admin);
  assert.equal(exec.ok, true);
  assert.equal(exec.next.events.length, 1);
  assert.equal(exec.next.events[0].title, 'Clean bike');

  // Duplicate retry guard prevents double-creating the same event
  const execRetry = executeProposedAIAction(exec.next, res.proposedActions[0], admin);
  assert.equal(execRetry.ok, true);
  assert.equal(execRetry.next.events.length, 1);
});

test('smart expense splits, simplified settlements, and Monthly Spend exclude settlements', () => {
  const eq = calculateExpenseSplits(1000, 'equal', ['m-1', 'm-2', 'm-3']);
  assert.equal(eq.valid, true);
  assert.equal(Math.round((eq.splits['m-1'] + eq.splits['m-2'] + eq.splits['m-3']) * 100) / 100, 1000);

  const pctBad = calculateExpenseSplits(1000, 'percentage', ['m-1', 'm-2'], undefined, { 'm-1': 50, 'm-2': 30 });
  assert.equal(pctBad.valid, false);

  const ws: FamilyWorkspace = {
    family: baseFamily,
    members: [admin, adult, child],
    events: [],
    tasks: [],
    timetables: [],
    academics: [],
    albums: [],
    memories: [],
    availability: {},
    locations: {},
    requests: [],
    emergencyContacts: [],
    emergencyIncidents: [],
    expenses: [
      {
        id: 'ex-1',
        familyId: 'fam-1',
        title: 'Group Dinner',
        amount: 900,
        type: 'expense',
        category: 'Dining',
        date: '2026-12-10',
        ownerMemberId: 'm-1',
        isRecurring: false,
        paid: true,
        splitMode: 'equal',
        splits: { 'm-1': 300, 'm-2': 300, 'm-3': 300 },
        createdAt: '',
      },
      {
        id: 'settle-1',
        familyId: 'fam-1',
        title: 'Settlement',
        amount: 300,
        type: 'expense',
        category: 'Other',
        date: '2026-12-11',
        ownerMemberId: 'm-2',
        isRecurring: false,
        paid: true,
        isSettlement: true,
        settledFromMemberId: 'm-2',
        settledToMemberId: 'm-1',
        createdAt: '',
      },
    ],
    budgets: [],
    savingsGoals: [],
    subscriptions: [],
    documents: [],
    announcements: [],
    polls: [],
    readNotificationIds: [],
    notificationPreferences: {
      calendar: true,
      tasks: true,
      birthdays: true,
      sos: true,
      requests: true,
      polls: true,
      expenses: true,
      documents: true,
      announcements: true,
      challenges: true,
      trips: true,
      analogSunset: true,
    },
    widgetOrder: DEFAULT_WIDGETS,
    aiHistory: [],
  };

  // Monthly Spend counts the real ₹900 dinner and ignores the ₹300 settlement bookkeeping entry
  const monthly = computeMonthlyExpenses(ws, '2026-12');
  assert.equal(monthly.totalExpense, 900);

  const bals = computeMemberBalances(ws.expenses);
  assert.equal(bals['m-1'], 300);
  assert.equal(bals['m-2'], 0);
  assert.equal(bals['m-3'], -300);

  const settles = computeSimplifiedSettlements(ws.expenses);
  assert.equal(settles.length, 1);
  assert.equal(settles[0].fromMemberId, 'm-3');
  assert.equal(settles[0].toMemberId, 'm-1');
  assert.equal(settles[0].amount, 300);
});

test('challenge reward change requires participant approval and recurrence preserves period history', () => {
  const ch: ChallengeOrGoal = {
    id: 'ch-1',
    familyId: 'fam-1',
    mode: 'challenge',
    title: 'Weekly Step Sprint',
    category: 'steps',
    format: 'individual',
    duration: 'weekly',
    recurrence: 'weekly',
    startDate: '2026-12-20',
    endDate: '2026-12-26',
    participantMemberIds: ['m-1', 'm-2'],
    targetValue: 50000,
    unit: 'steps',
    metricMode: 'sum',
    winningCriteria: 'Highest steps wins',
    reward: 'Pick movie',
    verificationMethod: 'manual',
    currentPeriodId: 'per-1',
    periods: [{ id: 'per-1', label: 'Week 1', startDate: '2026-12-20', endDate: '2026-12-26', status: 'active', winnerMemberIds: [], totalsByMember: {} }],
    entries: [
      { id: 'ce-1', periodId: 'per-1', memberId: 'm-1', value: 42000, verified: true, verifiedByMemberIds: [], createdAt: '' },
      { id: 'ce-2', periodId: 'per-1', memberId: 'm-2', value: 51000, verified: true, verifiedByMemberIds: [], createdAt: '' },
    ],
    milestones: buildDefaultMilestones(50000),
    rewardChanges: [],
    disputes: [],
    status: 'active',
    createdByMemberId: 'm-1',
    createdAt: '',
  };

  // Propose reward change: original reward stays until m-2 accepts
  const proposed = proposeRewardChange(ch, { proposedByMemberId: 'm-1', newReward: 'Pick restaurant', reason: 'Vote' });
  assert.equal(proposed.reward, 'Pick movie');
  assert.equal(proposed.rewardChanges[0].status, 'pending');

  const approved = respondToRewardChange(proposed, proposed.rewardChanges[0].id, 'm-2', 'accepted');
  assert.equal(approved.reward, 'Pick restaurant');
  assert.equal(approved.rewardChanges[0].status, 'approved');

  // Recurrence rollover keeps Week 1 winner & starts Week 2 cleanly
  const rolled = rolloverChallengePeriod(approved, '2026-12-27');
  assert.equal(rolled.periods.length, 2);
  assert.equal(rolled.periods[0].status, 'completed');
  assert.deepEqual(rolled.periods[0].winnerMemberIds, ['m-2']);
  assert.equal(rolled.periods[1].status, 'active');
  assert.equal(getChallengeLeaderboard(rolled)[0].value, 0);
});

test('Analog Sunset overnight schedule and Friends workspace isolation work properly', () => {
  const pref = { ...DEFAULT_MEMBER_SUNSET_PREF, enabled: true, mode: 'daily' as const, startTime: '20:30', endTime: '06:30' };
  assert.equal(isAnalogSunsetActive(pref, new Date(2026, 11, 31, 21, 0)), true);
  assert.equal(isAnalogSunsetActive(pref, new Date(2026, 11, 31, 2, 0)), true);
  assert.equal(isAnalogSunsetActive(pref, new Date(2026, 11, 31, 14, 0)), false);
  assert.equal(isAnalogSunsetActive({ ...pref, manualOverride: 'on' }, new Date(2026, 11, 31, 14, 0)), true);
  assert.equal(isAnalogSunsetActive({ ...pref, manualOverride: 'off' }, new Date(2026, 11, 31, 22, 0)), false);

  assert.equal(isFriendsWorkspace(baseFamily), false);
  assert.equal(isFriendsWorkspace({ ...baseFamily, workspaceType: 'friends' }), true);
});

test('FamBee Smart Briefing and Challenge/Goal creation work cleanly', () => {
  const ws: FamilyWorkspace = {
    family: { ...baseFamily, workspaceType: 'friends', name: 'College Friends' },
    members: [admin, adult],
    events: [],
    tasks: [],
    timetables: [],
    academics: [],
    albums: [],
    memories: [],
    availability: {},
    locations: {},
    requests: [],
    emergencyContacts: [],
    emergencyIncidents: [],
    expenses: [],
    budgets: [],
    savingsGoals: [],
    subscriptions: [],
    documents: [{ id: 'd-secret', familyId: 'fam-1', title: 'Secret Passport', category: 'Passport', fileName: 'p.pdf', fileType: 'application/pdf', fileSize: 100, storageBackend: 'sample', tags: [], sensitive: true, accessRoles: ['admin'], allowedMemberIds: [], accessLog: [], uploadedByMemberId: 'm-1', uploadedAt: '' }],
    announcements: [],
    polls: [],
    challenges: [],
    trips: [],
    readNotificationIds: [],
    notificationPreferences: {
      calendar: true,
      tasks: true,
      birthdays: true,
      sos: true,
      requests: true,
      polls: true,
      expenses: true,
      documents: true,
      announcements: true,
      challenges: true,
      trips: true,
      analogSunset: true,
    },
    widgetOrder: DEFAULT_WIDGETS,
    aiHistory: [],
  };

  const brief = runLocalAssistant('What is happening with my college friends this week?', ws, admin, 'ai');
  assert.match(brief.reply, /College Friends/);
  assert.equal(brief.dataCards[0].title, 'College Friends Briefing');

  const chRes = runLocalAssistant('Create a weekly 50,000 step challenge', ws, admin, 'challenges');
  assert.equal(chRes.proposedActions[0].type, 'add_challenge');
  assert.equal(chRes.proposedActions[0].payload.targetValue, 50000);
  const chExec = executeProposedAIAction(ws, chRes.proposedActions[0], admin);
  assert.equal(chExec.ok, true);
  assert.equal(chExec.next.challenges?.length, 1);
});

test('Wishlist hides secret gift reservations from recipient; Digital Twin finds free time and awards', () => {
  const wishItems = [
    {
      id: 'w-1',
      familyId: 'fam-1',
      ownerMemberId: 'm-1',
      name: 'Kindle Paperwhite',
      priority: 'high' as const,
      category: 'gadget' as const,
      visibility: 'shared' as const,
      reservedByMemberId: 'm-2',
      purchased: true,
      createdAt: '',
    },
  ];
  // Recipient (admin / m-1) MUST NOT see reservation or purchased status
  const forOwner = getVisibleWishlistItems(wishItems, admin);
  assert.equal(forOwner[0].reservedByMemberId, undefined);
  assert.equal(forOwner[0].purchased, undefined);
  // Giver / partner (adult / m-2) DOES see reservation
  const forPartner = getVisibleWishlistItems(wishItems, adult);
  assert.equal(forPartner[0].reservedByMemberId, 'm-2');
  assert.equal(forPartner[0].purchased, true);

  const ws: FamilyWorkspace = {
    family: baseFamily,
    members: [admin, adult],
    events: [
      {
        id: 'e-busy',
        familyId: 'fam-1',
        title: 'Morning Standup',
        date: '2026-12-31',
        startTime: '09:00',
        endTime: '11:00',
        category: 'work',
        visibility: 'family',
        visibleToMemberIds: [],
        participantMemberIds: ['m-1'],
        rsvp: {},
        recurrence: 'none',
        reminderMinutes: 15,
        createdByMemberId: 'm-1',
        createdAt: '',
      },
    ],
    tasks: [
      { id: 't-done', familyId: 'fam-1', title: 'Done chore', scope: 'shared', ownerMemberId: 'm-1', assignedMemberIds: [], completed: true, completedByMemberId: 'm-2', priority: 'low', comments: [], createdAt: '' },
    ],
    timetables: [],
    academics: [],
    albums: [],
    memories: [],
    availability: {},
    locations: {},
    requests: [],
    emergencyContacts: [],
    emergencyIncidents: [],
    expenses: [],
    budgets: [],
    savingsGoals: [],
    subscriptions: [],
    documents: [],
    announcements: [],
    polls: [
      {
        id: 'p-1',
        familyId: 'fam-1',
        question: 'Which restaurant for birthday?',
        category: 'restaurant',
        options: [
          { id: 'o-1', label: 'Green Leaf', voterMemberIds: ['m-1', 'm-2'] },
          { id: 'o-2', label: 'Spice Hub', voterMemberIds: [] },
        ],
        deadline: '2027-01-02',
        eligibleRoles: ['admin', 'adult'],
        createdByMemberId: 'm-1',
        closed: true,
        createdAt: '',
      },
    ],
    challenges: [],
    trips: [],
    readNotificationIds: [],
    notificationPreferences: {
      calendar: true,
      tasks: true,
      birthdays: true,
      sos: true,
      requests: true,
      polls: true,
      expenses: true,
      documents: true,
      announcements: true,
      challenges: true,
      trips: true,
      analogSunset: true,
    },
    widgetOrder: DEFAULT_WIDGETS,
    aiHistory: [],
  };

  // 09:00 and 10:00 should be blocked by the event; 08:00 and 11:00 should be free
  const free = findCommonFreeSlots(ws, '2026-12-31');
  assert.equal(free.some((s) => s.startTime === '09:00'), false);
  assert.equal(free.some((s) => s.startTime === '10:00'), false);
  assert.equal(free.some((s) => s.startTime === '11:00'), true);

  // "What did we decide?" finds decided poll winner
  const dec = searchDecisions(ws, 'What restaurant did we choose for birthday?');
  assert.equal(dec.length, 1);
  assert.match(dec[0].detail, /Green Leaf/);

  // Annual Awards compute real positive winner
  const awards = computeAnnualAwards(ws);
  assert.equal(awards.some((a) => a.category === 'Most Helpful Contributor' && a.recipient === 'Partner'), true);
});

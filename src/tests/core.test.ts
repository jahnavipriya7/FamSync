import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_WIDGETS,
  canAccessFinance,
  canViewVaultDoc,
  computeSubscriptionTotals,
  detectConflictsForDate,
  eventOccursOnDate,
  getEventDisplayForViewer,
  getOnThisDayMemories,
  getUpcomingBirthdays,
} from '../utils/helpers.ts';
import { executeProposedAIAction, runLocalAssistant } from '../services/aiAssistant.ts';
import type { CalendarEvent, Family, FamilyMemory, FamilyMember, FamilyWorkspace, VaultDocument } from '../types/index.ts';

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
    },
    widgetOrder: DEFAULT_WIDGETS,
    aiHistory: [],
  };

  const res = runLocalAssistant(
    'Add an event for cleaning the bike next Sunday at 6 PM',
    ws,
    admin,
    'ai'
  );
  assert.equal(res.proposedActions.length, 1);
  assert.equal(res.proposedActions[0].type, 'add_event');
  assert.equal(res.proposedActions[0].payload.title, 'Cleaning the bike');
  assert.equal(res.proposedActions[0].payload.startTime, '18:00');
  assert.equal(res.proposedActions[0].payload.endTime, '19:00');

  const exec = executeProposedAIAction(ws, res.proposedActions[0], admin);
  assert.equal(exec.ok, true);
  assert.equal(exec.next.events.length, 1);
  assert.equal(exec.next.events[0].title, 'Cleaning the bike');
});

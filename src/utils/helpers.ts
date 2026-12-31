import type {
  CalendarEvent,
  Family,
  FamilyMemory,
  FamilyMember,
  FamilyWorkspace,
  MemberRole,
  MemoryAlbum,
  NotificationItem,
  SubscriptionItem,
  TimetableSlot,
  VaultDocument,
  WidgetConfig,
} from '../types/index.ts';

export const DEFAULT_WIDGETS: WidgetConfig[] = [
  { id: 'today_events', label: "Today's Events", enabled: true, order: 0, size: 'compact' },
  { id: 'my_tasks', label: 'My Tasks', enabled: true, order: 1, size: 'compact' },
  { id: 'birthdays', label: 'Birthdays & Dates', enabled: true, order: 2, size: 'compact' },
  { id: 'availability', label: 'Family Availability', enabled: true, order: 3, size: 'compact' },
  { id: 'announcements', label: 'Announcements', enabled: true, order: 4, size: 'compact' },
  { id: 'budget_summary', label: 'Monthly Budget', enabled: true, order: 5, size: 'compact' },
  { id: 'memories', label: 'On This Day', enabled: true, order: 6, size: 'compact' },
  { id: 'sos_shortcut', label: 'Emergency SOS', enabled: true, order: 7, size: 'compact' },
];

export const MEMBER_COLORS = [
  '#D9A52E', // honey gold
  '#5C7796', // muted slate blue
  '#B87D4B', // warm amber-bronze
  '#8E6C7A', // muted plum
  '#A66A54', // warm terracotta
  '#7D7A61', // soft olive taupe
];

export function generateId(prefix = 'id'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function generateInviteCode(name = 'FAM'): string {
  const clean = name.replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 4) || 'SYNC';
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 4; i++) suffix += chars[Math.floor(Math.random() * chars.length)];
  return `${clean}-${suffix}`;
}

export function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
}

export function getTodayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function getMonthStr(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function addDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

export function diffDays(dateStr: string, baseStr = getTodayStr()): number {
  const [y1, m1, d1] = baseStr.split('-').map(Number);
  const [y2, m2, d2] = dateStr.split('-').map(Number);
  return Math.round(
    (new Date(y2, m2 - 1, d2).getTime() - new Date(y1, m1 - 1, d1).getTime()) /
      (1000 * 60 * 60 * 24)
  );
}

export function formatCurrency(amount: number, symbol = '₹'): string {
  return `${symbol}${new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: Math.abs(amount % 1) > 0.001 ? 2 : 0,
  }).format(amount)}`;
}

export function formatTime12h(t: string): string {
  if (!t || !t.includes(':')) return t;
  const [hStr, mStr] = t.split(':');
  const h = Number(hStr);
  return `${h % 12 || 12}:${mStr} ${h >= 12 ? 'PM' : 'AM'}`;
}

export function formatDateShort(dateStr: string, todayStr = getTodayStr()): string {
  if (!dateStr) return '';
  const delta = diffDays(dateStr, todayStr);
  if (delta === 0) return 'Today';
  if (delta === 1) return 'Tomorrow';
  if (delta === -1) return 'Yesterday';
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Privacy-safe Calendar Event projection.
 * Strictly strips title, description, and location for unauthorized viewers:
 * - 'private': completely hidden from non-owners
 * - 'busy_only': shows only "Busy" placeholder to other authorized viewers
 * - 'selected': visible only to listed member IDs + creator
 * - 'family': visible to all family members
 */
export function getEventDisplayForViewer(
  ev: CalendarEvent,
  viewer: FamilyMember,
  family: Family
): { visible: boolean; redacted: boolean; title: string; description?: string; location?: string } {
  const isCreator = ev.createdByMemberId === viewer.id;
  const isParticipant = ev.participantMemberIds.includes(viewer.id);
  const creatorIsChild = false; // resolved externally when needed

  if (isCreator || isParticipant) {
    return { visible: true, redacted: false, title: ev.title, description: ev.description, location: ev.location };
  }

  if (ev.visibility === 'private') {
    // Only allow parent override if explicitly configured for child personal events (never for adults)
    if (viewer.role === 'admin' && family.permissions.parentsCanViewChildPersonalEvents && creatorIsChild) {
      return { visible: true, redacted: false, title: ev.title, description: ev.description, location: ev.location };
    }
    return { visible: false, redacted: true, title: '' };
  }

  if (ev.visibility === 'busy_only') {
    return { visible: true, redacted: true, title: 'Busy' };
  }

  if (ev.visibility === 'selected') {
    if (ev.visibleToMemberIds.includes(viewer.id)) {
      return { visible: true, redacted: false, title: ev.title, description: ev.description, location: ev.location };
    }
    return { visible: false, redacted: true, title: '' };
  }

  return { visible: true, redacted: false, title: ev.title, description: ev.description, location: ev.location };
}

export function eventOccursOnDate(ev: CalendarEvent, targetDate: string): boolean {
  if (ev.cancelled || targetDate < ev.date) return false;
  if (ev.recurrence === 'none') return ev.date === targetDate;
  if (ev.recurrence === 'daily') return true;
  const [y1, m1, d1] = ev.date.split('-').map(Number);
  const [y2, m2, d2] = targetDate.split('-').map(Number);
  const dt1 = new Date(y1, m1 - 1, d1);
  const dt2 = new Date(y2, m2 - 1, d2);
  if (ev.recurrence === 'weekly') return dt1.getDay() === dt2.getDay();
  if (ev.recurrence === 'monthly') return d1 === d2;
  if (ev.recurrence === 'yearly') return m1 === m2 && d1 === d2;
  return false;
}

export function detectConflictsForDate(
  events: CalendarEvent[],
  timetables: TimetableSlot[],
  dateStr: string
): { aTitle: string; bTitle: string; time: string }[] {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dow = new Date(y, m - 1, d).getDay();

  const items: { title: string; start: string; end: string; members: string[] }[] = [
    ...events
      .filter((e) => !e.allDay && eventOccursOnDate(e, dateStr))
      .map((e) => ({
        title: e.visibility === 'busy_only' ? 'Busy' : e.title,
        start: e.startTime,
        end: e.endTime,
        members: e.participantMemberIds,
      })),
    ...timetables
      .filter((t) => t.dayOfWeek === dow)
      .map((t) => ({
        title: `${t.title} (Timetable)`,
        start: t.startTime,
        end: t.endTime,
        members: [t.memberId],
      })),
  ].sort((a, b) => a.start.localeCompare(b.start));

  const conflicts: { aTitle: string; bTitle: string; time: string }[] = [];
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const a = items[i];
      const b = items[j];
      if (!(a.start < b.end && b.start < a.end)) continue;
      const shared =
        a.members.length === 0 ||
        b.members.length === 0 ||
        a.members.some((id) => b.members.includes(id));
      if (shared) {
        conflicts.push({ aTitle: a.title, bTitle: b.title, time: b.start });
      }
    }
  }
  return conflicts;
}

export function getUpcomingBirthdays(
  members: FamilyMember[],
  todayStr = getTodayStr(),
  withinDays = 45
): { member: FamilyMember; kind: 'birthday' | 'anniversary'; nextDate: string; daysUntil: number }[] {
  const [ty, tm, td] = todayStr.split('-').map(Number);
  const out: { member: FamilyMember; kind: 'birthday' | 'anniversary'; nextDate: string; daysUntil: number }[] = [];

  for (const m of members) {
    for (const kind of ['birthday', 'anniversary'] as const) {
      const raw = kind === 'birthday' ? m.birthday : m.anniversary;
      if (!raw) continue;
      const [, bm, bd] = raw.split('-').map(Number);
      let next = `${ty}-${String(bm).padStart(2, '0')}-${String(bd).padStart(2, '0')}`;
      if (bm < tm || (bm === tm && bd < td)) {
        next = `${ty + 1}-${String(bm).padStart(2, '0')}-${String(bd).padStart(2, '0')}`;
      }
      const d = diffDays(next, todayStr);
      if (d >= 0 && d <= withinDays) {
        out.push({ member: m, kind, nextDate: next, daysUntil: d });
      }
    }
  }
  return out.sort((a, b) => a.daysUntil - b.daysUntil);
}

export function getOnThisDayMemories(
  memories: FamilyMemory[],
  albums: MemoryAlbum[],
  viewer: FamilyMember,
  todayStr = getTodayStr()
): { memory: FamilyMemory; yearsAgo: number }[] {
  const [ty, tm, td] = todayStr.split('-').map(Number);
  const albumMap = new Map(albums.map((a) => [a.id, a]));
  return memories
    .filter((mem) => {
      if (!canViewMemory(mem, mem.albumId ? albumMap.get(mem.albumId) : undefined, viewer)) return false;
      const [my, mm, md] = mem.date.split('-').map(Number);
      return my < ty && mm === tm && md === td;
    })
    .map((memory) => {
      const my = Number(memory.date.split('-')[0]);
      return { memory, yearsAgo: ty - my };
    })
    .sort((a, b) => b.yearsAgo - a.yearsAgo);
}

export function canViewMemory(
  memory: FamilyMemory,
  album: MemoryAlbum | undefined,
  viewer: FamilyMember
): boolean {
  if (memory.authorMemberId === viewer.id) return true;
  if (memory.visibility === 'private') return false;
  if (memory.visibility === 'selected' && !memory.allowedMemberIds.includes(viewer.id)) return false;
  if (album && album.createdByMemberId !== viewer.id) {
    if (album.visibility === 'private') return false;
    if (album.visibility === 'selected' && !album.allowedMemberIds.includes(viewer.id)) return false;
  }
  return true;
}

export function canAccessFinance(family: Family, role: MemberRole): boolean {
  return role === 'admin' || role === 'adult' || family.permissions.childrenCanViewFinance;
}

export function canEditFinance(family: Family, role: MemberRole): boolean {
  if (role === 'admin') return true;
  if (role === 'adult') return family.permissions.adultsCanManageBudget;
  return false;
}

export function canViewVaultDoc(doc: VaultDocument, viewer: FamilyMember, family: Family): boolean {
  if (viewer.role === 'admin') return true;
  if (viewer.role === 'child' && !family.permissions.childrenCanViewVault) return false;
  if (doc.ownerMemberId === viewer.id || doc.uploadedByMemberId === viewer.id) return true;
  if (doc.allowedMemberIds.length > 0 && !doc.allowedMemberIds.includes(viewer.id)) return false;
  return doc.accessRoles.includes(viewer.role);
}

export function computeSubscriptionTotals(subs: SubscriptionItem[]): {
  monthlyTotal: number;
  annualTotal: number;
} {
  let monthly = 0;
  for (const s of subs) {
    if (!s.active) continue;
    if (s.frequency === 'monthly') monthly += s.amount;
    else if (s.frequency === 'quarterly') monthly += s.amount / 3;
    else if (s.frequency === 'yearly') monthly += s.amount / 12;
  }
  return {
    monthlyTotal: Math.round(monthly * 100) / 100,
    annualTotal: Math.round(monthly * 12 * 100) / 100,
  };
}

export function computeMonthlyExpenses(data: FamilyWorkspace, month: string) {
  const tx = data.expenses.filter((e) => e.date.startsWith(month) && !e.isSettlement);
  const totalExpense = Math.round(tx.filter((e) => e.type === 'expense').reduce((s, e) => s + Number(e.amount || 0), 0) * 100) / 100;
  const totalIncome = Math.round(tx.filter((e) => e.type === 'income').reduce((s, e) => s + Number(e.amount || 0), 0) * 100) / 100;
  const budget = data.budgets.find((b) => b.month === month);
  const byCategoryMap: Record<string, number> = {};
  for (const e of tx.filter((x) => x.type === 'expense')) {
    byCategoryMap[e.category] = (byCategoryMap[e.category] || 0) + Number(e.amount || 0);
  }
  const byCategory = Object.entries(byCategoryMap)
    .map(([category, amount]) => ({
      category,
      amount: Math.round(amount * 100) / 100,
      limit: budget?.categoryLimits?.[category as keyof typeof budget.categoryLimits] || 0,
      percent: totalExpense > 0 ? Math.round((amount / totalExpense) * 100) : 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  return {
    totalExpense,
    totalIncome,
    net: Math.round((totalIncome - totalExpense) * 100) / 100,
    budgetLimit: budget?.totalLimit || 0,
    budgetPercent: budget?.totalLimit ? Math.round((totalExpense / budget.totalLimit) * 100) : 0,
    byCategory,
    unpaidBills: data.expenses.filter((e) => e.type === 'expense' && !e.isSettlement && !e.paid && e.billDueDate),
  };
}

export function deriveNotifications(
  data: FamilyWorkspace,
  viewer: FamilyMember,
  todayStr = getTodayStr()
): NotificationItem[] {
  const prefs = data.notificationPreferences;
  const readSet = new Set(data.readNotificationIds);
  const list: NotificationItem[] = [];

  if (prefs.sos) {
    data.emergencyIncidents
      .filter((i) => i.status === 'active')
      .forEach((inc) => {
        const who = data.members.find((m) => m.id === inc.triggeredByMemberId)?.name || 'Member';
        const id = `sos-${inc.id}`;
        list.push({
          id,
          familyId: data.family.id,
          category: 'sos',
          priority: 'high',
          title: `Active SOS Alert — ${who}`,
          message: inc.locationLabel || 'Open Family Connect immediately for details.',
          timestamp: inc.triggeredAt,
          targetSection: 'connect',
          read: readSet.has(id),
        });
      });
  }

  if (prefs.birthdays) {
    getUpcomingBirthdays(data.members, todayStr, 14).forEach((b) => {
      const id = `bday-${b.member.id}-${b.kind}-${b.nextDate}`;
      list.push({
        id,
        familyId: data.family.id,
        category: 'birthdays',
        priority: b.daysUntil <= 1 ? 'high' : 'normal',
        title: `${b.member.name}’s ${b.kind}`,
        message: b.daysUntil === 0 ? 'Today!' : `In ${b.daysUntil} day${b.daysUntil > 1 ? 's' : ''}`,
        timestamp: b.nextDate,
        targetSection: 'calendar',
        read: readSet.has(id),
      });
    });
  }

  if (prefs.tasks) {
    data.tasks
      .filter(
        (t) =>
          !t.completed &&
          t.dueDate &&
          diffDays(t.dueDate, todayStr) <= 1 &&
          (t.assignedMemberIds.includes(viewer.id) || t.ownerMemberId === viewer.id)
      )
      .slice(0, 4)
      .forEach((t) => {
        const id = `task-${t.id}-${todayStr}`;
        const d = diffDays(t.dueDate!, todayStr);
        list.push({
          id,
          familyId: data.family.id,
          category: 'tasks',
          priority: d < 0 ? 'high' : 'normal',
          title: d < 0 ? 'Overdue task' : d === 0 ? 'Task due today' : 'Task due tomorrow',
          message: t.title,
          timestamp: t.dueDate!,
          targetSection: 'tasks',
          read: readSet.has(id),
        });
      });
  }

  if (prefs.requests) {
    data.requests
      .filter((r) => r.status === 'open')
      .slice(0, 3)
      .forEach((r) => {
        const id = `req-${r.id}`;
        list.push({
          id,
          familyId: data.family.id,
          category: 'requests',
          priority: 'normal',
          title: `Open ${r.type} request`,
          message: `${r.title} (${formatDateShort(r.requestedDate, todayStr)})`,
          timestamp: r.createdAt,
          targetSection: 'connect',
          read: readSet.has(id),
        });
      });
  }

  if (prefs.polls) {
    data.polls
      .filter((p) => !p.closed && diffDays(p.deadline, todayStr) >= 0)
      .slice(0, 2)
      .forEach((p) => {
        const id = `poll-${p.id}`;
        list.push({
          id,
          familyId: data.family.id,
          category: 'polls',
          priority: 'low',
          title: 'Family poll open',
          message: p.question,
          timestamp: p.createdAt,
          targetSection: 'polls',
          read: readSet.has(id),
        });
      });
  }

  if (prefs.expenses && canAccessFinance(data.family, viewer.role)) {
    data.expenses
      .filter((e) => !e.paid && e.billDueDate && diffDays(e.billDueDate, todayStr) <= 7)
      .slice(0, 3)
      .forEach((e) => {
        const id = `bill-${e.id}`;
        list.push({
          id,
          familyId: data.family.id,
          category: 'expenses',
          priority: diffDays(e.billDueDate!, todayStr) <= 2 ? 'high' : 'normal',
          title: `Bill due: ${e.title}`,
          message: `${formatCurrency(e.amount, data.family.currencySymbol)} • ${formatDateShort(e.billDueDate!, todayStr)}`,
          timestamp: e.billDueDate!,
          targetSection: 'finances',
          read: readSet.has(id),
        });
      });
  }

  if (prefs.documents) {
    data.documents
      .filter((d) => canViewVaultDoc(d, viewer, data.family) && d.expiryDate && diffDays(d.expiryDate, todayStr) <= 45)
      .slice(0, 3)
      .forEach((d) => {
        const id = `doc-exp-${d.id}`;
        const days = diffDays(d.expiryDate!, todayStr);
        list.push({
          id,
          familyId: data.family.id,
          category: 'documents',
          priority: days <= 10 ? 'high' : 'normal',
          title: days < 0 ? 'Document expired' : `Expiring in ${days}d`,
          message: d.title,
          timestamp: d.expiryDate!,
          targetSection: 'vault',
          read: readSet.has(id),
        });
      });
  }

  if (prefs.announcements) {
    data.announcements
      .filter((a) => !a.acknowledgedByIds.includes(viewer.id))
      .slice(0, 2)
      .forEach((a) => {
        const id = `ann-${a.id}`;
        list.push({
          id,
          familyId: data.family.id,
          category: 'announcements',
          priority: a.pinned ? 'normal' : 'low',
          title: a.title,
          message: a.message.slice(0, 90),
          timestamp: a.createdAt,
          targetSection: 'announcements',
          read: readSet.has(id),
        });
      });
  }

  if (prefs.challenges !== false && data.challenges?.length) {
    data.challenges.forEach((ch) => {
      ch.rewardChanges
        .filter((rc) => rc.status === 'pending' && rc.approvals[viewer.id] === 'pending')
        .forEach((rc) => {
          const id = `ch-chg-${rc.id}`;
          list.push({
            id,
            familyId: data.family.id,
            category: 'challenges',
            priority: 'high',
            title: `Reward change needs approval`,
            message: `${ch.title}: "${rc.newReward}"`,
            timestamp: rc.proposedAt,
            targetSection: 'challenges',
            read: readSet.has(id),
          });
        });
      if (ch.status === 'active' && diffDays(ch.endDate, todayStr) >= 0 && diffDays(ch.endDate, todayStr) <= 2) {
        const id = `ch-due-${ch.id}-${ch.endDate}`;
        list.push({
          id,
          familyId: data.family.id,
          category: 'challenges',
          priority: 'normal',
          title: `${ch.mode === 'goal' ? 'Goal' : 'Challenge'} ending soon`,
          message: `${ch.title} ends ${formatDateShort(ch.endDate, todayStr)}`,
          timestamp: ch.endDate,
          targetSection: 'challenges',
          read: readSet.has(id),
        });
      }
    });
  }

  if (prefs.trips !== false && data.trips?.length) {
    data.trips
      .filter((tr) => tr.status !== 'completed' && diffDays(tr.startDate, todayStr) >= 0 && diffDays(tr.startDate, todayStr) <= 7)
      .forEach((tr) => {
        const id = `trip-${tr.id}-${tr.startDate}`;
        list.push({
          id,
          familyId: data.family.id,
          category: 'trips',
          priority: 'normal',
          title: `Upcoming trip: ${tr.title}`,
          message: `${tr.destination} · starts ${formatDateShort(tr.startDate, todayStr)}`,
          timestamp: tr.startDate,
          targetSection: 'trips',
          read: readSet.has(id),
        });
      });
  }

  const rank = { high: 0, normal: 1, low: 2 };
  return list.sort((a, b) => rank[a.priority] - rank[b.priority]);
}

export function isFriendsWorkspace(family?: Family | null): boolean {
  return family?.workspaceType === 'friends';
}

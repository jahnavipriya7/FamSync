import type {
  FamilyMember,
  FamilyWorkspace,
  WishlistItem,
} from '../types/index.ts';
import { addDays, eventOccursOnDate, getTodayStr } from './helpers.ts';

/**
 * Privacy-safe Wishlist projection.
 * Strictly hides `reservedByMemberId`, `purchased`, and `contributors` from
 * the intended recipient so gift surprises are never spoiled.
 */
export function getVisibleWishlistItems(
  items: WishlistItem[],
  viewer: FamilyMember
): (WishlistItem & { isOwnItem: boolean })[] {
  return items
    .filter((it) => it.visibility === 'shared' || it.ownerMemberId === viewer.id)
    .map((it) => {
      const isOwnItem = it.ownerMemberId === viewer.id;
      if (isOwnItem) {
        return {
          ...it,
          reservedByMemberId: undefined,
          purchased: undefined,
          contributors: undefined,
          isOwnItem: true,
        };
      }
      return { ...it, isOwnItem: false };
    });
}

/**
 * Family Digital Twin — Find common free 1-hour windows on a given date
 * using ONLY authorized non-all-day calendar events and visible timetables.
 */
export function findCommonFreeSlots(
  ws: FamilyWorkspace,
  dateStr = getTodayStr(),
  memberIds?: string[]
): { startTime: string; endTime: string; label: string }[] {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dow = new Date(y, m - 1, d).getDay();
  const targetMembers = new Set(memberIds && memberIds.length ? memberIds : ws.members.map((mm) => mm.id));

  // Candidate 1-hour windows between 08:00 and 21:00
  const slots: { startTime: string; endTime: string; label: string }[] = [];
  for (let h = 8; h <= 20; h++) {
    const start = `${String(h).padStart(2, '0')}:00`;
    const end = `${String(h + 1).padStart(2, '0')}:00`;

    const evConflict = ws.events.some(
      (ev) =>
        !ev.allDay &&
        eventOccursOnDate(ev, dateStr) &&
        ev.startTime < end &&
        start < ev.endTime &&
        (ev.participantMemberIds.length === 0 ||
          ev.participantMemberIds.some((id) => targetMembers.has(id)))
    );
    const ttConflict = ws.timetables.some(
      (t) =>
        t.dayOfWeek === dow &&
        t.visibleToFamily &&
        targetMembers.has(t.memberId) &&
        t.startTime < end &&
        start < t.endTime
    );

    if (!evConflict && !ttConflict) {
      const fmt = (hr: number) => `${hr % 12 || 12}:00 ${hr >= 12 ? 'PM' : 'AM'}`;
      slots.push({ startTime: start, endTime: end, label: `${fmt(h)} – ${fmt(h + 1)}` });
    }
  }
  return slots;
}

/**
 * Compute workload distribution across pending responsibilities and events for fairness suggestions.
 */
export function getWorkloadDistribution(
  ws: FamilyWorkspace,
  todayStr = getTodayStr()
): { memberId: string; name: string; pendingTasks: number; overdueTasks: number; weeklyEvents: number; totalLoad: number }[] {
  const weekDates = Array.from({ length: 7 }, (_, i) => addDays(todayStr, i));
  return ws.members
    .map((m) => {
      const pending = ws.tasks.filter((t) => !t.completed && t.assignedMemberIds.includes(m.id));
      const overdue = pending.filter((t) => t.dueDate && t.dueDate < todayStr);
      const weeklyEvents = weekDates.reduce(
        (count, d) =>
          count +
          ws.events.filter((e) => eventOccursOnDate(e, d) && e.participantMemberIds.includes(m.id)).length,
        0
      );
      return {
        memberId: m.id,
        name: m.name,
        pendingTasks: pending.length,
        overdueTasks: overdue.length,
        weeklyEvents,
        totalLoad: pending.length + weeklyEvents,
      };
    })
    .sort((a, b) => a.totalLoad - b.totalLoad);
}

/**
 * Search "What did we decide?" across authorized polls and announcements.
 */
export function searchDecisions(
  ws: FamilyWorkspace,
  query: string
): { source: string; title: string; detail: string }[] {
  const q = query.trim().toLowerCase().replace(/what|did|we|decide|choose|selected|for|the|\?/g, '').trim();
  const terms = q.split(/\s+/).filter((t) => t.length >= 2);
  const out: { source: string; title: string; detail: string }[] = [];

  for (const p of ws.polls) {
    const winner = [...p.options].sort((a, b) => b.voterMemberIds.length - a.voterMemberIds.length)[0];
    const hay = `${p.question} ${p.category} ${winner?.label || ''}`.toLowerCase();
    if (!terms.length || terms.some((t) => hay.includes(t))) {
      out.push({
        source: p.closed ? 'Decided Poll' : 'Active Poll',
        title: p.question,
        detail: winner ? `Leading/Winner: ${winner.label} (${winner.voterMemberIds.length} votes)` : 'No votes yet',
      });
    }
  }

  for (const a of ws.announcements) {
    const hay = `${a.title} ${a.message}`.toLowerCase();
    if (!terms.length || terms.some((t) => hay.includes(t))) {
      out.push({ source: 'Board', title: a.title, detail: a.message.slice(0, 100) });
    }
  }

  return out.slice(0, 6);
}

/**
 * Annual FamSync Awards — strictly positive, computed from real workspace records.
 */
export function computeAnnualAwards(
  ws: FamilyWorkspace
): { category: string; recipient: string; detail: string }[] {
  const awards: { category: string; recipient: string; detail: string }[] = [];
  const memberMap = new Map(ws.members.map((m) => [m.id, m]));

  // 1. Most active goal / challenge logger
  const logCounts: Record<string, number> = {};
  (ws.challenges || []).forEach((ch) => {
    ch.entries.forEach((e) => {
      logCounts[e.memberId] = (logCounts[e.memberId] || 0) + 1;
    });
  });
  const topLogger = Object.entries(logCounts).sort((a, b) => b[1] - a[1])[0];
  if (topLogger) {
    awards.push({
      category: 'Most Consistent Goal Participant',
      recipient: memberMap.get(topLogger[0])?.name || 'Member',
      detail: `${topLogger[1]} progress update${topLogger[1] > 1 ? 's' : ''} logged`,
    });
  }

  // 2. Most completed responsibilities
  const doneCounts: Record<string, number> = {};
  ws.tasks.filter((t) => t.completed && t.completedByMemberId).forEach((t) => {
    const id = t.completedByMemberId!;
    doneCounts[id] = (doneCounts[id] || 0) + 1;
  });
  const topHelper = Object.entries(doneCounts).sort((a, b) => b[1] - a[1])[0];
  if (topHelper) {
    awards.push({
      category: 'Most Helpful Contributor',
      recipient: memberMap.get(topHelper[0])?.name || 'Member',
      detail: `${topHelper[1]} completed task${topHelper[1] > 1 ? 's' : ''}`,
    });
  }

  // 3. Most memorable trip
  const trip = (ws.trips || [])[0];
  if (trip) {
    awards.push({
      category: 'Most Anticipated Trip',
      recipient: trip.title,
      detail: `${trip.destination} (${trip.activities.length} activities planned)`,
    });
  }

  // 4. Memory Keeper
  const memCounts: Record<string, number> = {};
  ws.memories.forEach((m) => {
    memCounts[m.authorMemberId] = (memCounts[m.authorMemberId] || 0) + 1;
  });
  const topMem = Object.entries(memCounts).sort((a, b) => b[1] - a[1])[0];
  if (topMem) {
    awards.push({
      category: 'Memory Keeper',
      recipient: memberMap.get(topMem[0])?.name || 'Member',
      detail: `${topMem[1]} shared memor${topMem[1] > 1 ? 'ies' : 'y'}`,
    });
  }

  return awards;
}

export function rotateTaskAssignee(
  memberIds: string[],
  currentIndex = 0
): { nextIndex: number; assigneeId: string | null } {
  if (!memberIds.length) return { nextIndex: 0, assigneeId: null };
  const nextIndex = (currentIndex + 1) % memberIds.length;
  return { nextIndex, assigneeId: memberIds[nextIndex] };
}

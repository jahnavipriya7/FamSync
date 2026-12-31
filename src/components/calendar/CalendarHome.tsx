import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Cake,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  EyeOff,
  Lock,
  MapPin,
  Plus,
  Repeat,
  Search,
  ShieldAlert,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import type {
  CalendarEvent,
  EventVisibility,
  FamilyMember,
  FamilyWorkspace,
  NavSection,
  RSVPStatus,
  RecurrenceRule,
  WidgetConfig,
} from '../../types';
import {
  addDays,
  canAccessFinance,
  computeMonthlyExpenses,
  detectConflictsForDate,
  eventOccursOnDate,
  formatCurrency,
  formatDateShort,
  formatTime12h,
  generateId,
  getEventDisplayForViewer,
  getMonthStr,
  getOnThisDayMemories,
  getTodayStr,
  getUpcomingBirthdays,
} from '../../utils/helpers';
import { validateRequiredText, validateTimeRange } from '../../utils/validation';
import { AvatarDot, Modal, Panel, Pill, Label, btnPrimary, btnSecondary, inputCls } from '../common/UIPrimitives';

interface CalendarHomeProps {
  data: FamilyWorkspace;
  viewer: FamilyMember;
  onUpdate: (updater: (prev: FamilyWorkspace) => FamilyWorkspace) => void;
  onNavigate: (section: NavSection) => void;
  onTriggerSOS: () => void;
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

type CalView = 'month' | 'week' | 'day' | 'agenda';

export const CalendarHome: React.FC<CalendarHomeProps> = ({
  data,
  viewer,
  onUpdate,
  onNavigate,
  onTriggerSOS,
  onToast,
}) => {
  const today = getTodayStr();
  const month = getMonthStr();

  const [view, setView] = useState<CalView>('month');
  const [focusDate, setFocusDate] = useState(today);
  const [search, setSearch] = useState('');
  const [memberFilter, setMemberFilter] = useState<string>('all');
  const [scopeFilter, setScopeFilter] = useState<'all' | 'shared' | 'personal'>('all');
  const [showTimetable, setShowTimetable] = useState(true);
  const [showWidgets, setShowWidgets] = useState(true);
  const [widgetEditorOpen, setWidgetEditorOpen] = useState(false);

  // Event modal
  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [editing, setEditing] = useState<CalendarEvent | null>(null);
  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(null);
  const [formError, setFormError] = useState('');

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState('');
  const [date, setDate] = useState(today);
  const [startTime, setStartTime] = useState('18:00');
  const [endTime, setEndTime] = useState('19:00');
  const [category, setCategory] = useState<CalendarEvent['category']>('family');
  const [visibility, setVisibility] = useState<EventVisibility>('family');
  const [visibleToIds, setVisibleToIds] = useState<string[]>([]);
  const [participantIds, setParticipantIds] = useState<string[]>(data.members.map((m) => m.id));
  const [recurrence, setRecurrence] = useState<RecurrenceRule>('none');
  const [reminderMinutes, setReminderMinutes] = useState(30);
  const [allDay, setAllDay] = useState(false);

  const memberMap = useMemo(() => new Map(data.members.map((m) => [m.id, m])), [data.members]);

  const openCreate = (targetDate = focusDate) => {
    setEditing(null);
    setTitle('');
    setDescription('');
    setLocation('');
    setDate(targetDate);
    setStartTime('18:00');
    setEndTime('19:00');
    setAllDay(false);
    setCategory(viewer.role === 'child' && !data.family.permissions.childrenCanCreateSharedEvents ? 'personal' : 'family');
    setVisibility(viewer.role === 'child' && !data.family.permissions.childrenCanCreateSharedEvents ? 'private' : 'family');
    setVisibleToIds([viewer.id]);
    setParticipantIds(data.members.map((m) => m.id));
    setRecurrence('none');
    setReminderMinutes(30);
    setFormError('');
    setEventModalOpen(true);
  };

  const openEdit = (ev: CalendarEvent) => {
    setSelectedEvent(null);
    setEditing(ev);
    setTitle(ev.title);
    setDescription(ev.description || '');
    setLocation(ev.location || '');
    setDate(ev.date);
    setStartTime(ev.startTime);
    setEndTime(ev.endTime);
    setAllDay(Boolean(ev.allDay));
    setCategory(ev.category);
    setVisibility(ev.visibility);
    setVisibleToIds(ev.visibleToMemberIds);
    setParticipantIds(ev.participantMemberIds);
    setRecurrence(ev.recurrence);
    setReminderMinutes(ev.reminderMinutes);
    setFormError('');
    setEventModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const tc = validateRequiredText(title, 'Title', 2, 80);
    if (!tc.valid) return setFormError(tc.error!);
    if (!allDay) {
      const tr = validateTimeRange(startTime, endTime);
      if (!tr.valid) return setFormError(tr.error!);
    }
    const next: CalendarEvent = {
      id: editing ? editing.id : generateId('ev'),
      familyId: data.family.id,
      title: tc.sanitizedValue!,
      description: description.trim() || undefined,
      location: location.trim() || undefined,
      date,
      startTime: allDay ? '00:00' : startTime,
      endTime: allDay ? '23:59' : endTime,
      allDay,
      category,
      visibility,
      visibleToMemberIds: visibility === 'selected' ? visibleToIds : [],
      participantMemberIds: participantIds.length ? participantIds : [viewer.id],
      rsvp: editing ? editing.rsvp : { [viewer.id]: 'going' },
      recurrence,
      reminderMinutes,
      createdByMemberId: editing ? editing.createdByMemberId : viewer.id,
      createdAt: editing ? editing.createdAt : new Date().toISOString(),
    };

    onUpdate((prev) => ({
      ...prev,
      events: editing ? prev.events.map((ev) => (ev.id === editing.id ? next : ev)) : [...prev.events, next],
    }));

    const conflicts = detectConflictsForDate(
      editing ? data.events.map((ev) => (ev.id === editing.id ? next : ev)) : [...data.events, next],
      data.timetables,
      date
    );
    setEventModalOpen(false);
    if (conflicts.length > 0) {
      onToast('Event saved — schedule overlap detected on this date.', 'info');
    } else {
      onToast(editing ? 'Event updated.' : 'Event added to calendar.', 'success');
    }
  };

  const handleDelete = (id: string) => {
    onUpdate((prev) => ({ ...prev, events: prev.events.filter((e) => e.id !== id) }));
    setSelectedEvent(null);
    onToast('Event removed.', 'info');
  };

  const handleRSVP = (evId: string, status: RSVPStatus) => {
    onUpdate((prev) => ({
      ...prev,
      events: prev.events.map((e) =>
        e.id === evId ? { ...e, rsvp: { ...e.rsvp, [viewer.id]: status } } : e
      ),
    }));
    setSelectedEvent((prev) =>
      prev && prev.id === evId ? { ...prev, rsvp: { ...prev.rsvp, [viewer.id]: status } } : prev
    );
    onToast(`RSVP set to ${status}.`, 'success');
  };

  // Get privacy-projected items for any date
  const getItemsForDate = (dStr: string) => {
    const [, mm, dd] = dStr.split('-');
    const dow = new Date(Number(dStr.split('-')[0]), Number(mm) - 1, Number(dd)).getDay();
    const q = search.trim().toLowerCase();

    const evItems = data.events
      .filter((e) => eventOccursOnDate(e, dStr))
      .filter((e) => {
        if (scopeFilter === 'shared' && e.visibility !== 'family') return false;
        if (scopeFilter === 'personal' && e.visibility !== 'private' && e.visibility !== 'busy_only' && e.category !== 'personal') return false;
        if (memberFilter !== 'all' && !e.participantMemberIds.includes(memberFilter) && e.createdByMemberId !== memberFilter) return false;
        return true;
      })
      .map((e) => {
        const proj = getEventDisplayForViewer(e, viewer, data.family);
        if (!proj.visible) return null;
        if (q && !proj.title.toLowerCase().includes(q) && !(proj.location || '').toLowerCase().includes(q)) return null;
        const creator = memberMap.get(e.createdByMemberId);
        return {
          kind: 'event' as const,
          id: e.id,
          event: e,
          title: proj.title,
          time: e.allDay ? 'All day' : formatTime12h(e.startTime),
          sortKey: e.allDay ? '00:00' : e.startTime,
          color: creator?.color || '#D9A52E',
          redacted: proj.redacted,
          location: proj.location,
        };
      })
      .filter(Boolean) as {
      kind: 'event';
      id: string;
      event: CalendarEvent;
      title: string;
      time: string;
      sortKey: string;
      color: string;
      redacted: boolean;
      location?: string;
    }[];

    const ttItems = showTimetable
      ? data.timetables
          .filter((t) => t.dayOfWeek === dow)
          .filter((t) => t.visibleToFamily || t.memberId === viewer.id || (viewer.role === 'admin' && data.family.permissions.parentsCanViewChildTimetable))
          .filter((t) => (memberFilter === 'all' ? true : t.memberId === memberFilter))
          .filter((t) => (!q ? true : t.title.toLowerCase().includes(q)))
          .map((t) => {
            const m = memberMap.get(t.memberId);
            return {
              kind: 'timetable' as const,
              id: `tt-${t.id}`,
              title: `${m?.name || ''} · ${t.title}`,
              time: formatTime12h(t.startTime),
              sortKey: t.startTime,
              color: m?.color || '#6E6E73',
            };
          })
      : [];

    const bdayItems = data.members.flatMap((m) => {
      if (memberFilter !== 'all' && m.id !== memberFilter) return [];
      const out: { kind: 'birthday'; id: string; title: string; time: string; sortKey: string; color: string }[] = [];
      if (m.birthday && m.birthday.slice(5) === `${mm}-${dd}`) {
        const label = `${m.name}’s Birthday`;
        if (!q || label.toLowerCase().includes(q)) {
          out.push({ kind: 'birthday', id: `bd-${m.id}`, title: label, time: 'Birthday', sortKey: '00:01', color: '#C99022' });
        }
      }
      if (m.anniversary && m.anniversary.slice(5) === `${mm}-${dd}`) {
        const label = `${m.name}’s Anniversary`;
        if (!q || label.toLowerCase().includes(q)) {
          out.push({ kind: 'birthday', id: `an-${m.id}`, title: label, time: 'Anniversary', sortKey: '00:01', color: '#C99022' });
        }
      }
      return out;
    });

    const taskItems = data.tasks
      .filter((t) => !t.completed && t.dueDate === dStr)
      .filter((t) => t.scope !== 'personal' || t.ownerMemberId === viewer.id)
      .filter((t) => (memberFilter === 'all' ? true : t.assignedMemberIds.includes(memberFilter) || t.ownerMemberId === memberFilter))
      .filter((t) => (!q ? true : t.title.toLowerCase().includes(q)))
      .map((t) => ({
        kind: 'task' as const,
        id: `tk-${t.id}`,
        title: `Due: ${t.title}`,
        time: t.dueTime ? formatTime12h(t.dueTime) : 'Task',
        sortKey: t.dueTime || '23:58',
        color: '#6E6E73',
      }));

    return [...bdayItems, ...evItems, ...ttItems, ...taskItems].sort((a, b) => a.sortKey.localeCompare(b.sortKey));
  };

  const shiftFocus = (dir: -1 | 1) => {
    if (view === 'day') setFocusDate(addDays(focusDate, dir));
    else if (view === 'week' || view === 'agenda') setFocusDate(addDays(focusDate, dir * 7));
    else {
      const [y, m] = focusDate.split('-').map(Number);
      const next = new Date(y, m - 1 + dir, 1);
      setFocusDate(`${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-01`);
    }
  };

  const [fy, fm] = focusDate.split('-').map(Number);
  const monthLabel = new Date(fy, fm - 1, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
  const monthCells = useMemo(() => {
    const first = new Date(fy, fm - 1, 1).getDay();
    const total = new Date(fy, fm, 0).getDate();
    const arr: { date: string | null; day?: number }[] = [];
    for (let i = 0; i < first; i++) arr.push({ date: null });
    for (let d = 1; d <= total; d++) {
      arr.push({ date: `${fy}-${String(fm).padStart(2, '0')}-${String(d).padStart(2, '0')}`, day: d });
    }
    // Pad trailing cells so the final week row is always complete (exact 4, 5, or 6 rows)
    const remainder = arr.length % 7;
    if (remainder !== 0) {
      for (let i = 0; i < 7 - remainder; i++) arr.push({ date: null });
    }
    return arr;
  }, [fy, fm]);

  const weekDates = Array.from({ length: 7 }, (_, i) => addDays(focusDate, i));
  const agendaDates = Array.from({ length: 14 }, (_, i) => addDays(focusDate, i));

  // Widget helpers
  const sortedWidgets = [...data.widgetOrder].sort((a, b) => a.order - b.order);
  const moveWidget = (id: WidgetConfig['id'], dir: -1 | 1) => {
    onUpdate((prev) => {
      const list = [...prev.widgetOrder].sort((a, b) => a.order - b.order);
      const idx = list.findIndex((w) => w.id === id);
      const swapIdx = idx + dir;
      if (idx < 0 || swapIdx < 0 || swapIdx >= list.length) return prev;
      [list[idx], list[swapIdx]] = [list[swapIdx], list[idx]];
      return { ...prev, widgetOrder: list.map((w, i) => ({ ...w, order: i })) };
    });
  };
  const toggleWidget = (id: WidgetConfig['id']) => {
    onUpdate((prev) => ({
      ...prev,
      widgetOrder: prev.widgetOrder.map((w) => (w.id === id ? { ...w, enabled: !w.enabled } : w)),
    }));
  };

  const todayItems = getItemsForDate(today);
  const myTasks = data.tasks.filter((t) => !t.completed && (t.assignedMemberIds.includes(viewer.id) || t.ownerMemberId === viewer.id));
  const upcomingBdays = getUpcomingBirthdays(data.members, today, 30);
  const onThisDay = getOnThisDayMemories(data.memories, data.albums, viewer, today);
  const allowFinance = canAccessFinance(data.family, viewer.role);
  const financeSnap = allowFinance ? computeMonthlyExpenses(data, month) : null;

  const renderWidget = (w: WidgetConfig) => {
    switch (w.id) {
      case 'today_events':
        return (
          <Panel key={w.id} className="p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-ink">Today</span>
              <span className="text-[11px] text-faint">{todayItems.length} items</span>
            </div>
            {todayItems.length === 0 ? (
              <p className="text-xs text-muted">Nothing scheduled today.</p>
            ) : (
              <div className="space-y-1.5">
                {todayItems.slice(0, 4).map((it) => (
                  <div key={it.id} className="flex items-center gap-2 text-xs">
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: it.color }} />
                    <span className="text-ink truncate flex-1">{it.title}</span>
                    <span className="text-faint shrink-0">{it.time}</span>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        );
      case 'my_tasks':
        return (
          <Panel key={w.id} className="p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-ink">My Tasks</span>
              <button onClick={() => onNavigate('tasks')} className="text-[11px] text-accent hover:underline">Open</button>
            </div>
            {myTasks.length === 0 ? (
              <p className="text-xs text-muted">All clear.</p>
            ) : (
              <div className="space-y-1.5">
                {myTasks.slice(0, 4).map((t) => (
                  <button
                    key={t.id}
                    onClick={() => onNavigate('tasks')}
                    className="w-full text-left flex items-center justify-between gap-2 text-xs text-ink hover:text-accent transition"
                  >
                    <span className="truncate">{t.title}</span>
                    {t.dueDate && <span className="text-[11px] text-faint shrink-0">{formatDateShort(t.dueDate, today)}</span>}
                  </button>
                ))}
              </div>
            )}
          </Panel>
        );
      case 'birthdays':
        return upcomingBdays.length > 0 ? (
          <Panel key={w.id} className="p-4 space-y-2">
            <span className="text-xs font-semibold text-ink">Birthdays & Dates</span>
            {upcomingBdays.slice(0, 3).map((b) => (
              <div key={`${b.member.id}-${b.kind}`} className="flex items-center justify-between text-xs">
                <span className="text-ink inline-flex items-center gap-1.5">
                  <Cake className="w-3.5 h-3.5 text-amberaccent" />
                  {b.member.name}’s {b.kind}
                </span>
                <span className="text-faint">{b.daysUntil === 0 ? 'Today' : `${b.daysUntil}d`}</span>
              </div>
            ))}
          </Panel>
        ) : null;
      case 'availability':
        return (
          <Panel key={w.id} className="p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-ink">Availability</span>
              <button onClick={() => onNavigate('connect')} className="text-[11px] text-accent hover:underline">Connect</button>
            </div>
            <div className="space-y-2">
              {data.members.slice(0, 5).map((m) => {
                const av = data.availability[m.id];
                return (
                  <div key={m.id} className="flex items-center justify-between gap-2 text-xs">
                    <span className="flex items-center gap-2 text-ink truncate">
                      <AvatarDot initials={m.initials} color={m.color} size="xs" />
                      {m.name}
                    </span>
                    <span className="text-muted text-[11px] shrink-0">{av?.status || '—'}</span>
                  </div>
                );
              })}
            </div>
          </Panel>
        );
      case 'announcements':
        return data.announcements.length > 0 ? (
          <Panel key={w.id} className="p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-ink">Announcements</span>
              <button onClick={() => onNavigate('announcements')} className="text-[11px] text-accent hover:underline">All</button>
            </div>
            <div className="text-xs">
              <p className="font-medium text-ink">{data.announcements[0].title}</p>
              <p className="text-muted mt-0.5 line-clamp-2">{data.announcements[0].message}</p>
            </div>
          </Panel>
        ) : null;
      case 'budget_summary':
        return allowFinance && financeSnap ? (
          <Panel key={w.id} className="p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-ink">Monthly Spend</span>
              <button onClick={() => onNavigate('finances')} className="text-[11px] text-accent hover:underline">Details</button>
            </div>
            <div className="text-lg font-semibold text-ink">{formatCurrency(financeSnap.totalExpense, data.family.currencySymbol)}</div>
            {financeSnap.budgetLimit > 0 && (
              <>
                <div className="h-1.5 rounded-full bg-subtle overflow-hidden">
                  <div className="h-full bg-accent rounded-full" style={{ width: `${Math.min(100, financeSnap.budgetPercent)}%` }} />
                </div>
                <p className="text-[11px] text-muted">{financeSnap.budgetPercent}% of {formatCurrency(financeSnap.budgetLimit, data.family.currencySymbol)} budget</p>
              </>
            )}
          </Panel>
        ) : null;
      case 'memories':
        return onThisDay.length > 0 ? (
          <Panel key={w.id} className="p-4 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-ink">On This Day</span>
              <button onClick={() => onNavigate('memories')} className="text-[11px] text-accent hover:underline">View</button>
            </div>
            <p className="text-xs font-medium text-ink">{onThisDay[0].memory.title}</p>
            <p className="text-[11px] text-muted">{onThisDay[0].yearsAgo} year{onThisDay[0].yearsAgo > 1 ? 's' : ''} ago today</p>
          </Panel>
        ) : null;
      case 'sos_shortcut':
        return (
          <button
            key={w.id}
            onClick={onTriggerSOS}
            className="w-full flex items-center justify-between px-4 py-3 rounded-2xl border border-line bg-danger-soft/70 hover:bg-danger-soft text-danger transition text-xs font-semibold"
          >
            <span className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4" />
              Emergency SOS
            </span>
            <span className="text-[11px] opacity-80">Hold / tap</span>
          </button>
        );
      default:
        return null;
    }
  };

  return (
    <div className="space-y-4 animate-subtle">
      {/* Calendar Header Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <h1 className="text-xl font-semibold text-ink tracking-tight min-w-[155px]">
            {view === 'month' ? monthLabel : formatDateShort(focusDate, today)}
          </h1>
          <div className="inline-flex items-center rounded-xl border border-line bg-surface p-0.5">
            <button onClick={() => shiftFocus(-1)} className="p-1.5 rounded-lg hover:bg-subtle text-muted hover:text-ink" aria-label="Previous">
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button onClick={() => setFocusDate(today)} className="px-2.5 py-1 text-xs font-medium text-ink hover:bg-subtle rounded-lg">
              Today
            </button>
            <button onClick={() => shiftFocus(1)} className="p-1.5 rounded-lg hover:bg-subtle text-muted hover:text-ink" aria-label="Next">
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          {data.family.isSample && <Pill tone="amber">Sample</Pill>}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-faint absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search events…"
              className="pl-8 pr-3 py-1.5 w-36 sm:w-44 rounded-xl bg-surface border border-line text-xs text-ink placeholder:text-faint outline-none focus:border-accent"
            />
          </div>
          <div className="inline-flex rounded-xl bg-subtle p-0.5 border border-line/60">
            {(['month', 'week', 'day', 'agenda'] as CalView[]).map((v) => (
              <button
                key={v}
                onClick={() => setView(v)}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium capitalize transition ${
                  view === v ? 'bg-surface text-ink shadow-xs' : 'text-muted hover:text-ink'
                }`}
              >
                {v}
              </button>
            ))}
          </div>
          <button
            onClick={() => setShowWidgets(!showWidgets)}
            className="p-2 rounded-xl border border-line bg-surface text-muted hover:text-ink transition hidden xl:inline-flex"
            title="Toggle side widgets"
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>
          <button onClick={() => openCreate(focusDate)} className={btnPrimary}>
            <Plus className="w-4 h-4" /> New Event
          </button>
        </div>
      </div>

      {/* Subtle Filter Bar */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <button
          onClick={() => setMemberFilter('all')}
          className={`px-2.5 py-1 rounded-full text-xs font-medium whitespace-nowrap border transition ${
            memberFilter === 'all' ? 'bg-ink text-bg border-ink' : 'bg-surface text-muted border-line hover:text-ink'
          }`}
        >
          All Members
        </button>
        {data.members.map((m) => (
          <button
            key={m.id}
            onClick={() => setMemberFilter(memberFilter === m.id ? 'all' : m.id)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium whitespace-nowrap border transition ${
              memberFilter === m.id ? 'bg-accent-soft text-accent border-accent/40' : 'bg-surface text-muted border-line hover:text-ink'
            }`}
          >
            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: m.color }} />
            {m.name}
          </button>
        ))}
        <span className="h-4 w-px bg-line mx-1 shrink-0" />
        <select
          value={scopeFilter}
          onChange={(e) => setScopeFilter(e.target.value as any)}
          className="px-2.5 py-1 rounded-full text-xs font-medium bg-surface border border-line text-muted outline-none"
        >
          <option value="all">Shared & Personal</option>
          <option value="shared">Shared Only</option>
          <option value="personal">Personal Only</option>
        </select>
        <label className="inline-flex items-center gap-1.5 text-xs text-muted whitespace-nowrap px-2 cursor-pointer">
          <input type="checkbox" checked={showTimetable} onChange={(e) => setShowTimetable(e.target.checked)} className="accent-accent" />
          Timetables
        </label>
      </div>

      {/* Main Split: Calendar + Optional Customizable Widgets */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className={showWidgets ? 'xl:col-span-9' : 'xl:col-span-12'}>
          {/* MONTH VIEW — Equal 7 columns, exact 4/5/6 rows, clean non-overlapping hairline borders */}
          {view === 'month' && (
            <Panel className="overflow-hidden">
              <div className="overflow-x-auto">
                <div className="min-w-[560px]">
                  <div className="grid grid-cols-[repeat(7,minmax(0,1fr))] border-b border-line bg-subtle/70">
                    {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d, idx) => (
                      <div
                        key={d}
                        className={`py-2.5 px-2 text-[11px] font-semibold uppercase tracking-wider text-muted text-center ${
                          idx < 6 ? 'border-r border-line/60' : ''
                        }`}
                      >
                        {d}
                      </div>
                    ))}
                  </div>
                  <div className="grid grid-cols-[repeat(7,minmax(0,1fr))]">
                    {monthCells.map((cell, i) => {
                      const isLastCol = (i + 1) % 7 === 0;
                      const totalRows = monthCells.length / 7;
                      const isLastRow = Math.floor(i / 7) === totalRows - 1;
                      const cellBorder = `${!isLastCol ? 'border-r border-line' : ''} ${!isLastRow ? 'border-b border-line' : ''}`;

                      if (!cell.date) {
                        return (
                          <div
                            key={`e-${i}`}
                            className={`h-[96px] sm:h-[112px] min-w-0 bg-bg/45 ${cellBorder}`}
                            aria-hidden="true"
                          />
                        );
                      }
                      const items = getItemsForDate(cell.date);
                      const isToday = cell.date === today;
                      const conflicts = detectConflictsForDate(data.events, data.timetables, cell.date);
                      return (
                        <div
                          key={cell.date}
                          onClick={() => { setFocusDate(cell.date!); setView('day'); }}
                          className={`h-[96px] sm:h-[112px] min-w-0 p-1.5 cursor-pointer hover:bg-hoverbg/45 transition flex flex-col overflow-hidden ${cellBorder} ${
                            isToday ? 'bg-accent-soft/40' : 'bg-surface'
                          }`}
                        >
                          <div className="flex items-center justify-between mb-1 shrink-0">
                            <span
                              className={`text-xs font-medium w-6 h-6 inline-flex items-center justify-center rounded-full shrink-0 ${
                                isToday ? 'bg-accent text-accent-text font-semibold' : 'text-ink'
                              }`}
                            >
                              {cell.day}
                            </span>
                            {conflicts.length > 0 && (
                              <AlertTriangle className="w-3 h-3 text-amberaccent shrink-0" aria-label="Schedule conflict" />
                            )}
                          </div>
                          <div className="space-y-0.5 min-w-0 flex-1 overflow-hidden">
                            {items.slice(0, 3).map((it) => (
                              <div
                                key={it.id}
                                title={`${it.title} · ${it.time}`}
                                onClick={(ev) => {
                                  if (it.kind === 'event') {
                                    ev.stopPropagation();
                                    setSelectedEvent(it.event);
                                  }
                                }}
                                className="flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] leading-[1.3] min-w-0 max-w-full overflow-hidden hover:brightness-95 transition"
                                style={{ backgroundColor: `${it.color}20` }}
                              >
                                <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: it.color }} />
                                <span className="truncate text-ink font-medium min-w-0 flex-1">{it.title}</span>
                              </div>
                            ))}
                            {items.length > 3 && (
                              <div className="text-[10px] text-muted font-medium px-1.5 pt-0.5 truncate">
                                +{items.length - 3} more
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </Panel>
          )}

          {/* WEEK VIEW */}
          {view === 'week' && (
            <div className="space-y-2.5">
              {weekDates.map((d) => {
                const items = getItemsForDate(d);
                const conflicts = detectConflictsForDate(data.events, data.timetables, d);
                return (
                  <Panel key={d} className={`p-4 ${d === today ? 'ring-1 ring-accent/40' : ''}`}>
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-ink">{formatDateShort(d, today)}</span>
                        <span className="text-xs text-faint">{d}</span>
                        {conflicts.length > 0 && <Pill tone="amber">{conflicts.length} overlap</Pill>}
                      </div>
                      <button onClick={() => openCreate(d)} className="text-xs text-accent font-medium hover:underline">
                        + Add
                      </button>
                    </div>
                    {items.length === 0 ? (
                      <p className="text-xs text-faint">No entries</p>
                    ) : (
                      <div className="divide-y divide-line">
                        {items.map((it) => (
                          <div
                            key={it.id}
                            onClick={() => it.kind === 'event' && setSelectedEvent(it.event)}
                            className={`flex items-center justify-between gap-3 py-2 text-xs ${it.kind === 'event' ? 'cursor-pointer hover:text-accent' : ''}`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: it.color }} />
                              <span className="font-medium text-ink truncate">{it.title}</span>
                              {it.kind === 'event' && it.redacted && <EyeOff className="w-3 h-3 text-faint" />}
                            </div>
                            <span className="text-muted shrink-0">{it.time}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </Panel>
                );
              })}
            </div>
          )}

          {/* DAY VIEW */}
          {view === 'day' && (() => {
            const items = getItemsForDate(focusDate);
            const conflicts = detectConflictsForDate(data.events, data.timetables, focusDate);
            return (
              <Panel className="p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-semibold text-ink">{formatDateShort(focusDate, today)}</h2>
                    <p className="text-xs text-muted">{focusDate}</p>
                  </div>
                  <button onClick={() => openCreate(focusDate)} className={btnSecondary}>
                    <Plus className="w-3.5 h-3.5" /> Add Event
                  </button>
                </div>
                {conflicts.length > 0 && (
                  <div className="px-3.5 py-2.5 rounded-xl bg-amberaccent-soft text-amberaccent text-xs font-medium flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    Overlap: {conflicts[0].aTitle} &amp; {conflicts[0].bTitle} around {formatTime12h(conflicts[0].time)}
                  </div>
                )}
                {items.length === 0 ? (
                  <p className="text-sm text-muted py-6 text-center">No events, classes, or birthdays on this day.</p>
                ) : (
                  <div className="divide-y divide-line">
                    {items.map((it) => (
                      <div
                        key={it.id}
                        onClick={() => it.kind === 'event' && setSelectedEvent(it.event)}
                        className={`py-3 flex items-start gap-3 ${it.kind === 'event' ? 'cursor-pointer hover:bg-bg/50 px-2 -mx-2 rounded-xl transition' : ''}`}
                      >
                        <div className="w-16 text-xs text-muted font-medium pt-0.5 shrink-0">{it.time}</div>
                        <div className="w-1 self-stretch rounded-full shrink-0" style={{ backgroundColor: it.color }} />
                        <div className="flex-1 min-w-0">
                          <div className="text-sm font-medium text-ink flex items-center gap-1.5">
                            {it.title}
                            {it.kind === 'event' && it.event.visibility === 'private' && <Lock className="w-3 h-3 text-faint" />}
                          </div>
                          {it.kind === 'event' && it.location && (
                            <div className="text-xs text-muted mt-0.5 flex items-center gap-1">
                              <MapPin className="w-3 h-3" /> {it.location}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Panel>
            );
          })()}

          {/* AGENDA VIEW */}
          {view === 'agenda' && (
            <Panel className="divide-y divide-line">
              {agendaDates.map((d) => {
                const items = getItemsForDate(d);
                if (items.length === 0) return null;
                return (
                  <div key={d} className="p-4 flex flex-col sm:flex-row gap-3">
                    <div className="sm:w-32 shrink-0">
                      <div className="text-xs font-semibold text-ink">{formatDateShort(d, today)}</div>
                      <div className="text-[11px] text-faint">{d}</div>
                    </div>
                    <div className="flex-1 space-y-2">
                      {items.map((it) => (
                        <div
                          key={it.id}
                          onClick={() => it.kind === 'event' && setSelectedEvent(it.event)}
                          className={`flex items-center justify-between gap-2 text-xs ${it.kind === 'event' ? 'cursor-pointer hover:text-accent' : ''}`}
                        >
                          <span className="flex items-center gap-2 text-ink truncate">
                            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: it.color }} />
                            {it.title}
                          </span>
                          <span className="text-muted shrink-0">{it.time}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </Panel>
          )}
        </div>

        {/* Customizable Widget Rail */}
        {showWidgets && (
          <aside className="xl:col-span-3 space-y-3">
            <div className="flex items-center justify-between px-1">
              <span className="text-[11px] font-medium uppercase tracking-wider text-muted">Widgets</span>
              <button onClick={() => setWidgetEditorOpen(true)} className="text-[11px] font-medium text-accent hover:underline">
                Customize
              </button>
            </div>
            {sortedWidgets.filter((w) => w.enabled).map((w) => renderWidget(w))}
          </aside>
        )}
      </div>

      {/* Event Detail Modal (with RSVP) */}
      {selectedEvent && (() => {
        const proj = getEventDisplayForViewer(selectedEvent, viewer, data.family);
        const canEdit = selectedEvent.createdByMemberId === viewer.id || viewer.role === 'admin';
        const myRsvp = selectedEvent.rsvp[viewer.id] || 'pending';
        return (
          <Modal
            open
            onClose={() => setSelectedEvent(null)}
            title={proj.title}
            subtitle={`${formatDateShort(selectedEvent.date, today)} · ${selectedEvent.allDay ? 'All day' : `${formatTime12h(selectedEvent.startTime)} – ${formatTime12h(selectedEvent.endTime)}`}`}
          >
            <div className="space-y-4">
              <div className="flex flex-wrap gap-1.5">
                <Pill tone="accent">{selectedEvent.category}</Pill>
                <Pill>{selectedEvent.visibility.replace('_', ' ')}</Pill>
                {selectedEvent.recurrence !== 'none' && (
                  <Pill><Repeat className="w-3 h-3" /> {selectedEvent.recurrence}</Pill>
                )}
              </div>
              {!proj.redacted && proj.location && (
                <div className="flex items-center gap-2 text-xs text-muted">
                  <MapPin className="w-4 h-4" /> {proj.location}
                </div>
              )}
              {!proj.redacted && proj.description && (
                <p className="text-sm text-ink leading-relaxed">{proj.description}</p>
              )}

              {!proj.redacted && (
                <div className="space-y-2 pt-2 border-t border-line">
                  <span className="text-[11px] uppercase tracking-wider text-muted font-medium">Your RSVP</span>
                  <div className="flex gap-2">
                    {(['going', 'maybe', 'declined'] as RSVPStatus[]).map((r) => (
                      <button
                        key={r}
                        onClick={() => handleRSVP(selectedEvent.id, r)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-medium capitalize border transition ${
                          myRsvp === r ? 'bg-accent text-accent-text border-accent' : 'bg-surface border-line text-muted hover:text-ink'
                        }`}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {canEdit && (
                <div className="flex justify-end gap-2 pt-3 border-t border-line">
                  <button onClick={() => handleDelete(selectedEvent.id)} className="px-3 py-1.5 rounded-xl text-xs font-medium text-danger hover:bg-danger-soft inline-flex items-center gap-1">
                    <Trash2 className="w-3.5 h-3.5" /> Delete
                  </button>
                  <button onClick={() => openEdit(selectedEvent)} className={btnSecondary}>
                    <Edit3 className="w-3.5 h-3.5" /> Edit
                  </button>
                </div>
              )}
            </div>
          </Modal>
        );
      })()}

      {/* Create / Edit Event Modal */}
      <Modal
        open={eventModalOpen}
        onClose={() => setEventModalOpen(false)}
        title={editing ? 'Edit event' : 'New calendar event'}
      >
        <form onSubmit={handleSave} className="space-y-3.5">
          {formError && <div className="px-3 py-2 rounded-xl bg-danger-soft text-danger text-xs">{formError}</div>}
          <div>
            <Label>Title</Label>
            <input className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g., Sunday family dinner" required />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <Label>Date</Label>
              <input type="date" className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} required />
            </div>
            {!allDay && (
              <>
                <div>
                  <Label>Start</Label>
                  <input type="time" className={inputCls} value={startTime} onChange={(e) => setStartTime(e.target.value)} required />
                </div>
                <div>
                  <Label>End</Label>
                  <input type="time" className={inputCls} value={endTime} onChange={(e) => setEndTime(e.target.value)} required />
                </div>
              </>
            )}
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-muted cursor-pointer">
            <input type="checkbox" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} className="accent-accent" />
            All-day event
          </label>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <Label>Category</Label>
              <select className={inputCls} value={category} onChange={(e) => setCategory(e.target.value as any)}>
                {['family', 'personal', 'school', 'work', 'medical', 'trip', 'errand', 'birthday', 'anniversary'].map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <Label>Visibility</Label>
              <select className={inputCls} value={visibility} onChange={(e) => setVisibility(e.target.value as EventVisibility)}>
                <option value="family">Visible to entire family</option>
                <option value="selected">Selected members only</option>
                <option value="busy_only">Busy-only (hide details)</option>
                <option value="private">Private (only you)</option>
              </select>
            </div>
          </div>

          {visibility === 'selected' && (
            <div>
              <Label>Share with</Label>
              <div className="flex flex-wrap gap-1.5">
                {data.members.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() =>
                      setVisibleToIds((prev) => prev.includes(m.id) ? prev.filter((x) => x !== m.id) : [...prev, m.id])
                    }
                    className={`px-2.5 py-1 rounded-full text-xs border ${
                      visibleToIds.includes(m.id) ? 'bg-accent-soft text-accent border-accent/40' : 'border-line text-muted'
                    }`}
                  >
                    {m.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <Label>Repeat</Label>
              <select className={inputCls} value={recurrence} onChange={(e) => setRecurrence(e.target.value as RecurrenceRule)}>
                <option value="none">Does not repeat</option>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
                <option value="yearly">Yearly</option>
              </select>
            </div>
            <div>
              <Label>Location</Label>
              <input className={inputCls} value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Optional" />
            </div>
          </div>
          <div>
            <Label>Invite members</Label>
            <div className="flex flex-wrap gap-1.5">
              {data.members.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() =>
                    setParticipantIds((prev) => prev.includes(m.id) ? prev.filter((x) => x !== m.id) : [...prev, m.id])
                  }
                  className={`px-2.5 py-1 rounded-full text-xs border ${
                    participantIds.includes(m.id) ? 'bg-accent-soft text-accent border-accent/40' : 'border-line text-muted'
                  }`}
                >
                  {m.name}
                </button>
              ))}
            </div>
          </div>
          <div>
            <Label>Notes</Label>
            <textarea rows={2} className={inputCls} value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setEventModalOpen(false)} className={btnSecondary}>Cancel</button>
            <button type="submit" className={btnPrimary}>{editing ? 'Save' : 'Create Event'}</button>
          </div>
        </form>
      </Modal>

      {/* Widget Customization Modal */}
      <Modal
        open={widgetEditorOpen}
        onClose={() => setWidgetEditorOpen(false)}
        title="Customize widgets"
        subtitle="Choose and reorder the contextual widgets shown beside your calendar. (Native iOS/Android home-screen widgets require a native wrapper.)"
      >
        <div className="space-y-2">
          {sortedWidgets.map((w, idx) => (
            <div key={w.id} className="flex items-center justify-between px-3 py-2.5 rounded-xl border border-line bg-bg/50">
              <label className="flex items-center gap-2.5 text-sm text-ink cursor-pointer">
                <input type="checkbox" checked={w.enabled} onChange={() => toggleWidget(w.id)} className="accent-accent" />
                {w.label}
              </label>
              <div className="flex gap-1">
                <button onClick={() => moveWidget(w.id, -1)} disabled={idx === 0} className="p-1 text-muted hover:text-ink disabled:opacity-30">
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button onClick={() => moveWidget(w.id, 1)} disabled={idx === sortedWidgets.length - 1} className="p-1 text-muted hover:text-ink disabled:opacity-30">
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </Modal>
    </div>
  );
};

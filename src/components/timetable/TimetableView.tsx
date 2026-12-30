import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Calendar as CalIcon,
  CheckCircle2,
  Circle,
  Copy,
  Edit3,
  List,
  MapPin,
  Plus,
  Trash2,
  User,
} from 'lucide-react';
import type { AcademicItem, FamilyMember, FamilyWorkspace, TimetableSlot } from '../../types';
import { formatDateShort, formatTime12h, generateId, getTodayStr } from '../../utils/helpers';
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

interface TimetableViewProps {
  data: FamilyWorkspace;
  viewer: FamilyMember;
  onUpdate: (updater: (prev: FamilyWorkspace) => FamilyWorkspace) => void;
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

// Display Monday -> Sunday conventionally
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];
const DAY_FULL: Record<number, string> = {
  0: 'Sunday',
  1: 'Monday',
  2: 'Tuesday',
  3: 'Wednesday',
  4: 'Thursday',
  5: 'Friday',
  6: 'Saturday',
};
const DAY_SHORT: Record<number, string> = {
  0: 'Sun',
  1: 'Mon',
  2: 'Tue',
  3: 'Wed',
  4: 'Thu',
  5: 'Fri',
  6: 'Sat',
};

const HOURS = Array.from({ length: 17 }, (_, i) => i + 6); // 06:00 to 22:00
const SLOT_TYPES: TimetableSlot['type'][] = [
  'college',
  'school',
  'mathematics',
  'laboratory',
  'work',
  'coaching',
  'tuition',
  'gym',
  'sports',
  'appointment',
  'custom',
];

function getTypeStyle(type: TimetableSlot['type']): { bg: string; border: string; label: string } {
  switch (type) {
    case 'mathematics':
    case 'school':
    case 'college':
      return { bg: 'bg-blueaccent-soft', border: 'border-blueaccent/40', label: type };
    case 'laboratory':
    case 'work':
      return { bg: 'bg-accent-soft', border: 'border-accent/40', label: type };
    case 'coaching':
    case 'tuition':
    case 'appointment':
      return { bg: 'bg-amberaccent-soft', border: 'border-amberaccent/40', label: type };
    case 'gym':
    case 'sports':
      return { bg: 'bg-subtle', border: 'border-line', label: type };
    default:
      return { bg: 'bg-surface', border: 'border-line', label: type };
  }
}

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

function detectDayOverlaps(slots: TimetableSlot[]): Set<string> {
  const overlapping = new Set<string>();
  const byDay: Record<number, TimetableSlot[]> = {};
  slots.forEach((s) => {
    byDay[s.dayOfWeek] = byDay[s.dayOfWeek] || [];
    byDay[s.dayOfWeek].push(s);
  });
  Object.values(byDay).forEach((daySlots) => {
    const sorted = [...daySlots].sort((a, b) => a.startTime.localeCompare(b.startTime));
    for (let i = 0; i < sorted.length; i++) {
      for (let j = i + 1; j < sorted.length; j++) {
        if (toMinutes(sorted[i].startTime) < toMinutes(sorted[j].endTime) && toMinutes(sorted[j].startTime) < toMinutes(sorted[i].endTime)) {
          overlapping.add(sorted[i].id);
          overlapping.add(sorted[j].id);
        }
      }
    }
  });
  return overlapping;
}

export const TimetableView: React.FC<TimetableViewProps> = ({ data, viewer, onUpdate, onToast }) => {
  const today = getTodayStr();
  const todayDow = new Date().getDay();

  const [viewMode, setViewMode] = useState<'grid' | 'day' | 'list'>('grid');
  const [selectedDay, setSelectedDay] = useState<number>(todayDow);
  const [selectedMemberId, setSelectedMemberId] = useState<string>(viewer.id);
  const [showPlanner, setShowPlanner] = useState<boolean>(true);

  // Drag state
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);

  // Modals
  const [detailSlot, setDetailSlot] = useState<TimetableSlot | null>(null);
  const [slotModal, setSlotModal] = useState(false);
  const [editingSlot, setEditingSlot] = useState<TimetableSlot | null>(null);
  const [copyModal, setCopyModal] = useState(false);
  const [acModal, setAcModal] = useState(false);

  // Create / Edit Slot fields
  const [sTitle, setSTitle] = useState('');
  const [sDays, setSDays] = useState<number[]>([1]);
  const [sStart, setSStart] = useState('09:00');
  const [sEnd, setSEnd] = useState('10:00');
  const [sType, setSType] = useState<TimetableSlot['type']>('college');
  const [sLocation, setSLocation] = useState('');
  const [sInstructor, setSInstructor] = useState('');
  const [sNotes, setSNotes] = useState('');
  const [sRecurrence, setSRecurrence] = useState<'weekly' | 'biweekly' | 'once'>('weekly');
  const [sVisible, setSVisible] = useState(true);

  // Copy Day fields
  const [copyFromDay, setCopyFromDay] = useState<number>(1);
  const [copyToDays, setCopyToDays] = useState<number[]>([2, 3]);

  // Academic planner fields
  const [aType, setAType] = useState<AcademicItem['type']>('exam');
  const [aSubject, setASubject] = useState('');
  const [aTitle, setATitle] = useState('');
  const [aDate, setADate] = useState(today);
  const [aTime, setATime] = useState('09:30');

  const viewableMembers = useMemo(
    () =>
      data.members.filter(
        (m) =>
          m.id === viewer.id ||
          viewer.role === 'admin' ||
          (viewer.role === 'adult' && (m.role !== 'child' || data.family.permissions.parentsCanViewChildTimetable)) ||
          data.timetables.some((t) => t.memberId === m.id && t.visibleToFamily)
      ),
    [data.members, data.timetables, data.family.permissions.parentsCanViewChildTimetable, viewer]
  );

  const activeMember = data.members.find((m) => m.id === selectedMemberId) || viewer;

  const canEditSelected =
    selectedMemberId === viewer.id ||
    viewer.role === 'admin' ||
    (viewer.role === 'adult' && activeMember.role === 'child');

  const memberSlots = useMemo(
    () =>
      data.timetables
        .filter(
          (t) =>
            t.memberId === selectedMemberId &&
            (t.memberId === viewer.id || t.visibleToFamily || viewer.role === 'admin')
        )
        .sort((a, b) => a.startTime.localeCompare(b.startTime)),
    [data.timetables, selectedMemberId, viewer]
  );

  const overlapIds = useMemo(() => detectDayOverlaps(memberSlots), [memberSlots]);

  const academics = useMemo(
    () =>
      data.academics
        .filter((a) => a.memberId === selectedMemberId || viewer.role === 'admin')
        .sort((a, b) => a.date.localeCompare(b.date)),
    [data.academics, selectedMemberId, viewer.role]
  );

  const openCreate = (day = 1, hour = 9) => {
    if (!canEditSelected) return onToast(`You have view-only access to ${activeMember.name}'s timetable.`, 'info');
    setEditingSlot(null);
    setSTitle('');
    setSDays([day]);
    setSStart(`${String(hour).padStart(2, '0')}:00`);
    setSEnd(`${String(Math.min(23, hour + 1)).padStart(2, '0')}:00`);
    setSType('college');
    setSLocation('');
    setSInstructor('');
    setSNotes('');
    setSRecurrence('weekly');
    setSVisible(true);
    setSlotModal(true);
  };

  const openEdit = (slot: TimetableSlot) => {
    setDetailSlot(null);
    setEditingSlot(slot);
    setSTitle(slot.title);
    setSDays([slot.dayOfWeek]);
    setSStart(slot.startTime);
    setSEnd(slot.endTime);
    setSType(slot.type);
    setSLocation(slot.location || '');
    setSInstructor(slot.instructor || '');
    setSNotes(slot.notes || '');
    setSRecurrence(slot.recurrence || 'weekly');
    setSVisible(slot.visibleToFamily);
    setSlotModal(true);
  };

  const handleSaveSlot = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sTitle.trim()) return onToast('Enter a subject or activity name.', 'error');
    if (sEnd <= sStart) return onToast('End time must be after start time.', 'error');
    if (sDays.length === 0) return onToast('Select at least one day.', 'error');

    if (editingSlot) {
      const updatedPrimary: TimetableSlot = {
        ...editingSlot,
        dayOfWeek: sDays[0],
        startTime: sStart,
        endTime: sEnd,
        title: sTitle.trim(),
        type: sType,
        location: sLocation.trim() || undefined,
        instructor: sInstructor.trim() || undefined,
        notes: sNotes.trim() || undefined,
        recurrence: sRecurrence,
        visibleToFamily: sVisible,
      };
      // If user selected extra days while editing, create matching entries there too
      const extraSlots: TimetableSlot[] = sDays.slice(1).map((dow) => ({
        ...updatedPrimary,
        id: generateId('tt'),
        dayOfWeek: dow,
      }));
      onUpdate((prev) => ({
        ...prev,
        timetables: [
          ...prev.timetables.map((x) => (x.id === editingSlot.id ? updatedPrimary : x)),
          ...extraSlots,
        ],
      }));
      onToast(
        extraSlots.length ? `Updated slot & applied to ${extraSlots.length} extra day(s).` : 'Timetable entry updated.',
        'success'
      );
    } else {
      const created: TimetableSlot[] = sDays.map((dow) => ({
        id: generateId('tt'),
        familyId: data.family.id,
        memberId: selectedMemberId,
        dayOfWeek: dow,
        startTime: sStart,
        endTime: sEnd,
        title: sTitle.trim(),
        type: sType,
        location: sLocation.trim() || undefined,
        instructor: sInstructor.trim() || undefined,
        notes: sNotes.trim() || undefined,
        recurrence: sRecurrence,
        visibleToFamily: sVisible,
      }));
      onUpdate((prev) => ({ ...prev, timetables: [...prev.timetables, ...created] }));
      onToast(`Added ${created.length} entr${created.length > 1 ? 'ies' : 'y'} to ${activeMember.name}'s timetable.`, 'success');
    }
    setSlotModal(false);
  };

  const handleDeleteSlot = (slotId: string) => {
    onUpdate((prev) => ({ ...prev, timetables: prev.timetables.filter((x) => x.id !== slotId) }));
    setDetailSlot(null);
    onToast('Timetable entry removed.', 'info');
  };

  const handleCopyDay = (e: React.FormEvent) => {
    e.preventDefault();
    const sourceSlots = memberSlots.filter((s) => s.dayOfWeek === copyFromDay);
    if (sourceSlots.length === 0) {
      return onToast(`No entries on ${DAY_FULL[copyFromDay]} to copy.`, 'info');
    }
    const targetDays = copyToDays.filter((d) => d !== copyFromDay);
    if (targetDays.length === 0) return onToast('Select at least one destination day.', 'error');

    const clones: TimetableSlot[] = [];
    targetDays.forEach((dow) => {
      sourceSlots.forEach((src) => {
        clones.push({ ...src, id: generateId('tt'), dayOfWeek: dow });
      });
    });
    onUpdate((prev) => ({ ...prev, timetables: [...prev.timetables, ...clones] }));
    setCopyModal(false);
    onToast(`Copied ${sourceSlots.length} slot(s) to ${targetDays.map((d) => DAY_SHORT[d]).join(', ')}.`, 'success');
  };

  const handleDropOnCell = (targetDay: number, targetHour: number) => {
    setDropTarget(null);
    if (!draggingId || !canEditSelected) return;
    const slot = memberSlots.find((s) => s.id === draggingId);
    setDraggingId(null);
    if (!slot) return;

    const durationMin = Math.max(30, toMinutes(slot.endTime) - toMinutes(slot.startTime));
    const newStartMin = targetHour * 60;
    const newEndMin = Math.min(23 * 60 + 59, newStartMin + durationMin);
    const fmt = (mins: number) => `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;

    onUpdate((prev) => ({
      ...prev,
      timetables: prev.timetables.map((s) =>
        s.id === slot.id ? { ...s, dayOfWeek: targetDay, startTime: fmt(newStartMin), endTime: fmt(newEndMin) } : s
      ),
    }));
    onToast(`Moved "${slot.title}" to ${DAY_SHORT[targetDay]} at ${formatTime12h(fmt(newStartMin))}.`, 'success');
  };

  const handleAddAcademic = (e: React.FormEvent) => {
    e.preventDefault();
    if (!aTitle.trim() || !aSubject.trim()) return;
    const item: AcademicItem = {
      id: generateId('ac'),
      familyId: data.family.id,
      memberId: selectedMemberId,
      type: aType,
      subject: aSubject.trim(),
      title: aTitle.trim(),
      date: aDate,
      time: aTime || undefined,
      completed: false,
      createdAt: new Date().toISOString(),
    };
    onUpdate((prev) => ({
      ...prev,
      academics: [...prev.academics, item],
      events: [
        ...prev.events,
        {
          id: generateId('ev'),
          familyId: data.family.id,
          title: `${aSubject.trim()}: ${aTitle.trim()}`,
          date: aDate,
          startTime: aTime || '09:00',
          endTime: '10:30',
          category: 'school',
          visibility: 'family',
          visibleToMemberIds: [],
          participantMemberIds: [selectedMemberId],
          rsvp: { [selectedMemberId]: 'going' },
          recurrence: 'none',
          reminderMinutes: 1440,
          createdByMemberId: viewer.id,
          createdAt: new Date().toISOString(),
        },
      ],
    }));
    setASubject('');
    setATitle('');
    setAcModal(false);
    onToast('Added deadline & synced to Calendar.', 'success');
  };

  const toggleDayInForm = (dow: number) => {
    setSDays((prev) => (prev.includes(dow) ? prev.filter((x) => x !== dow) : [...prev, dow]));
  };

  const toggleCopyTarget = (dow: number) => {
    setCopyToDays((prev) => (prev.includes(dow) ? prev.filter((x) => x !== dow) : [...prev, dow]));
  };

  return (
    <div className="space-y-4 animate-subtle">
      {/* Header */}
      <SectionTitle
        title="Weekly Timetable"
        subtitle="Structured schedule grid across the week, integrated with your family calendar and academic planner."
        action={
          <div className="flex items-center gap-2 flex-wrap">
            <div className="inline-flex rounded-xl bg-subtle p-0.5 border border-line/60">
              {([
                ['grid', 'Weekly', <CalIcon className="w-3.5 h-3.5" />],
                ['day', 'Daily', <User className="w-3.5 h-3.5" />],
                ['list', 'List', <List className="w-3.5 h-3.5" />],
              ] as const).map(([m, label, icon]) => (
                <button
                  key={m}
                  onClick={() => setViewMode(m)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium transition ${
                    viewMode === m ? 'bg-surface text-ink shadow-xs' : 'text-muted hover:text-ink'
                  }`}
                >
                  {icon} {label}
                </button>
              ))}
            </div>
            {canEditSelected && (
              <>
                <button onClick={() => setCopyModal(true)} className={btnSecondary}>
                  <Copy className="w-3.5 h-3.5" /> Copy Day
                </button>
                <button onClick={() => openCreate(todayDow, 9)} className={btnPrimary}>
                  <Plus className="w-4 h-4" /> Add Entry
                </button>
              </>
            )}
          </div>
        }
      />

      {/* Family Member Selector Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {viewableMembers.map((m) => {
            const active = m.id === selectedMemberId;
            return (
              <button
                key={m.id}
                onClick={() => setSelectedMemberId(m.id)}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium border whitespace-nowrap transition ${
                  active
                    ? 'bg-accent-soft text-accent border-accent/40'
                    : 'bg-surface text-muted border-line hover:text-ink'
                }`}
              >
                <AvatarDot initials={m.initials} color={m.color} size="xs" />
                <span>{m.name}</span>
              </button>
            );
          })}
        </div>

        <button
          onClick={() => setShowPlanner(!showPlanner)}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-accent hover:underline"
        >
          <BookOpen className="w-3.5 h-3.5" />
          {showPlanner ? 'Hide Academic Planner' : `Academic Planner (${academics.length})`}
        </button>
      </div>

      {/* Overlap Warning Banner */}
      {overlapIds.size > 0 && (
        <div className="px-3.5 py-2.5 rounded-xl bg-amberaccent-soft border border-amberaccent/20 text-amberaccent text-xs font-medium flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          {overlapIds.size} timetable entries overlap for {activeMember.name}. Overlapping blocks are highlighted below.
        </div>
      )}

      {/* Main Layout: Grid + Optional Academic Planner Panel */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        <div className={showPlanner ? 'xl:col-span-9' : 'xl:col-span-12'}>
          {/* WEEKLY GRID VIEW (Default) */}
          {viewMode === 'grid' && (
            <Panel className="overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[780px] border-collapse table-fixed">
                  <thead>
                    <tr className="bg-bg/80 border-b border-line">
                      <th className="w-[72px] sticky left-0 z-20 bg-bg/95 backdrop-blur-sm py-2.5 px-2 text-[11px] font-medium text-muted text-right border-r border-line">
                        Time
                      </th>
                      {WEEK_ORDER.map((dow) => {
                        const isToday = dow === todayDow;
                        return (
                          <th
                            key={dow}
                            className={`py-2.5 px-2 text-xs font-semibold border-r last:border-r-0 border-line ${
                              isToday ? 'text-accent bg-accent-soft/40' : 'text-ink'
                            }`}
                          >
                            <span className="hidden sm:inline">{DAY_FULL[dow]}</span>
                            <span className="sm:hidden">{DAY_SHORT[dow]}</span>
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody>
                    {HOURS.map((hour) => {
                      const hourLabel = formatTime12h(`${String(hour).padStart(2, '0')}:00`);
                      return (
                        <tr key={hour} className="border-b last:border-b-0 border-line">
                          <td className="sticky left-0 z-10 bg-surface/95 backdrop-blur-sm px-2 py-2 text-[11px] text-faint font-medium text-right align-top border-r border-line select-none">
                            {hourLabel}
                          </td>
                          {WEEK_ORDER.map((dow) => {
                            const cellKey = `${dow}-${hour}`;
                            const cellSlots = memberSlots.filter((s) => {
                              const startH = Number(s.startTime.split(':')[0]);
                              const endM = toMinutes(s.endTime);
                              return startH === hour || (startH < hour && endM > hour * 60 && startH === hour);
                            });
                            const activeSpanSlots = memberSlots.filter((s) => {
                              const sMin = toMinutes(s.startTime);
                              const eMin = toMinutes(s.endTime);
                              return s.dayOfWeek === dow && sMin < (hour + 1) * 60 && eMin > hour * 60;
                            });
                            const startingHere = activeSpanSlots.filter(
                              (s) => Math.floor(toMinutes(s.startTime) / 60) === hour
                            );
                            const isContinuation = activeSpanSlots.length > 0 && startingHere.length === 0;
                            const isDrop = dropTarget === cellKey;
                            void cellSlots;

                            return (
                              <td
                                key={cellKey}
                                onDragOver={(e) => {
                                  if (canEditSelected && draggingId) {
                                    e.preventDefault();
                                    setDropTarget(cellKey);
                                  }
                                }}
                                onDragLeave={() => dropTarget === cellKey && setDropTarget(null)}
                                onDrop={(e) => {
                                  e.preventDefault();
                                  handleDropOnCell(dow, hour);
                                }}
                                onClick={() => {
                                  if (startingHere.length === 0 && !isContinuation && canEditSelected) {
                                    openCreate(dow, hour);
                                  }
                                }}
                                className={`h-[54px] p-1 align-top border-r last:border-r-0 border-line transition-colors ${
                                  isDrop
                                    ? 'bg-accent-soft/70 ring-1 ring-inset ring-accent'
                                    : isContinuation
                                    ? 'bg-bg/35'
                                    : dow === todayDow
                                    ? 'bg-accent-soft/10 hover:bg-subtle/40 cursor-pointer'
                                    : 'hover:bg-subtle/40 cursor-pointer'
                                }`}
                              >
                                <div className="space-y-1">
                                  {startingHere.map((slot) => {
                                    const st = getTypeStyle(slot.type);
                                    const hasOverlap = overlapIds.has(slot.id);
                                    const durationHrs = Math.max(
                                      1,
                                      (toMinutes(slot.endTime) - toMinutes(slot.startTime)) / 60
                                    );
                                    return (
                                      <button
                                        key={slot.id}
                                        type="button"
                                        draggable={canEditSelected}
                                        onDragStart={() => setDraggingId(slot.id)}
                                        onDragEnd={() => {
                                          setDraggingId(null);
                                          setDropTarget(null);
                                        }}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setDetailSlot(slot);
                                        }}
                                        className={`w-full text-left px-2 py-1.5 rounded-lg border text-[11px] leading-tight transition hover:brightness-95 ${
                                          hasOverlap
                                            ? 'bg-amberaccent-soft border-amberaccent/60'
                                            : `${st.bg} ${st.border}`
                                        }`}
                                        style={{ minHeight: durationHrs > 1 ? `${Math.min(180, Math.round(durationHrs * 46))}px` : undefined }}
                                      >
                                        <div className="font-semibold text-ink truncate flex items-center gap-1">
                                          {hasOverlap && <AlertTriangle className="w-3 h-3 text-amberaccent shrink-0" />}
                                          <span className="truncate">{slot.title}</span>
                                        </div>
                                        <div className="text-[10px] text-muted truncate mt-0.5">
                                          {formatTime12h(slot.startTime)}–{formatTime12h(slot.endTime)}
                                        </div>
                                        {slot.location && (
                                          <div className="text-[10px] text-faint truncate">{slot.location}</div>
                                        )}
                                      </button>
                                    );
                                  })}
                                  {isContinuation && startingHere.length === 0 && (
                                    <div className="h-full px-1.5 py-1 text-[10px] text-faint truncate opacity-75">
                                      ↳ {activeSpanSlots[0].title}
                                    </div>
                                  )}
                                </div>
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="px-4 py-2.5 border-t border-line bg-bg/50 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted">
                <span>Click an empty cell to add · Click an entry to edit · Drag entries to reschedule</span>
                <div className="flex items-center gap-3">
                  <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-blueaccent" /> Academics</span>
                  <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-accent" /> Work / Lab</span>
                  <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-amberaccent" /> Coaching / Appt</span>
                </div>
              </div>
            </Panel>
          )}

          {/* DAILY VIEW (Compact & Mobile-friendly) */}
          {viewMode === 'day' && (
            <div className="space-y-3">
              <div className="flex gap-1.5 overflow-x-auto pb-1">
                {WEEK_ORDER.map((dow) => (
                  <button
                    key={dow}
                    onClick={() => setSelectedDay(dow)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-medium border whitespace-nowrap ${
                      selectedDay === dow ? 'bg-ink text-bg border-ink' : 'bg-surface border-line text-muted'
                    }`}
                  >
                    {DAY_SHORT[dow]}
                  </button>
                ))}
              </div>
              <Panel className="divide-y divide-line">
                <div className="px-4 py-3 flex items-center justify-between">
                  <span className="text-sm font-semibold text-ink">{DAY_FULL[selectedDay]} · {activeMember.name}</span>
                  {canEditSelected && (
                    <button onClick={() => openCreate(selectedDay, 9)} className="text-xs font-medium text-accent hover:underline">
                      + Add entry
                    </button>
                  )}
                </div>
                {memberSlots.filter((s) => s.dayOfWeek === selectedDay).length === 0 ? (
                  <div className="p-6 text-center text-xs text-muted">No classes or activities scheduled for {DAY_FULL[selectedDay]}.</div>
                ) : (
                  memberSlots
                    .filter((s) => s.dayOfWeek === selectedDay)
                    .map((slot) => {
                      const st = getTypeStyle(slot.type);
                      return (
                        <div
                          key={slot.id}
                          onClick={() => setDetailSlot(slot)}
                          className="p-4 flex items-start gap-3 cursor-pointer hover:bg-bg/40 transition"
                        >
                          <div className="w-24 text-xs text-muted shrink-0 pt-0.5">
                            {formatTime12h(slot.startTime)}<br />{formatTime12h(slot.endTime)}
                          </div>
                          <div className={`flex-1 rounded-xl border px-3 py-2 ${st.bg} ${st.border}`}>
                            <div className="text-sm font-medium text-ink flex items-center gap-1.5">
                              {overlapIds.has(slot.id) && <AlertTriangle className="w-3.5 h-3.5 text-amberaccent" />}
                              {slot.title}
                            </div>
                            <div className="text-xs text-muted mt-0.5">
                              {[slot.type, slot.location, slot.instructor].filter(Boolean).join(' · ')}
                            </div>
                          </div>
                        </div>
                      );
                    })
                )}
              </Panel>
            </div>
          )}

          {/* LIST VIEW */}
          {viewMode === 'list' && (
            memberSlots.length === 0 ? (
              <EmptyState
                icon={<CalIcon className="w-5 h-5" />}
                title="Empty timetable"
                description="Click any cell in the Weekly Grid or Add Entry to build this schedule."
                actionLabel={canEditSelected ? 'Add Entry' : undefined}
                onAction={() => openCreate(1, 9)}
              />
            ) : (
              <Panel className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-line bg-bg/70 text-left text-[11px] text-muted uppercase tracking-wider">
                      <th className="py-2.5 px-4 font-medium">Day</th>
                      <th className="py-2.5 px-4 font-medium">Time</th>
                      <th className="py-2.5 px-4 font-medium">Activity</th>
                      <th className="py-2.5 px-4 font-medium">Category</th>
                      <th className="py-2.5 px-4 font-medium">Location</th>
                      <th className="py-2.5 px-4 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {[...memberSlots]
                      .sort((a, b) => WEEK_ORDER.indexOf(a.dayOfWeek) - WEEK_ORDER.indexOf(b.dayOfWeek) || a.startTime.localeCompare(b.startTime))
                      .map((s) => (
                        <tr key={s.id} className="hover:bg-bg/40">
                          <td className="py-2.5 px-4 font-medium text-ink">{DAY_FULL[s.dayOfWeek]}</td>
                          <td className="py-2.5 px-4 text-muted whitespace-nowrap">
                            {formatTime12h(s.startTime)} – {formatTime12h(s.endTime)}
                          </td>
                          <td className="py-2.5 px-4 text-ink font-medium">
                            {s.title}
                            {overlapIds.has(s.id) && <Pill tone="amber" className="ml-2">Overlap</Pill>}
                          </td>
                          <td className="py-2.5 px-4"><Pill>{s.type}</Pill></td>
                          <td className="py-2.5 px-4 text-muted">{s.location || '—'}</td>
                          <td className="py-2.5 px-4 text-right">
                            <button onClick={() => setDetailSlot(s)} className="text-accent font-medium hover:underline">
                              Details
                            </button>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </Panel>
            )
          )}
        </div>

        {/* Integrated School & College Planner Panel */}
        {showPlanner && (
          <aside className="xl:col-span-3 space-y-3">
            <Panel className="p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold text-ink uppercase tracking-wider">Academic Planner</h2>
                {canEditSelected && (
                  <button onClick={() => setAcModal(true)} className="text-[11px] font-medium text-accent hover:underline">
                    + Add
                  </button>
                )}
              </div>
              {academics.length === 0 ? (
                <p className="text-xs text-muted py-2">No upcoming exams, assignments, or PTMs.</p>
              ) : (
                <div className="divide-y divide-line">
                  {academics.map((a) => (
                    <div key={a.id} className="py-2.5 flex items-start gap-2.5 text-xs">
                      <button
                        onClick={() =>
                          onUpdate((prev) => ({
                            ...prev,
                            academics: prev.academics.map((x) => (x.id === a.id ? { ...x, completed: !x.completed } : x)),
                          }))
                        }
                        className="mt-0.5 text-faint hover:text-accent shrink-0"
                      >
                        {a.completed ? <CheckCircle2 className="w-4 h-4 text-accent" /> : <Circle className="w-4 h-4" />}
                      </button>
                      <div className="flex-1 min-w-0">
                        <div className={`font-medium truncate ${a.completed ? 'line-through text-muted' : 'text-ink'}`}>{a.title}</div>
                        <div className="text-[11px] text-muted mt-0.5">
                          {a.subject} · {formatDateShort(a.date, today)}
                        </div>
                      </div>
                      <Pill tone={a.type === 'exam' ? 'danger' : a.type === 'ptm' ? 'amber' : 'blue'}>{a.type}</Pill>
                    </div>
                  ))}
                </div>
              )}
            </Panel>
          </aside>
        )}
      </div>

      {/* Entry Details Modal */}
      {detailSlot && (
        <Modal
          open
          onClose={() => setDetailSlot(null)}
          title={detailSlot.title}
          subtitle={`${DAY_FULL[detailSlot.dayOfWeek]} · ${formatTime12h(detailSlot.startTime)} – ${formatTime12h(detailSlot.endTime)}`}
        >
          <div className="space-y-3 text-xs">
            <div className="flex flex-wrap gap-1.5">
              <Pill tone="blue">{detailSlot.type}</Pill>
              <Pill>{detailSlot.recurrence || 'weekly'}</Pill>
              <Pill>{detailSlot.visibleToFamily ? 'Shared on calendar' : 'Private'}</Pill>
              {overlapIds.has(detailSlot.id) && <Pill tone="amber">Overlapping slot</Pill>}
            </div>
            {detailSlot.location && (
              <div className="flex items-center gap-2 text-muted"><MapPin className="w-3.5 h-3.5" /> {detailSlot.location}</div>
            )}
            {detailSlot.instructor && (
              <div className="text-muted">Instructor / Lead: <span className="text-ink font-medium">{detailSlot.instructor}</span></div>
            )}
            {detailSlot.notes && <p className="text-ink leading-relaxed bg-bg p-3 rounded-xl border border-line">{detailSlot.notes}</p>}
            {canEditSelected && (
              <div className="flex justify-end gap-2 pt-3 border-t border-line">
                <button onClick={() => handleDeleteSlot(detailSlot.id)} className="px-3 py-1.5 rounded-xl text-xs font-medium text-danger hover:bg-danger-soft inline-flex items-center gap-1">
                  <Trash2 className="w-3.5 h-3.5" /> Delete
                </button>
                <button onClick={() => openEdit(detailSlot)} className={btnSecondary}>
                  <Edit3 className="w-3.5 h-3.5" /> Edit
                </button>
              </div>
            )}
          </div>
        </Modal>
      )}

      {/* Create / Edit Entry Modal (Multi-day supported) */}
      <Modal
        open={slotModal}
        onClose={() => setSlotModal(false)}
        title={editingSlot ? 'Edit timetable entry' : 'Add timetable entry'}
        subtitle={`For ${activeMember.name} · Apply to one or multiple days`}
      >
        <form onSubmit={handleSaveSlot} className="space-y-3.5">
          <div>
            <Label>Subject / activity</Label>
            <input className={inputCls} value={sTitle} onChange={(e) => setSTitle(e.target.value)} placeholder="e.g., Mathematics, Laboratory, Gym" required />
          </div>
          <div>
            <Label>Days</Label>
            <div className="flex flex-wrap gap-1.5">
              {WEEK_ORDER.map((dow) => (
                <button
                  key={dow}
                  type="button"
                  onClick={() => toggleDayInForm(dow)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition ${
                    sDays.includes(dow) ? 'bg-accent text-accent-text border-accent' : 'bg-bg border-line text-muted'
                  }`}
                >
                  {DAY_SHORT[dow]}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div><Label>Start time</Label><input type="time" className={inputCls} value={sStart} onChange={(e) => setSStart(e.target.value)} required /></div>
            <div><Label>End time</Label><input type="time" className={inputCls} value={sEnd} onChange={(e) => setSEnd(e.target.value)} required /></div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <Label>Category</Label>
              <select className={inputCls} value={sType} onChange={(e) => setSType(e.target.value as any)}>
                {SLOT_TYPES.map((t) => <option key={t} value={t}>{t.charAt(0).toUpperCase() + t.slice(1)}</option>)}
              </select>
            </div>
            <div>
              <Label>Recurrence</Label>
              <select className={inputCls} value={sRecurrence} onChange={(e) => setSRecurrence(e.target.value as any)}>
                <option value="weekly">Weekly</option>
                <option value="biweekly">Biweekly</option>
                <option value="once">One-time</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div><Label>Location (optional)</Label><input className={inputCls} value={sLocation} onChange={(e) => setSLocation(e.target.value)} placeholder="Room / Campus" /></div>
            <div><Label>Instructor (optional)</Label><input className={inputCls} value={sInstructor} onChange={(e) => setSInstructor(e.target.value)} placeholder="Faculty / Coach" /></div>
          </div>
          <div><Label>Notes (optional)</Label><textarea rows={2} className={inputCls} value={sNotes} onChange={(e) => setSNotes(e.target.value)} /></div>
          <label className="inline-flex items-center gap-2 text-xs text-muted cursor-pointer">
            <input type="checkbox" checked={sVisible} onChange={(e) => setSVisible(e.target.checked)} className="accent-accent" />
            Visible on shared family calendar
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setSlotModal(false)} className={btnSecondary}>Cancel</button>
            <button type="submit" className={btnPrimary}>{editingSlot ? 'Save Changes' : 'Add Entry'}</button>
          </div>
        </form>
      </Modal>

      {/* Copy Day Modal */}
      <Modal
        open={copyModal}
        onClose={() => setCopyModal(false)}
        title="Copy a day's timetable"
        subtitle={`Duplicate ${activeMember.name}'s slots from one day to others.`}
      >
        <form onSubmit={handleCopyDay} className="space-y-4">
          <div>
            <Label>Copy from</Label>
            <select className={inputCls} value={copyFromDay} onChange={(e) => setCopyFromDay(Number(e.target.value))}>
              {WEEK_ORDER.map((d) => (
                <option key={d} value={d}>
                  {DAY_FULL[d]} ({memberSlots.filter((s) => s.dayOfWeek === d).length} entries)
                </option>
              ))}
            </select>
          </div>
          <div>
            <Label>Paste onto</Label>
            <div className="flex flex-wrap gap-1.5">
              {WEEK_ORDER.filter((d) => d !== copyFromDay).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => toggleCopyTarget(d)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border ${
                    copyToDays.includes(d) ? 'bg-accent text-accent-text border-accent' : 'bg-bg border-line text-muted'
                  }`}
                >
                  {DAY_SHORT[d]}
                </button>
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCopyModal(false)} className={btnSecondary}>Cancel</button>
            <button type="submit" className={btnPrimary}>Copy Schedule</button>
          </div>
        </form>
      </Modal>

      {/* Add Academic Deadline Modal */}
      <Modal open={acModal} onClose={() => setAcModal(false)} title="Add academic deadline">
        <form onSubmit={handleAddAcademic} className="space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <Label>Type</Label>
              <select className={inputCls} value={aType} onChange={(e) => setAType(e.target.value as any)}>
                {['exam', 'assignment', 'project', 'holiday', 'ptm', 'study'].map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div><Label>Subject</Label><input className={inputCls} value={aSubject} onChange={(e) => setASubject(e.target.value)} required /></div>
          </div>
          <div><Label>Title</Label><input className={inputCls} value={aTitle} onChange={(e) => setATitle(e.target.value)} required /></div>
          <div className="grid grid-cols-2 gap-2.5">
            <div><Label>Date</Label><input type="date" className={inputCls} value={aDate} onChange={(e) => setADate(e.target.value)} required /></div>
            <div><Label>Time</Label><input type="time" className={inputCls} value={aTime} onChange={(e) => setATime(e.target.value)} /></div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setAcModal(false)} className={btnSecondary}>Cancel</button>
            <button type="submit" className={btnPrimary}>Add & Sync</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

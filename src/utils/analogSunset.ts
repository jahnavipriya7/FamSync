import type { AnalogSunsetConfig, AnalogSunsetMemberPref } from '../types/index.ts';
import { addDays, getTodayStr } from './helpers.ts';

export const DEFAULT_ANALOG_SUNSET_STEPS = [
  { id: 'step-lights', label: 'Switch off harsh overhead lights', optional: false, reminderTime: '20:30' },
  { id: 'step-lamp', label: 'Switch to a warm bedside lamp (or optional Deepam/Diya)', optional: true, reminderTime: '20:30' },
  { id: 'step-screens', label: 'Reduce bright screen use & dim brightness', optional: false, reminderTime: '21:00' },
  { id: 'step-prep', label: 'Prepare tomorrow’s bag, clothes & tasks', optional: true, reminderTime: '21:15' },
  { id: 'step-sleep', label: 'Bedtime wind-down', optional: false, reminderTime: '22:00' },
];

export const DEFAULT_MEMBER_SUNSET_PREF: AnalogSunsetMemberPref = {
  enabled: false,
  mode: 'daily',
  startTime: '20:30',
  weekendStartTime: '21:30',
  endTime: '06:30',
  activeDays: [0, 1, 2, 3, 4, 5, 6],
  remindersEnabled: true,
  manualOverride: null,
};

export function ensureAnalogSunsetConfig(existing?: AnalogSunsetConfig): AnalogSunsetConfig {
  if (existing) return existing;
  return {
    sharedFamilyParticipation: false,
    steps: DEFAULT_ANALOG_SUNSET_STEPS,
    memberPrefs: {},
    completionsByDate: {},
  };
}

export function getMemberSunsetPref(config: AnalogSunsetConfig | undefined, memberId: string): AnalogSunsetMemberPref {
  return config?.memberPrefs?.[memberId] || DEFAULT_MEMBER_SUNSET_PREF;
}

function toMinutes(hhmm: string): number {
  const [h, m] = (hhmm || '00:00').split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

/**
 * Determine if Analog Sunset visual mode should currently be active for a member,
 * based on their local wall-clock time, weekday/weekend schedule, or manual override.
 */
export function isAnalogSunsetActive(
  pref: AnalogSunsetMemberPref,
  now = new Date()
): boolean {
  if (pref.manualOverride === 'on') return true;
  if (pref.manualOverride === 'off') return false;
  if (!pref.enabled) return false;

  const day = now.getDay(); // 0=Sun..6=Sat
  const isWeekend = day === 0 || day === 6;

  if (pref.mode === 'weekdays' && isWeekend) return false;
  if (pref.mode === 'custom' && !pref.activeDays.includes(day)) return false;

  const startStr = pref.mode === 'custom' && isWeekend ? pref.weekendStartTime : pref.startTime;
  const startMin = toMinutes(startStr);
  const endMin = toMinutes(pref.endTime);
  const curMin = now.getHours() * 60 + now.getMinutes();

  // Overnight window (e.g., 20:30 → 06:30)
  if (startMin > endMin) {
    return curMin >= startMin || curMin < endMin;
  }
  return curMin >= startMin && curMin < endMin;
}

export function getWeeklySunsetConsistency(
  config: AnalogSunsetConfig | undefined,
  memberId: string,
  todayStr = getTodayStr()
): { daysCompleted: number; totalDays: number } {
  if (!config || config.steps.length === 0) return { daysCompleted: 0, totalDays: 7 };
  let daysCompleted = 0;
  for (let i = 0; i < 7; i++) {
    const d = addDays(todayStr, -i);
    const done = config.completionsByDate[d]?.[memberId] || [];
    if (done.length > 0) daysCompleted++;
  }
  return { daysCompleted, totalDays: 7 };
}

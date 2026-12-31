import React, { useState } from 'react';
import { ArrowDown, ArrowUp, Check, Moon, Plus, Sunset, Trash2 } from 'lucide-react';
import type { AnalogSunsetMemberPref, FamilyMember, FamilyWorkspace } from '../../types';
import {
  ensureAnalogSunsetConfig,
  getMemberSunsetPref,
  getWeeklySunsetConsistency,
  isAnalogSunsetActive,
} from '../../utils/analogSunset';
import { generateId, getTodayStr } from '../../utils/helpers';
import { Label, Panel, Pill, btnSecondary, inputCls } from '../common/UIPrimitives';

interface AnalogSunsetSectionProps {
  data: FamilyWorkspace;
  viewer: FamilyMember;
  onUpdate: (updater: (prev: FamilyWorkspace) => FamilyWorkspace) => void;
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const DAY_LABELS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export const AnalogSunsetSection: React.FC<AnalogSunsetSectionProps> = ({
  data,
  viewer,
  onUpdate,
  onToast,
}) => {
  const today = getTodayStr();
  const cfg = ensureAnalogSunsetConfig(data.analogSunset);
  const pref = getMemberSunsetPref(cfg, viewer.id);
  const isActiveNow = isAnalogSunsetActive(pref);
  const todayDone = cfg.completionsByDate[today]?.[viewer.id] || [];
  const consistency = getWeeklySunsetConsistency(cfg, viewer.id, today);

  const [newStep, setNewStep] = useState('');

  const updatePref = (patch: Partial<AnalogSunsetMemberPref>) => {
    onUpdate((prev) => {
      const base = ensureAnalogSunsetConfig(prev.analogSunset);
      const cur = getMemberSunsetPref(base, viewer.id);
      return {
        ...prev,
        analogSunset: {
          ...base,
          memberPrefs: {
            ...base.memberPrefs,
            [viewer.id]: { ...cur, ...patch },
          },
        },
      };
    });
  };

  const toggleStepDone = (stepId: string) => {
    onUpdate((prev) => {
      const base = ensureAnalogSunsetConfig(prev.analogSunset);
      const dayMap = base.completionsByDate[today] || {};
      const list = dayMap[viewer.id] || [];
      const nextList = list.includes(stepId) ? list.filter((x) => x !== stepId) : [...list, stepId];
      return {
        ...prev,
        analogSunset: {
          ...base,
          completionsByDate: {
            ...base.completionsByDate,
            [today]: { ...dayMap, [viewer.id]: nextList },
          },
        },
      };
    });
  };

  const moveStep = (idx: number, dir: -1 | 1) => {
    const swap = idx + dir;
    if (swap < 0 || swap >= cfg.steps.length) return;
    const nextSteps = [...cfg.steps];
    [nextSteps[idx], nextSteps[swap]] = [nextSteps[swap], nextSteps[idx]];
    onUpdate((prev) => ({
      ...prev,
      analogSunset: { ...ensureAnalogSunsetConfig(prev.analogSunset), steps: nextSteps },
    }));
  };

  const toggleDay = (d: number) => {
    const next = pref.activeDays.includes(d)
      ? pref.activeDays.filter((x) => x !== d)
      : [...pref.activeDays, d].sort();
    updatePref({ activeDays: next });
  };

  return (
    <Panel className="p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Sunset className="w-4 h-4 text-amberaccent" />
            <h2 className="text-sm font-semibold text-ink">Analog Sunset — Evening Wind-Down</h2>
            <Pill tone={isActiveNow ? 'amber' : 'neutral'}>
              {isActiveNow ? 'Active now' : pref.enabled ? 'Scheduled' : 'Off'}
            </Pill>
          </div>
          <p className="text-xs text-muted mt-1 leading-relaxed">
            Gently shifts FamSync into a warm, amber evening palette and offers optional wind-down reminders on your schedule.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => updatePref({ manualOverride: isActiveNow ? 'off' : 'on' })}
            className={btnSecondary}
          >
            <Moon className="w-3.5 h-3.5" />
            {isActiveNow ? 'End Preview' : 'Preview Warm Mode'}
          </button>
          {pref.manualOverride !== null && pref.manualOverride !== undefined && (
            <button
              type="button"
              onClick={() => updatePref({ manualOverride: null })}
              className="text-[11px] text-accent font-medium hover:underline"
            >
              Follow schedule
            </button>
          )}
        </div>
      </div>

      {/* Personal schedule */}
      <div className="p-3.5 rounded-xl bg-subtle border border-line space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-ink cursor-pointer">
            <input
              type="checkbox"
              checked={pref.enabled}
              onChange={(e) => updatePref({ enabled: e.target.checked, manualOverride: null })}
              className="accent-accent"
            />
            Enable automatic evening schedule for {viewer.name}
          </label>
          <label className="inline-flex items-center gap-2 text-xs text-muted cursor-pointer">
            <input
              type="checkbox"
              checked={pref.remindersEnabled}
              onChange={(e) => updatePref({ remindersEnabled: e.target.checked })}
              className="accent-accent"
            />
            Gentle reminders
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div>
            <Label>Schedule mode</Label>
            <select
              className={inputCls}
              value={pref.mode}
              onChange={(e) => updatePref({ mode: e.target.value as AnalogSunsetMemberPref['mode'] })}
            >
              <option value="daily">Every day</option>
              <option value="weekdays">Weekdays only</option>
              <option value="custom">Custom / Weekday vs Weekend</option>
            </select>
          </div>
          <div>
            <Label>{pref.mode === 'custom' ? 'Weekday start' : 'Start time'}</Label>
            <input
              type="time"
              className={inputCls}
              value={pref.startTime}
              onChange={(e) => updatePref({ startTime: e.target.value })}
            />
          </div>
          <div>
            <Label>End time (morning)</Label>
            <input
              type="time"
              className={inputCls}
              value={pref.endTime}
              onChange={(e) => updatePref({ endTime: e.target.value })}
            />
          </div>
        </div>

        {pref.mode === 'custom' && (
          <div className="flex flex-wrap items-end justify-between gap-3 pt-1">
            <div>
              <Label>Active days</Label>
              <div className="flex gap-1.5">
                {DAY_LABELS.map((dl, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => toggleDay(idx)}
                    className={`w-7 h-7 rounded-lg text-[11px] font-medium border transition ${
                      pref.activeDays.includes(idx)
                        ? 'bg-accent text-accent-text border-accent'
                        : 'bg-surface border-line text-muted'
                    }`}
                  >
                    {dl}
                  </button>
                ))}
              </div>
            </div>
            <div className="w-40">
              <Label>Weekend start</Label>
              <input
                type="time"
                className={inputCls}
                value={pref.weekendStartTime}
                onChange={(e) => updatePref({ weekendStartTime: e.target.value })}
              />
            </div>
          </div>
        )}
      </div>

      {/* Editable Wind-Down Routine Checklist */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-ink">
            Tonight’s routine ({todayDone.length}/{cfg.steps.length})
          </span>
          <span className="text-[11px] text-muted">
            Past 7 days: {consistency.daysCompleted}/{consistency.totalDays} evenings
          </span>
        </div>

        <div className="space-y-1.5">
          {cfg.steps.map((step, idx) => {
            const done = todayDone.includes(step.id);
            return (
              <div
                key={step.id}
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-line bg-bg/60 text-xs"
              >
                <button
                  type="button"
                  onClick={() => toggleStepDone(step.id)}
                  className="flex items-center gap-2.5 text-left min-w-0 flex-1"
                >
                  <span
                    className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 ${
                      done ? 'bg-accent border-accent text-accent-text' : 'bg-surface border-line'
                    }`}
                  >
                    {done && <Check className="w-3 h-3" />}
                  </span>
                  <span className={`truncate ${done ? 'line-through text-faint' : 'text-ink'}`}>
                    {step.label}
                  </span>
                  {step.optional && <Pill className="shrink-0">Optional</Pill>}
                </button>
                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => moveStep(idx, -1)}
                    disabled={idx === 0}
                    className="p-1 text-faint hover:text-ink disabled:opacity-30"
                    aria-label="Move up"
                  >
                    <ArrowUp className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveStep(idx, 1)}
                    disabled={idx === cfg.steps.length - 1}
                    className="p-1 text-faint hover:text-ink disabled:opacity-30"
                    aria-label="Move down"
                  >
                    <ArrowDown className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdate((prev) => {
                        const base = ensureAnalogSunsetConfig(prev.analogSunset);
                        return { ...prev, analogSunset: { ...base, steps: base.steps.filter((x) => x.id !== step.id) } };
                      })
                    }
                    className="p-1 text-faint hover:text-danger"
                    aria-label="Delete step"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!newStep.trim()) return;
            onUpdate((prev) => {
              const base = ensureAnalogSunsetConfig(prev.analogSunset);
              return {
                ...prev,
                analogSunset: {
                  ...base,
                  steps: [...base.steps, { id: generateId('step'), label: newStep.trim(), optional: true }],
                },
              };
            });
            setNewStep('');
            onToast('Wind-down step added.', 'success');
          }}
          className="flex gap-2 pt-1"
        >
          <input
            className={`${inputCls} text-xs flex-1`}
            placeholder="Add optional evening step (e.g., Herbal tea, 10 min reading)..."
            value={newStep}
            onChange={(e) => setNewStep(e.target.value)}
          />
          <button type="submit" className={btnSecondary}>
            <Plus className="w-3.5 h-3.5" /> Add
          </button>
        </form>
      </div>

      {/* Optional Family Participation */}
      <div className="pt-2 border-t border-line space-y-2">
        <label className="inline-flex items-center gap-2 text-xs text-ink cursor-pointer">
          <input
            type="checkbox"
            checked={cfg.sharedFamilyParticipation}
            onChange={(e) =>
              onUpdate((prev) => ({
                ...prev,
                analogSunset: { ...ensureAnalogSunsetConfig(prev.analogSunset), sharedFamilyParticipation: e.target.checked },
              }))
            }
            className="accent-accent"
          />
          Show optional household wind-down summary (encouraging only, no rankings)
        </label>
        {cfg.sharedFamilyParticipation && (
          <p className="text-[11px] text-muted">
            Tonight: {data.members.filter((m) => (cfg.completionsByDate[today]?.[m.id] || []).length > 0).length} of {data.members.length} members started their wind-down routine.
          </p>
        )}
      </div>

      {/* Honest Limitations Note */}
      <p className="text-[11px] text-faint leading-relaxed bg-bg/60 border border-line rounded-xl p-3">
        Note: Smart home lighting control requires an external smart-home integration (not currently connected). Analog Sunset is a gentle visual comfort &amp; habit aid — it does not make medical claims about melatonin or guaranteed electricity savings.
      </p>
    </Panel>
  );
};

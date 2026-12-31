import React from 'react';
import { Award, Cake, Compass, Sparkles, Trophy } from 'lucide-react';
import type { FamilyMember, FamilyWorkspace, NavSection } from '../../types';
import { formatDateShort, getTodayStr, getUpcomingBirthdays } from '../../utils/helpers';
import { computeAnnualAwards } from '../../utils/intelligence';
import { getCombinedGoalProgress } from '../../utils/challenges';
import { Panel, Pill, SectionTitle } from '../common/UIPrimitives';

interface FamilyWallViewProps {
  data: FamilyWorkspace;
  viewer: FamilyMember;
  onNavigate: (section: NavSection) => void;
}

export const FamilyWallView: React.FC<FamilyWallViewProps> = ({ data, onNavigate }) => {
  const today = getTodayStr();
  const birthdays = getUpcomingBirthdays(data.members, today, 60);
  const awards = computeAnnualAwards(data);
  const milestones = data.memories.filter((m) => m.visibility !== 'private').slice(0, 4);
  const goals = (data.challenges || []).filter((c) => c.status === 'active').slice(0, 3);
  const trips = (data.trips || []).filter((t) => t.status !== 'completed').slice(0, 2);

  return (
    <div className="space-y-5 animate-subtle">
      <SectionTitle
        title={data.family.workspaceType === 'friends' ? `${data.family.name} Wall` : 'The Family Wall'}
        subtitle="A calm, curated highlight space of upcoming celebrations, milestones, trips, goals, and positive annual awards."
      />

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {/* Birthdays & Celebrations */}
        <Panel className="p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-ink flex items-center gap-1.5"><Cake className="w-4 h-4 text-amberaccent" /> Celebrations</span>
            <button onClick={() => onNavigate('calendar')} className="text-[11px] text-accent hover:underline">Calendar</button>
          </div>
          {birthdays.length === 0 ? (
            <p className="text-xs text-muted">No birthdays or anniversaries in the next 60 days.</p>
          ) : (
            <div className="space-y-2">
              {birthdays.slice(0, 4).map((b) => (
                <div key={`${b.member.id}-${b.kind}`} className="flex items-center justify-between text-xs">
                  <span className="font-medium text-ink">{b.member.name}’s {b.kind}</span>
                  <Pill tone="amber">{b.daysUntil === 0 ? 'Today' : `${b.daysUntil}d`}</Pill>
                </div>
              ))}
            </div>
          )}
        </Panel>

        {/* Active Shared Goals & Challenges */}
        <Panel className="p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-ink flex items-center gap-1.5"><Trophy className="w-4 h-4 text-accent" /> Active Goals</span>
            <button onClick={() => onNavigate('challenges')} className="text-[11px] text-accent hover:underline">Open</button>
          </div>
          {goals.length === 0 ? (
            <p className="text-xs text-muted">Start a challenge or shared goal to track here.</p>
          ) : (
            <div className="space-y-2.5">
              {goals.map((g) => {
                const comb = getCombinedGoalProgress(g);
                return (
                  <div key={g.id} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-medium text-ink truncate">{g.title}</span>
                      <span className="text-muted shrink-0">{comb.percent}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-subtle overflow-hidden">
                      <div className="h-full bg-accent rounded-full" style={{ width: `${comb.percent}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Panel>

        {/* Upcoming Trips */}
        <Panel className="p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-ink flex items-center gap-1.5"><Compass className="w-4 h-4 text-blueaccent" /> Upcoming Trips</span>
            <button onClick={() => onNavigate('trips')} className="text-[11px] text-accent hover:underline">Plan</button>
          </div>
          {trips.length === 0 ? (
            <p className="text-xs text-muted">No upcoming trips planned yet.</p>
          ) : (
            <div className="space-y-2">
              {trips.map((t) => (
                <div key={t.id} className="text-xs">
                  <div className="font-medium text-ink">{t.title}</div>
                  <div className="text-faint">{t.destination} · {formatDateShort(t.startDate, today)}</div>
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>

      {/* Annual FamSync Awards (strictly positive, real activity data) */}
      <Panel className="p-5 space-y-3.5">
        <div className="flex items-center gap-2">
          <Award className="w-4 h-4 text-amberaccent" />
          <h2 className="text-sm font-semibold text-ink">Annual {data.family.name} Highlights</h2>
          <Pill tone="accent">Positive only</Pill>
        </div>
        {awards.length === 0 ? (
          <p className="text-xs text-muted">Awards populate automatically as your group logs goals, completes tasks, plans trips, and shares memories.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {awards.map((a) => (
              <div key={a.category} className="p-3.5 rounded-2xl bg-subtle border border-line space-y-1">
                <div className="text-[10px] uppercase tracking-wider text-faint font-semibold">{a.category}</div>
                <div className="text-sm font-semibold text-ink">{a.recipient}</div>
                <div className="text-[11px] text-muted">{a.detail}</div>
              </div>
            ))}
          </div>
        )}
      </Panel>

      {/* Shared Milestones */}
      <Panel className="p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-ink flex items-center gap-1.5"><Sparkles className="w-4 h-4 text-accent" /> Recent Shared Moments</h2>
          <button onClick={() => onNavigate('memories')} className="text-xs text-accent font-medium hover:underline">Open Memories</button>
        </div>
        {milestones.length === 0 ? (
          <p className="text-xs text-muted">No shared memories yet.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {milestones.map((m) => (
              <div key={m.id} className="p-3.5 rounded-2xl border border-line bg-bg/60 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-ink">{m.title}</span>
                  <span className="text-[11px] text-faint">{m.date}</span>
                </div>
                <p className="text-xs text-muted line-clamp-2">{m.caption}</p>
              </div>
            ))}
          </div>
        )}
      </Panel>
    </div>
  );
};

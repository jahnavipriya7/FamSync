import React, { useState } from 'react';
import { Check, Copy, Download, LogOut, Monitor, Moon, Plus, ShieldCheck, Sun, Trash2 } from 'lucide-react';
import type { Family, FamilyMember, FamilyWorkspace, MemberRole, NotificationPreferences, ThemeMode, UserAccount } from '../../types';
import { MEMBER_COLORS, generateId, getInitials } from '../../utils/helpers';
import { exportWorkspaceJSON, createInviteToken, reauthenticateUser } from '../../services/storage';
import { isFirebaseConfigured } from '../../services/firebase';
import { isFriendsWorkspace } from '../../utils/helpers';
import { AnalogSunsetSection } from '../wellbeing/AnalogSunsetSection';
import { AvatarDot, Label, Modal, Panel, Pill, SectionTitle, btnPrimary, btnSecondary, inputCls } from '../common/UIPrimitives';

interface SettingsViewProps {
  data: FamilyWorkspace;
  user: UserAccount;
  viewer: FamilyMember;
  theme: ThemeMode;
  beeEnabled: boolean;
  aiStatus: { hasGeminiKey: boolean; aiService: string };
  onToggleBee: () => void;
  onChangeTheme: (mode: ThemeMode) => void;
  onUpdate: (updater: (prev: FamilyWorkspace) => FamilyWorkspace) => void;
  onSwitchFamily: () => void;
  onSignOut: () => void;
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  data,
  user,
  viewer,
  theme,
  beeEnabled,
  aiStatus,
  onToggleBee,
  onChangeTheme,
  onUpdate,
  onSwitchFamily,
  onSignOut,
  onToast,
}) => {
  const [copied, setCopied] = useState(false);
  const [newName, setNewName] = useState('');
  const [newRel, setNewRel] = useState('');
  const [newRole, setNewRole] = useState<MemberRole>('adult');
  const [newBday, setNewBday] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteDays, setInviteDays] = useState('7');
  const isFriends = isFriendsWorkspace(data.family);

  // Admin transfer modal (requires real password reauthentication)
  const [transferModal, setTransferModal] = useState(false);
  const [transferTargetId, setTransferTargetId] = useState('');
  const [transferPass, setTransferPass] = useState('');
  const [transferError, setTransferError] = useState('');

  const isPrimaryAdmin = viewer.role === 'admin' && (viewer.isPrimaryAdmin || data.family.primaryAdminMemberId === viewer.id);
  const eligibleAdults = data.members.filter((m) => m.id !== viewer.id && (m.role === 'adult' || m.role === 'admin'));

  const handleAddMember = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const m: FamilyMember = {
      id: generateId('mem'),
      familyId: data.family.id,
      name: newName.trim(),
      relation: newRel.trim() || 'Member',
      role: newRole,
      birthday: newBday || undefined,
      color: MEMBER_COLORS[data.members.length % MEMBER_COLORS.length],
      initials: getInitials(newName),
      joinedAt: new Date().toISOString(),
    };
    onUpdate((prev) => ({ ...prev, members: [...prev.members, m] }));
    setNewName('');
    setNewRel('');
    setNewBday('');
    onToast(`${m.name} added.`, 'success');
  };

  const handleTransferAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setTransferError('');
    if (!transferTargetId) return setTransferError('Select an eligible adult member.');
    const ok = await reauthenticateUser(user, transferPass);
    if (!ok) {
      return setTransferError(
        user.id === 'demo-user'
          ? 'Enter at least 4 characters to confirm in demo mode.'
          : 'Reauthentication failed. Incorrect password.'
      );
    }
    const target = data.members.find((m) => m.id === transferTargetId);
    if (!target) return;
    onUpdate((prev) => ({
      ...prev,
      family: {
        ...prev.family,
        primaryAdminMemberId: target.id,
        primaryAdminUserId: target.userId || prev.family.primaryAdminUserId,
      },
      members: prev.members.map((m) => {
        if (m.id === target.id) return { ...m, role: 'admin', isPrimaryAdmin: true };
        if (m.id === viewer.id) return { ...m, isPrimaryAdmin: false };
        return m;
      }),
    }));
    setTransferModal(false);
    setTransferPass('');
    onToast(`Primary administrator privileges transferred to ${target.name}.`, 'success');
  };

  const togglePerm = (key: keyof Family['permissions']) => {
    if (viewer.role !== 'admin') return;
    onUpdate((prev) => ({
      ...prev,
      family: { ...prev.family, permissions: { ...prev.family.permissions, [key]: !prev.family.permissions[key] } },
    }));
  };

  const toggleNotif = (key: keyof NotificationPreferences) => {
    onUpdate((prev) => ({
      ...prev,
      notificationPreferences: { ...prev.notificationPreferences, [key]: !prev.notificationPreferences[key] },
    }));
  };

  return (
    <div className="space-y-5 animate-subtle max-w-4xl">
      <SectionTitle title="Settings" subtitle={`${data.family.name} · Signed in as ${viewer.name} (${viewer.role})`} />

      {/* Theme & Floating Bee */}
      <Panel className="p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-ink">Appearance</h2>
            <p className="text-xs text-muted">Choose Light, Dark, or follow your system preference.</p>
          </div>
          <div className="inline-flex rounded-xl bg-subtle p-1 border border-line/80">
            {([
              ['light', 'Light', <Sun className="w-3.5 h-3.5" />],
              ['dark', 'Dark', <Moon className="w-3.5 h-3.5" />],
              ['system', 'System', <Monitor className="w-3.5 h-3.5" />],
            ] as const).map(([mode, label, icon]) => (
              <button
                key={mode}
                onClick={() => onChangeTheme(mode)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                  theme === mode ? 'bg-surface text-ink shadow-xs' : 'text-muted hover:text-ink'
                }`}
              >
                {icon} {label}
              </button>
            ))}
          </div>
        </div>
        <div className="pt-3 border-t border-line flex items-center justify-between gap-3">
          <div>
            <h3 className="text-xs font-semibold text-ink">Floating Honey Bee</h3>
            <p className="text-[11px] text-muted">Subtle mouse-following bee companion behind page content.</p>
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-ink cursor-pointer">
            <input type="checkbox" checked={beeEnabled} onChange={onToggleBee} className="accent-accent" />
            {beeEnabled ? 'On' : 'Off'}
          </label>
        </div>
      </Panel>

      {/* Invite & Members */}
      <Panel className="p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
          <div>
            <h2 className="text-sm font-semibold text-ink">Family members</h2>
            <p className="text-xs text-muted">Invite code: <span className="font-mono font-semibold text-ink">{data.family.inviteCode}</span></p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => {
                navigator.clipboard?.writeText(data.family.inviteCode);
                setCopied(true);
                setTimeout(() => setCopied(false), 1800);
              }}
              className={btnSecondary}
            >
              {copied ? <Check className="w-3.5 h-3.5 text-accent" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Copy code'}
            </button>
            {isPrimaryAdmin && eligibleAdults.length > 0 && (
              <button onClick={() => { setTransferTargetId(eligibleAdults[0].id); setTransferError(''); setTransferModal(true); }} className={btnSecondary}>
                <ShieldCheck className="w-3.5 h-3.5" /> Transfer Admin
              </button>
            )}
          </div>
        </div>

        <div className="divide-y divide-line">
          {data.members.map((m) => (
            <div key={m.id} className="py-2.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <AvatarDot initials={m.initials} color={m.color} size="sm" />
                <div>
                  <div className="text-sm font-medium text-ink flex items-center gap-1.5">
                    {m.name}
                    {m.isPrimaryAdmin && <Pill tone="accent">Primary Admin</Pill>}
                  </div>
                  <div className="text-xs text-muted">{m.relation}{m.birthday ? ` · Born ${m.birthday}` : ''}</div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {viewer.role === 'admin' && !m.isPrimaryAdmin ? (
                  <select
                    value={m.role}
                    onChange={(e) => onUpdate((prev) => ({ ...prev, members: prev.members.map((x) => (x.id === m.id ? { ...x, role: e.target.value as MemberRole } : x)) }))}
                    className="px-2 py-1 rounded-lg border border-line bg-bg text-xs text-ink"
                  >
                    <option value="admin">admin</option>
                    <option value="adult">adult</option>
                    <option value="child">child</option>
                  </select>
                ) : (
                  <Pill>{m.role}</Pill>
                )}
                {viewer.role === 'admin' && m.id !== viewer.id && !m.isPrimaryAdmin && (
                  <button onClick={() => onUpdate((prev) => ({ ...prev, members: prev.members.filter((x) => x.id !== m.id) }))} className="text-faint hover:text-danger">
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        {viewer.role === 'admin' && (
          <form onSubmit={handleAddMember} className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-2 border-t border-line">
            <input className={`${inputCls} sm:col-span-3`} placeholder="Name" value={newName} onChange={(e) => setNewName(e.target.value)} required />
            <input className={`${inputCls} sm:col-span-3`} placeholder="Relation" value={newRel} onChange={(e) => setNewRel(e.target.value)} />
            <select className={`${inputCls} sm:col-span-2`} value={newRole} onChange={(e) => setNewRole(e.target.value as MemberRole)}>
              <option value="adult">Adult</option>
              <option value="child">Child</option>
              <option value="admin">Admin</option>
            </select>
            <input type="date" className={`${inputCls} sm:col-span-2`} value={newBday} onChange={(e) => setNewBday(e.target.value)} />
            <button type="submit" className={`${btnPrimary} sm:col-span-2`}><Plus className="w-3.5 h-3.5" /> Add</button>
          </form>
        )}
      </Panel>

      {/* Permissions & Notifications */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Panel className="p-5 space-y-3">
          <h2 className="text-sm font-semibold text-ink">Privacy &amp; permissions</h2>
          {isFriends ? (
            <>
              <label className="flex items-center justify-between gap-2 text-xs text-ink cursor-pointer">
                <span>Show optional Timetable tab in this group</span>
                <input
                  type="checkbox"
                  disabled={viewer.role !== 'admin'}
                  checked={Boolean(data.family.showTimetableInFriends)}
                  onChange={() =>
                    onUpdate((prev) => ({
                      ...prev,
                      family: { ...prev.family, showTimetableInFriends: !prev.family.showTimetableInFriends },
                    }))
                  }
                  className="accent-accent"
                />
              </label>
              <p className="text-[11px] text-faint">
                Friends groups are strictly isolated from your Family Vault, GPS location, finances, and private family events.
              </p>
            </>
          ) : (
            ([
              ['childrenCanViewFinance', 'Children can view household finances'],
              ['childrenCanViewVault', 'Children can access document vault'],
              ['childrenCanCreateSharedEvents', 'Children can create shared family events'],
              ['parentsCanViewChildPersonalEvents', 'Parents can view child private events'],
              ['parentsCanViewChildTimetable', 'Parents can view child timetables'],
              ['adultsCanManageBudget', 'Adults can edit budgets & expenses'],
            ] as [keyof Family['permissions'], string][]).map(([k, label]) => (
              <label key={k} className="flex items-center justify-between gap-2 text-xs text-ink cursor-pointer">
                <span>{label}</span>
                <input type="checkbox" disabled={viewer.role !== 'admin'} checked={data.family.permissions[k]} onChange={() => togglePerm(k)} className="accent-accent" />
              </label>
            ))
          )}
        </Panel>

        <Panel className="p-5 space-y-3">
          <h2 className="text-sm font-semibold text-ink">Notification preferences</h2>
          <div className="grid grid-cols-2 gap-2">
            {(Object.keys(data.notificationPreferences) as (keyof NotificationPreferences)[]).map((k) => (
              <label key={k} className="flex items-center gap-2 text-xs text-ink capitalize cursor-pointer">
                <input type="checkbox" checked={data.notificationPreferences[k]} onChange={() => toggleNotif(k)} className="accent-accent" />
                {k === 'analogSunset' ? 'Analog Sunset' : k}
              </label>
            ))}
          </div>
        </Panel>
      </div>

      {/* Secure Expiring Invite Tokens */}
      {viewer.role === 'admin' && (
        <Panel className="p-5 space-y-3">
          <div>
            <h2 className="text-sm font-semibold text-ink">Expiring invite links / tokens</h2>
            <p className="text-xs text-muted">Create revocable, time-limited tokens for joining {data.family.name}.</p>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const tok = createInviteToken(viewer.id, {
                email: inviteEmail || undefined,
                role: 'adult',
                expiresInDays: Number(inviteDays) || 7,
              });
              onUpdate((prev) => ({
                ...prev,
                family: { ...prev.family, inviteTokens: [tok, ...(prev.family.inviteTokens || [])] },
              }));
              setInviteEmail('');
              navigator.clipboard?.writeText(tok.token).catch(() => {});
              onToast(`Invite token ${tok.token} created & copied.`, 'success');
            }}
            className="flex flex-wrap gap-2"
          >
            <input
              className={`${inputCls} text-xs flex-1 min-w-[180px]`}
              type="email"
              placeholder="Restrict to email (optional)"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
            />
            <select className={`${inputCls} text-xs w-32`} value={inviteDays} onChange={(e) => setInviteDays(e.target.value)}>
              <option value="1">1 day</option>
              <option value="7">7 days</option>
              <option value="30">30 days</option>
            </select>
            <button type="submit" className={btnSecondary}>Generate Token</button>
          </form>
          {(data.family.inviteTokens || []).length > 0 && (
            <div className="divide-y divide-line">
              {(data.family.inviteTokens || []).map((t) => {
                const expired = new Date(t.expiresAt).getTime() < Date.now();
                return (
                  <div key={t.token} className="py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-semibold text-ink">{t.token}</span>
                      {t.email && <span className="text-muted">({t.email})</span>}
                      <Pill tone={t.revoked ? 'danger' : expired ? 'amber' : 'accent'}>
                        {t.revoked ? 'Revoked' : expired ? 'Expired' : `Expires ${t.expiresAt.slice(0, 10)}`}
                      </Pill>
                    </div>
                    {!t.revoked && (
                      <button
                        onClick={() =>
                          onUpdate((prev) => ({
                            ...prev,
                            family: {
                              ...prev.family,
                              inviteTokens: (prev.family.inviteTokens || []).map((x) =>
                                x.token === t.token ? { ...x, revoked: true } : x
                              ),
                            },
                          }))
                        }
                        className="text-danger font-medium hover:underline"
                      >
                        Revoke
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </Panel>
      )}

      {/* Analog Sunset: Evening Wind-Down Experience (Family workspace) */}
      {!isFriends && (
        <AnalogSunsetSection data={data} viewer={viewer} onUpdate={onUpdate} onToast={onToast} />
      )}

      {/* System Status & Account */}
      <Panel className="p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <Pill tone={isFirebaseConfigured ? 'accent' : 'neutral'}>{isFirebaseConfigured ? 'Firebase Connected' : 'Local / Express Store'}</Pill>
          <Pill tone={aiStatus.hasGeminiKey ? 'accent' : 'neutral'}>{aiStatus.aiService}</Pill>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => { exportWorkspaceJSON(data); onToast('Backup exported.', 'success'); }} className={btnSecondary}>
            <Download className="w-3.5 h-3.5" /> Export Backup
          </button>
          <button onClick={onSwitchFamily} className={btnSecondary}>Switch / New Family</button>
          <button onClick={onSignOut} className="px-3.5 py-2 rounded-xl bg-danger-soft text-danger text-[13px] font-medium inline-flex items-center gap-1.5">
            <LogOut className="w-3.5 h-3.5" /> Sign Out
          </button>
        </div>
      </Panel>

      {/* Admin Transfer Modal */}
      <Modal
        open={transferModal}
        onClose={() => setTransferModal(false)}
        title="Transfer administrator ownership"
        subtitle="Requires password reauthentication. Only eligible adult members may become primary admin."
      >
        <form onSubmit={handleTransferAdmin} className="space-y-3.5">
          {transferError && <div className="px-3 py-2 rounded-xl bg-danger-soft text-danger text-xs">{transferError}</div>}
          <div>
            <Label>Select adult member</Label>
            <select className={inputCls} value={transferTargetId} onChange={(e) => setTransferTargetId(e.target.value)}>
              {eligibleAdults.map((m) => <option key={m.id} value={m.id}>{m.name} ({m.relation})</option>)}
            </select>
          </div>
          <div>
            <Label>Confirm your password</Label>
            <input type="password" className={inputCls} value={transferPass} onChange={(e) => setTransferPass(e.target.value)} required />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setTransferModal(false)} className={btnSecondary}>Cancel</button>
            <button type="submit" className={btnPrimary}>Transfer Ownership</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

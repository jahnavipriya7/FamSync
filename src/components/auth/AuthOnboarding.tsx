import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, KeyRound, Moon, Plus, Sun, Trash2 } from 'lucide-react';
import type { FamilyMember, FamilyWorkspace, MemberRole, ThemeMode, UserAccount } from '../../types';
import { btnPrimary, btnSecondary, inputCls, Label, Pill } from '../common/UIPrimitives';
import { FamSyncLogo } from '../common/FamSyncLogo';
import {
  createNewFamilyWorkspace,
  joinFamilyByInviteCode,
  saveFamilyWorkspace,
  signInAccount,
  signUpAccount,
  updateUserAccount,
} from '../../services/storage';
import { isFirebaseConfigured } from '../../services/firebase';
import { validateEmail, validatePassword, validateRequiredText } from '../../utils/validation';

interface AuthOnboardingProps {
  existingUser?: UserAccount | null;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onComplete: (user: UserAccount, ws: FamilyWorkspace) => void;
  onExploreSample: () => void;
}

export const AuthOnboarding: React.FC<AuthOnboardingProps> = ({
  existingUser,
  theme,
  onToggleTheme,
  onComplete,
  onExploreSample,
}) => {
  const [mode, setMode] = useState<'welcome' | 'signin' | 'signup' | 'join' | 'family' | 'members'>(
    existingUser ? 'family' : 'welcome'
  );
  const [user, setUser] = useState<UserAccount | null>(existingUser || null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [joinRelation, setJoinRelation] = useState('Family Member');

  const [familyName, setFamilyName] = useState('');
  const [city, setCity] = useState('');
  const [currencySymbol, setCurrencySymbol] = useState('₹');

  const [draftMembers, setDraftMembers] = useState<
    { name: string; relation: string; role: FamilyMember['role']; birthday?: string }[]
  >(existingUser ? [{ name: existingUser.name, relation: 'Admin', role: 'admin' }] : []);
  const [mName, setMName] = useState('');
  const [mRel, setMRel] = useState('Spouse');
  const [mRole, setMRole] = useState<MemberRole>('adult');
  const [mBday, setMBday] = useState('');

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const nc = validateRequiredText(name, 'Name', 2, 40);
    if (!nc.valid) return setError(nc.error!);
    const ec = validateEmail(email);
    if (!ec.valid) return setError(ec.error!);
    const pc = validatePassword(password);
    if (!pc.valid) return setError(pc.error!);

    setBusy(true);
    try {
      const created = await signUpAccount(nc.sanitizedValue!, ec.sanitizedValue!, password);
      setUser(created);
      setDraftMembers([{ name: created.name, relation: 'Parent / Admin', role: 'admin' }]);
      setMode('family');
    } catch (err: any) {
      setError(err.message || 'Unable to create account.');
    } finally {
      setBusy(false);
    }
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const ec = validateEmail(email);
    if (!ec.valid) return setError(ec.error!);
    setBusy(true);
    try {
      const signed = await signInAccount(ec.sanitizedValue!, password);
      setUser(signed);
      if (signed.familyIds.length > 0) {
        onComplete(signed, null as any);
      } else {
        setDraftMembers([{ name: signed.name, relation: 'Parent / Admin', role: 'admin' }]);
        setMode('family');
      }
    } catch (err: any) {
      setError(err.message || 'Unable to sign in.');
    } finally {
      setBusy(false);
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const cc = validateRequiredText(inviteCode, 'Invite code', 4, 20);
    if (!cc.valid) return setError(cc.error!);

    setBusy(true);
    try {
      let activeUser = user;
      if (!activeUser) {
        const nc = validateRequiredText(name, 'Name', 2, 40);
        if (!nc.valid) { setBusy(false); return setError(nc.error!); }
        const ec = validateEmail(email);
        if (!ec.valid) { setBusy(false); return setError(ec.error!); }
        const pc = validatePassword(password);
        if (!pc.valid) { setBusy(false); return setError(pc.error!); }
        activeUser = await signUpAccount(nc.sanitizedValue!, ec.sanitizedValue!, password);
      }
      const ws = await joinFamilyByInviteCode(cc.sanitizedValue!, activeUser, joinRelation);
      const updated: UserAccount = {
        ...activeUser,
        familyIds: Array.from(new Set([...activeUser.familyIds, ws.family.id])),
        activeFamilyId: ws.family.id,
      };
      await updateUserAccount(updated);
      onComplete(updated, ws);
    } catch (err: any) {
      setError(err.message || 'Could not join family.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddDraft = () => {
    const nc = validateRequiredText(mName, 'Member name', 2, 30);
    if (!nc.valid) return setError(nc.error!);
    setError('');
    setDraftMembers((prev) => [
      ...prev,
      { name: nc.sanitizedValue!, relation: mRel.trim() || 'Member', role: mRole, birthday: mBday || undefined },
    ]);
    setMName('');
    setMBday('');
  };

  const handleFinish = async () => {
    if (!user) return;
    setBusy(true);
    try {
      const ws = createNewFamilyWorkspace({
        name: familyName.trim(),
        city: city.trim(),
        currencySymbol,
        creator: user,
        members: draftMembers,
      });
      saveFamilyWorkspace(ws);
      const updated: UserAccount = {
        ...user,
        familyIds: Array.from(new Set([...user.familyIds, ws.family.id])),
        activeFamilyId: ws.family.id,
      };
      await updateUserAccount(updated);
      onComplete(updated, ws);
    } finally {
      setBusy(false);
    }
  };

  const isDark = document.documentElement.classList.contains('dark');

  return (
    <div className="min-h-screen bg-transparent text-ink flex flex-col items-center justify-center px-4 py-12 relative">
      <button
        onClick={onToggleTheme}
        className="fixed top-5 right-5 p-2 rounded-xl border border-line bg-surface text-muted hover:text-ink transition"
        aria-label="Toggle theme"
      >
        {theme === 'dark' || (theme === 'system' && isDark) ? (
          <Sun className="w-4 h-4" />
        ) : (
          <Moon className="w-4 h-4" />
        )}
      </button>

      <div className="w-full max-w-[420px] space-y-6 animate-subtle">
        {/* Wordmark */}
        <div className="text-center space-y-2.5">
          <FamSyncLogo stacked iconSize={64} tagline="Everything Your Family Needs, In Sync." />
          <div className="pt-0.5">
            <Pill tone={isFirebaseConfigured ? 'accent' : 'neutral'}>
              {isFirebaseConfigured ? 'Firebase Cloud Sync' : 'Local / Server Mode'}
            </Pill>
          </div>
        </div>

        {/* Auth Panel */}
        <div className="bg-surface border border-line rounded-2xl shadow-panel p-6 space-y-5">
          {error && (
            <div className="px-3.5 py-2.5 rounded-xl bg-danger-soft text-danger text-xs font-medium">
              {error}
            </div>
          )}

          {mode === 'welcome' && (
            <div className="space-y-4">
              <p className="text-[13px] text-muted text-center leading-relaxed">
                A quiet, shared digital home for your family’s calendar, tasks, timetables, memories, safety, finances, and important records.
              </p>
              <div className="space-y-2 pt-1">
                <button onClick={() => { setError(''); setMode('signup'); }} className={`${btnPrimary} w-full py-2.5`}>
                  Create Family Account
                  <ArrowRight className="w-4 h-4" />
                </button>
                <div className="grid grid-cols-2 gap-2">
                  <button onClick={() => { setError(''); setMode('signin'); }} className={`${btnSecondary} py-2.5`}>
                    Sign In
                  </button>
                  <button onClick={() => { setError(''); setMode('join'); }} className={`${btnSecondary} py-2.5`}>
                    <KeyRound className="w-3.5 h-3.5 text-muted" />
                    Join Code
                  </button>
                </div>
              </div>
              <div className="pt-3 border-t border-line text-center">
                <button
                  onClick={onExploreSample}
                  className="text-xs font-medium text-accent hover:underline"
                >
                  Explore sample family workspace
                </button>
                <p className="text-[11px] text-faint mt-1">
                  Clearly labeled sample data, isolated from real accounts.
                </p>
              </div>
            </div>
          )}

          {mode === 'signup' && (
            <form onSubmit={handleSignUp} className="space-y-4">
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setMode('welcome')} className="p-1 text-muted hover:text-ink">
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <h2 className="text-base font-semibold text-ink">Create account</h2>
              </div>
              <div>
                <Label htmlFor="su-name">Full name</Label>
                <input id="su-name" className={inputCls} value={name} onChange={(e) => setName(e.target.value)} required />
              </div>
              <div>
                <Label htmlFor="su-email">Email</Label>
                <input id="su-email" type="email" className={inputCls} value={email} onChange={(e) => setEmail(e.target.value)} required />
              </div>
              <div>
                <Label htmlFor="su-pass">Password</Label>
                <input id="su-pass" type="password" className={inputCls} placeholder="Minimum 6 characters" value={password} onChange={(e) => setPassword(e.target.value)} required />
              </div>
              <button type="submit" disabled={busy} className={`${btnPrimary} w-full py-2.5`}>
                {busy ? 'Creating…' : 'Continue'}
              </button>
            </form>
          )}

          {mode === 'signin' && (
            <form onSubmit={handleSignIn} className="space-y-4">
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setMode('welcome')} className="p-1 text-muted hover:text-ink">
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <h2 className="text-base font-semibold text-ink">Sign in</h2>
              </div>
              <div>
                <Label htmlFor="si-email">Email</Label>
                <input id="si-email" type="email" className={inputCls} value={email} onChange={(e) => setEmail(e.target.value)} required />
              </div>
              <div>
                <Label htmlFor="si-pass">Password</Label>
                <input id="si-pass" type="password" className={inputCls} value={password} onChange={(e) => setPassword(e.target.value)} required />
              </div>
              <button type="submit" disabled={busy} className={`${btnPrimary} w-full py-2.5`}>
                {busy ? 'Signing in…' : 'Sign In'}
              </button>
            </form>
          )}

          {mode === 'join' && (
            <form onSubmit={handleJoin} className="space-y-3.5">
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setMode('welcome')} className="p-1 text-muted hover:text-ink">
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <h2 className="text-base font-semibold text-ink">Join family</h2>
              </div>
              <div>
                <Label htmlFor="jc">Invite code</Label>
                <input id="jc" className={`${inputCls} uppercase tracking-widest`} placeholder="RAOF-2026" value={inviteCode} onChange={(e) => setInviteCode(e.target.value)} required />
              </div>
              <div>
                <Label htmlFor="jr">Your relationship</Label>
                <input id="jr" className={inputCls} value={joinRelation} onChange={(e) => setJoinRelation(e.target.value)} />
              </div>
              {!user && (
                <>
                  <div>
                    <Label htmlFor="jn">Name</Label>
                    <input id="jn" className={inputCls} value={name} onChange={(e) => setName(e.target.value)} required />
                  </div>
                  <div>
                    <Label htmlFor="je">Email</Label>
                    <input id="je" type="email" className={inputCls} value={email} onChange={(e) => setEmail(e.target.value)} required />
                  </div>
                  <div>
                    <Label htmlFor="jp">Password</Label>
                    <input id="jp" type="password" className={inputCls} value={password} onChange={(e) => setPassword(e.target.value)} required />
                  </div>
                </>
              )}
              <button type="submit" disabled={busy} className={`${btnPrimary} w-full py-2.5`}>
                {busy ? 'Joining…' : 'Join Family'}
              </button>
            </form>
          )}

          {mode === 'family' && (
            <div className="space-y-4">
              <div>
                <p className="text-[11px] uppercase tracking-wider text-muted font-medium">Setup 1 of 2</p>
                <h2 className="text-base font-semibold text-ink mt-0.5">Name your household</h2>
              </div>
              <div>
                <Label htmlFor="fn">Family name</Label>
                <input id="fn" className={inputCls} placeholder="e.g., Rao Family" value={familyName} onChange={(e) => setFamilyName(e.target.value)} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="fc">City (optional)</Label>
                  <input id="fc" className={inputCls} value={city} onChange={(e) => setCity(e.target.value)} />
                </div>
                <div>
                  <Label htmlFor="fcur">Currency</Label>
                  <select id="fcur" className={inputCls} value={currencySymbol} onChange={(e) => setCurrencySymbol(e.target.value)}>
                    <option value="₹">INR (₹)</option>
                    <option value="$">USD ($)</option>
                    <option value="€">EUR (€)</option>
                    <option value="£">GBP (£)</option>
                  </select>
                </div>
              </div>
              <button
                onClick={() => {
                  const c = validateRequiredText(familyName, 'Family name', 2, 50);
                  if (!c.valid) return setError(c.error!);
                  setError('');
                  setMode('members');
                }}
                className={`${btnPrimary} w-full py-2.5`}
              >
                Continue
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {mode === 'members' && (
            <div className="space-y-4">
              <div>
                <p className="text-[11px] uppercase tracking-wider text-muted font-medium">Setup 2 of 2</p>
                <h2 className="text-base font-semibold text-ink mt-0.5">Add family members</h2>
              </div>

              <div className="divide-y divide-line border border-line rounded-xl overflow-hidden">
                {draftMembers.map((m, i) => (
                  <div key={i} className="flex items-center justify-between px-3 py-2 bg-bg/50 text-xs">
                    <div>
                      <span className="font-medium text-ink">{m.name}</span>
                      <span className="text-muted"> · {m.relation} · {m.role}</span>
                    </div>
                    {i > 0 && (
                      <button type="button" onClick={() => setDraftMembers((prev) => prev.filter((_, idx) => idx !== i))} className="text-faint hover:text-danger">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <div className="space-y-2.5 p-3 rounded-xl bg-bg border border-line">
                <div className="grid grid-cols-2 gap-2">
                  <input className={inputCls} placeholder="Name" value={mName} onChange={(e) => setMName(e.target.value)} />
                  <input className={inputCls} placeholder="Relation" value={mRel} onChange={(e) => setMRel(e.target.value)} />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <select className={inputCls} value={mRole} onChange={(e) => setMRole(e.target.value as MemberRole)}>
                    <option value="adult">Adult</option>
                    <option value="child">Child / Member</option>
                    <option value="admin">Admin</option>
                  </select>
                  <input type="date" className={inputCls} value={mBday} onChange={(e) => setMBday(e.target.value)} title="Birthday (optional)" />
                </div>
                <button type="button" onClick={handleAddDraft} className={`${btnSecondary} w-full`}>
                  <Plus className="w-3.5 h-3.5" /> Add member
                </button>
              </div>

              <div className="flex gap-2">
                <button onClick={() => setMode('family')} className={btnSecondary}>Back</button>
                <button onClick={handleFinish} disabled={busy} className={`${btnPrimary} flex-1 py-2.5`}>
                  {busy ? 'Setting up…' : 'Open Calendar'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

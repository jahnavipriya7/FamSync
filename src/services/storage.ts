import type {
  Family,
  FamilyMember,
  FamilyWorkspace,
  ThemeMode,
  UserAccount,
} from '../types';
import {
  DEFAULT_WIDGETS,
  MEMBER_COLORS,
  generateId,
  generateInviteCode,
  getInitials,
} from '../utils/helpers';
import {
  firebaseReauthenticate,
  firebaseSignIn,
  firebaseSignOut,
  firebaseSignUp,
  findFamilyByInviteFirestore,
  isFirebaseConfigured,
  loadWorkspaceFromFirestore,
  saveUserToFirestore,
  saveWorkspaceToFirestore,
} from './firebase';

const KEY_USERS = 'famsync_users_v3';
const KEY_SESSION = 'famsync_session_v3';
const KEY_WORKSPACE_PREFIX = 'famsync_ws_v3_';
const KEY_ACTIVE_MEMBER_PREFIX = 'famsync_member_v3_';
const KEY_THEME = 'famsync_theme';

async function hashPassword(password: string, existingSaltHex?: string): Promise<{ hash: string; salt: string }> {
  const enc = new TextEncoder();
  const saltBytes = existingSaltHex
    ? new Uint8Array(existingSaltHex.match(/.{1,2}/g)!.map((b) => parseInt(b, 16)))
    : crypto.getRandomValues(new Uint8Array(16));

  const keyMaterial = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const derived = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: saltBytes, iterations: 100000, hash: 'SHA-256' },
    keyMaterial,
    256
  );
  const toHex = (buf: Uint8Array) => Array.from(buf).map((b) => b.toString(16).padStart(2, '0')).join('');
  return { hash: toHex(new Uint8Array(derived)), salt: toHex(saltBytes) };
}

function readLocalUsers(): UserAccount[] {
  try {
    return JSON.parse(localStorage.getItem(KEY_USERS) || '[]');
  } catch {
    return [];
  }
}

function writeLocalUsers(users: UserAccount[]): void {
  localStorage.setItem(KEY_USERS, JSON.stringify(users));
}

export function getSavedSession(): { user: UserAccount; familyId?: string } | null {
  try {
    const raw = localStorage.getItem(KEY_SESSION);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed?.user?.id ? parsed : null;
  } catch {
    return null;
  }
}

export function saveSession(user: UserAccount, familyId?: string): void {
  const { passwordHash: _ph, passwordSalt: _ps, ...safeUser } = user;
  localStorage.setItem(KEY_SESSION, JSON.stringify({ user: safeUser, familyId }));
}

export function clearSession(): void {
  localStorage.removeItem(KEY_SESSION);
}

export async function signUpAccount(name: string, email: string, password: string): Promise<UserAccount> {
  const cleanEmail = email.trim().toLowerCase();
  if (isFirebaseConfigured) {
    const fb = await firebaseSignUp(name, cleanEmail, password);
    saveSession(fb);
    return fb;
  }
  const users = readLocalUsers();
  if (users.some((u) => u.email === cleanEmail)) {
    throw new Error('An account with this email already exists.');
  }
  const { hash, salt } = await hashPassword(password);
  const created: UserAccount = {
    id: generateId('usr'),
    name: name.trim(),
    email: cleanEmail,
    passwordHash: hash,
    passwordSalt: salt,
    familyIds: [],
    provider: 'local',
    createdAt: new Date().toISOString(),
  };
  users.push(created);
  writeLocalUsers(users);
  const { passwordHash: _ph, passwordSalt: _ps, ...safe } = created;
  saveSession(safe);
  return safe;
}

export async function signInAccount(email: string, password: string): Promise<UserAccount> {
  const cleanEmail = email.trim().toLowerCase();
  if (isFirebaseConfigured) {
    const fb = await firebaseSignIn(cleanEmail, password);
    saveSession(fb, fb.activeFamilyId || fb.familyIds[0]);
    return fb;
  }
  const users = readLocalUsers();
  const found = users.find((u) => u.email === cleanEmail);
  if (!found || !found.passwordHash || !found.passwordSalt) {
    throw new Error('No account found with this email.');
  }
  const { hash } = await hashPassword(password, found.passwordSalt);
  if (hash !== found.passwordHash) {
    throw new Error('Incorrect password.');
  }
  const { passwordHash: _ph, passwordSalt: _ps, ...safe } = found;
  saveSession(safe, safe.activeFamilyId || safe.familyIds[0]);
  return safe;
}

/**
 * Real password reauthentication for sensitive actions:
 * - Administrator ownership transfer
 * - Accessing sensitive Document Vault records
 * Never fakes biometric/Face ID on web!
 */
export async function reauthenticateUser(user: UserAccount, password: string): Promise<boolean> {
  if (!password) return false;
  if (isFirebaseConfigured && user.provider === 'firebase') {
    try {
      return await firebaseReauthenticate(password);
    } catch {
      return false;
    }
  }
  const users = readLocalUsers();
  const found = users.find((u) => u.id === user.id);
  if (!found || !found.passwordHash || !found.passwordSalt) {
    // Demo user has no stored password hash; require explicit non-empty check
    return user.id === 'demo-user' && password.length >= 4;
  }
  const { hash } = await hashPassword(password, found.passwordSalt);
  return hash === found.passwordHash;
}

export async function signOutAccount(): Promise<void> {
  if (isFirebaseConfigured) await firebaseSignOut();
  clearSession();
}

export async function updateUserAccount(user: UserAccount): Promise<void> {
  if (isFirebaseConfigured && user.provider === 'firebase') {
    await saveUserToFirestore(user);
  }
  const users = readLocalUsers();
  const idx = users.findIndex((u) => u.id === user.id);
  if (idx >= 0) {
    users[idx] = {
      ...users[idx],
      name: user.name,
      familyIds: user.familyIds,
      activeFamilyId: user.activeFamilyId,
    };
    writeLocalUsers(users);
  }
  saveSession(user, user.activeFamilyId);
}

export function loadWorkspaceLocal(familyId: string): FamilyWorkspace | null {
  try {
    const raw = localStorage.getItem(`${KEY_WORKSPACE_PREFIX}${familyId}`);
    if (!raw) return null;
    const ws = JSON.parse(raw) as FamilyWorkspace;
    return ws?.family?.id === familyId ? ws : null;
  } catch {
    return null;
  }
}

export function saveWorkspaceLocal(ws: FamilyWorkspace): void {
  localStorage.setItem(`${KEY_WORKSPACE_PREFIX}${ws.family.id}`, JSON.stringify(ws));
}

export async function loadFamilyWorkspace(familyId: string): Promise<FamilyWorkspace | null> {
  if (isFirebaseConfigured) {
    try {
      const fb = await loadWorkspaceFromFirestore(familyId);
      if (fb) {
        saveWorkspaceLocal(fb);
        return fb;
      }
    } catch {
      // fall through
    }
  }
  try {
    const res = await fetch(`/api/workspaces/${encodeURIComponent(familyId)}`);
    if (res.ok) {
      const data = (await res.json()) as FamilyWorkspace;
      if (data?.family?.id === familyId) {
        saveWorkspaceLocal(data);
        return data;
      }
    }
  } catch {
    // static mode
  }
  return loadWorkspaceLocal(familyId);
}

let syncTimer: number | null = null;
export function saveFamilyWorkspace(ws: FamilyWorkspace): void {
  saveWorkspaceLocal(ws);
  if (ws.family.isSample) return;

  if (syncTimer) window.clearTimeout(syncTimer);
  syncTimer = window.setTimeout(async () => {
    if (isFirebaseConfigured) {
      try {
        await saveWorkspaceToFirestore(ws);
      } catch {
        // ignore transient sync error
      }
    }
    try {
      await fetch(`/api/workspaces/${encodeURIComponent(ws.family.id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(ws),
      });
    } catch {
      // offline/static mode
    }
  }, 300);
}

export async function joinFamilyByInviteCode(
  code: string,
  user: UserAccount,
  relation = 'Member'
): Promise<FamilyWorkspace> {
  const clean = code.trim();
  const upper = clean.toUpperCase();
  if (!clean) throw new Error('Enter a valid invite code or token.');

  let found: FamilyWorkspace | null = null;
  let matchedRole: FamilyMember['role'] = 'adult';
  let matchedToken: string | undefined;

  if (isFirebaseConfigured) found = await findFamilyByInviteFirestore(upper);

  if (!found) {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith(KEY_WORKSPACE_PREFIX)) {
        try {
          const parsed = JSON.parse(localStorage.getItem(key) || '') as FamilyWorkspace;
          // Check expiring inviteTokens first (supports Friends groups & secure Family links)
          const tok = parsed?.family?.inviteTokens?.find(
            (t) => t.token.toUpperCase() === upper
          );
          if (tok) {
            if (tok.revoked) throw new Error('This invitation link has been revoked.');
            if (new Date(tok.expiresAt).getTime() < Date.now()) {
              throw new Error('This invitation link has expired.');
            }
            if (tok.email && tok.email.toLowerCase() !== user.email.toLowerCase()) {
              throw new Error('This invitation was issued for a different email address.');
            }
            found = parsed;
            matchedRole = tok.role;
            matchedToken = tok.token;
            break;
          }
          if (parsed?.family?.inviteCode?.toUpperCase() === upper) {
            found = parsed;
            break;
          }
        } catch (err: any) {
          if (err?.message?.includes('invitation')) throw err;
        }
      }
    }
  }

  if (!found) {
    try {
      const res = await fetch(`/api/workspaces/invite/${encodeURIComponent(upper)}`);
      if (res.ok) found = (await res.json()) as FamilyWorkspace;
    } catch {
      // ignore
    }
  }

  if (!found) throw new Error('No group or family found for that invite code.');

  if (!found.members.some((m) => m.userId === user.id || m.email === user.email)) {
    const newMember: FamilyMember = {
      id: generateId('mem'),
      familyId: found.family.id,
      userId: user.id,
      name: user.name,
      relation: found.family.workspaceType === 'friends' ? 'Friend' : relation,
      role: matchedRole,
      email: user.email,
      color: MEMBER_COLORS[found.members.length % MEMBER_COLORS.length],
      initials: getInitials(user.name),
      joinedAt: new Date().toISOString(),
    };
    found = {
      ...found,
      members: [...found.members, newMember],
      family: matchedToken
        ? {
            ...found.family,
            inviteTokens: (found.family.inviteTokens || []).map((t) =>
              t.token === matchedToken
                ? { ...t, acceptedByUserIds: Array.from(new Set([...t.acceptedByUserIds, user.id])) }
                : t
            ),
          }
        : found.family,
    };
    saveFamilyWorkspace(found);
  }
  return found;
}

export function createInviteToken(
  createdByMemberId: string,
  options: { email?: string; role?: FamilyMember['role']; expiresInDays?: number; label?: string } = {}
) {
  const bytes = new Uint8Array(6);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 6; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  const token = 'INV-' + Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
  const expiresAt = new Date(Date.now() + (options.expiresInDays || 7) * 86400000).toISOString();
  return {
    token,
    email: options.email?.trim() || undefined,
    role: options.role || 'adult',
    createdByMemberId,
    createdAt: new Date().toISOString(),
    expiresAt,
    revoked: false,
    acceptedByUserIds: [] as string[],
    label: options.label?.trim() || undefined,
  };
}

export function listLocalWorkspaces(): FamilyWorkspace[] {
  const list: FamilyWorkspace[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key?.startsWith(KEY_WORKSPACE_PREFIX)) {
      try {
        const ws = JSON.parse(localStorage.getItem(key) || '') as FamilyWorkspace;
        if (ws?.family?.id) list.push(ws);
      } catch {
        // skip
      }
    }
  }
  return list;
}

export function createNewFamilyWorkspace(params: {
  name: string;
  workspaceType?: 'family' | 'friends';
  groupCategory?: Family['groupCategory'];
  city?: string;
  currencySymbol?: string;
  creator: UserAccount;
  members: { name: string; relation: string; role: FamilyMember['role']; birthday?: string }[];
}): FamilyWorkspace {
  const isFriends = params.workspaceType === 'friends';
  const familyId = generateId(isFriends ? 'frd' : 'fam');
  const now = new Date().toISOString();

  const builtMembers: FamilyMember[] = params.members.map((m, idx) => ({
    id: generateId('mem'),
    familyId,
    userId: idx === 0 ? params.creator.id : undefined,
    email: idx === 0 ? params.creator.email : undefined,
    name: m.name.trim(),
    relation: m.relation.trim() || (isFriends ? 'Friend' : 'Member'),
    role: idx === 0 ? 'admin' : m.role,
    isPrimaryAdmin: idx === 0,
    birthday: m.birthday || undefined,
    color: MEMBER_COLORS[idx % MEMBER_COLORS.length],
    initials: getInitials(m.name),
    joinedAt: now,
  }));

  const family: Family = {
    id: familyId,
    name: params.name.trim(),
    workspaceType: isFriends ? 'friends' : 'family',
    groupCategory: params.groupCategory || (isFriends ? 'college' : 'family'),
    inviteCode: generateInviteCode(params.name),
    inviteTokens: [],
    showTimetableInFriends: false,
    city: params.city?.trim() || undefined,
    currency: params.currencySymbol === '$' ? 'USD' : params.currencySymbol === '€' ? 'EUR' : 'INR',
    currencySymbol: params.currencySymbol || '₹',
    primaryAdminUserId: params.creator.id,
    primaryAdminMemberId: builtMembers[0].id,
    createdAt: now,
    permissions: {
      childrenCanViewFinance: isFriends,
      childrenCanViewVault: false,
      childrenCanCreateSharedEvents: true,
      parentsCanViewChildPersonalEvents: false,
      parentsCanViewChildTimetable: !isFriends,
      parentsCanManageChildLocation: !isFriends,
      adultsCanManageBudget: true,
    },
  };

  return {
    family,
    members: builtMembers,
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
    announcements: [
      {
        id: generateId('ann'),
        familyId,
        title: `Welcome to ${family.name}`,
        message: isFriends
          ? 'Coordinate plans, trips, split expenses, polls, and friendly challenges here — completely separate from your Family workspace.'
          : 'Add your first shared event, personal timetable, or family reminder to get started.',
        authorMemberId: builtMembers[0].id,
        pinned: true,
        acknowledgedByIds: [builtMembers[0].id],
        createdAt: now,
      },
    ],
    polls: [],
    challenges: [],
    trips: [],
    readNotificationIds: [],
    notificationPreferences: {
      calendar: true,
      tasks: true,
      birthdays: true,
      sos: !isFriends,
      requests: true,
      polls: true,
      expenses: true,
      documents: !isFriends,
      announcements: true,
      challenges: true,
      trips: true,
      analogSunset: true,
    },
    widgetOrder: DEFAULT_WIDGETS,
    aiHistory: [],
  };
}

export function getSavedActiveMemberId(familyId: string): string | null {
  return localStorage.getItem(`${KEY_ACTIVE_MEMBER_PREFIX}${familyId}`);
}

export function saveActiveMemberId(familyId: string, memberId: string): void {
  localStorage.setItem(`${KEY_ACTIVE_MEMBER_PREFIX}${familyId}`, memberId);
}

export function getSavedTheme(): ThemeMode {
  const raw = localStorage.getItem(KEY_THEME);
  if (raw === 'light' || raw === 'dark') return raw;
  return 'system';
}

export function applyTheme(mode: ThemeMode): void {
  const root = document.documentElement;
  const prefersDark =
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-color-scheme: dark)').matches;
  const shouldDark = mode === 'dark' || (mode === 'system' && prefersDark);
  root.classList.toggle('dark', shouldDark);
  if (mode === 'system') localStorage.removeItem(KEY_THEME);
  else localStorage.setItem(KEY_THEME, mode);
}

export function exportWorkspaceJSON(ws: FamilyWorkspace): void {
  const blob = new Blob([JSON.stringify(ws, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `famsync-${ws.family.name.toLowerCase().replace(/\s+/g, '-')}-backup.json`;
  a.click();
  URL.revokeObjectURL(url);
}

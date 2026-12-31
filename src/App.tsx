import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Calendar,
  CheckCircle2,
  Clock,
  Compass,
  FolderLock,
  Gift,
  GraduationCap,
  HeartPulse,
  Image as ImageIcon,
  LayoutGrid,
  MapPin,
  Megaphone,
  Menu,
  Moon,
  Plus,
  Search,
  Settings,
  ShieldAlert,
  Sparkles,
  Sun,
  Trophy,
  Users,
  Vote,
  Wallet,
  X,
} from 'lucide-react';
import type { Family, FamilyMember, FamilyWorkspace, NavSection, ThemeMode, UserAccount } from './types';
import {
  applyTheme,
  createNewFamilyWorkspace,
  getSavedActiveMemberId,
  getSavedSession,
  getSavedTheme,
  listLocalWorkspaces,
  loadFamilyWorkspace,
  saveActiveMemberId,
  saveFamilyWorkspace,
  saveSession,
  signOutAccount,
  updateUserAccount,
} from './services/storage';
import { checkAIStatus } from './services/aiAssistant';
import { buildSampleFriendsWorkspace, buildSampleWorkspace } from './data/sampleFamily';
import { deriveNotifications, getTodayStr, isFriendsWorkspace } from './utils/helpers';
import { getMemberSunsetPref, isAnalogSunsetActive } from './utils/analogSunset';
import { AuthOnboarding } from './components/auth/AuthOnboarding';
import { CalendarHome } from './components/calendar/CalendarHome';
import { TasksView } from './components/tasks/TasksView';
import { TimetableView } from './components/timetable/TimetableView';
import { MemoriesView } from './components/memories/MemoriesView';
import { ConnectView } from './components/connect/ConnectView';
import { ChallengesView } from './components/challenges/ChallengesView';
import { TripsView } from './components/trips/TripsView';
import { WishlistView } from './components/wishlist/WishlistView';
import { HangoutsView } from './components/hangouts/HangoutsView';
import { EducationView } from './components/education/EducationView';
import { RoutinesWellbeingView } from './components/wellbeing/RoutinesWellbeingView';
import { FamilyWallView } from './components/wall/FamilyWallView';
import { FinancesView } from './components/finances/FinancesView';
import { VaultView } from './components/vault/VaultView';
import { AnnouncementsView } from './components/community/AnnouncementsView';
import { PollsView } from './components/community/PollsView';
import { AssistantView } from './components/ai/AssistantView';
import { VoiceAssistant } from './components/ai/VoiceAssistant';
import { SettingsView } from './components/settings/SettingsView';
import { SOSModal } from './components/connect/SOSModal';
import { UnifiedSearchModal } from './components/common/UnifiedSearchModal';
import { AvatarDot, Label, Modal, Pill, btnPrimary, btnSecondary, inputCls } from './components/common/UIPrimitives';
import { FamSyncLogo, FamSyncLogoIcon } from './components/common/FamSyncLogo';
import { FloatingBee } from './components/common/FloatingBee';

type NavGroup = 'COORDINATE' | 'CONNECT' | 'GROW' | 'INTELLIGENCE' | 'PROTECT';

const NAV_ITEMS: { id: NavSection; label: string; group: NavGroup; icon: React.ReactNode; primaryMobile?: boolean; familyOnly?: boolean }[] = [
  // COORDINATE
  { id: 'calendar', label: 'Calendar', group: 'COORDINATE', icon: <Calendar className="w-4 h-4" />, primaryMobile: true },
  { id: 'tasks', label: 'Tasks', group: 'COORDINATE', icon: <CheckCircle2 className="w-4 h-4" />, primaryMobile: true },
  { id: 'timetable', label: 'Timetable', group: 'COORDINATE', icon: <Clock className="w-4 h-4" /> },
  { id: 'hangouts', label: 'Hangouts', group: 'COORDINATE', icon: <Users className="w-4 h-4" /> },
  { id: 'trips', label: 'Trips', group: 'COORDINATE', icon: <Compass className="w-4 h-4" /> },
  { id: 'finances', label: 'Finances', group: 'COORDINATE', icon: <Wallet className="w-4 h-4" /> },
  // CONNECT
  { id: 'wall', label: 'Wall & Awards', group: 'CONNECT', icon: <LayoutGrid className="w-4 h-4" /> },
  { id: 'memories', label: 'Memories', group: 'CONNECT', icon: <ImageIcon className="w-4 h-4" /> },
  { id: 'connect', label: 'Connect', group: 'CONNECT', icon: <MapPin className="w-4 h-4" /> },
  { id: 'announcements', label: 'Board', group: 'CONNECT', icon: <Megaphone className="w-4 h-4" /> },
  { id: 'polls', label: 'Polls', group: 'CONNECT', icon: <Vote className="w-4 h-4" /> },
  { id: 'wishlist', label: 'Wishlist', group: 'CONNECT', icon: <Gift className="w-4 h-4" /> },
  // GROW
  { id: 'challenges', label: 'Challenges & Goals', group: 'GROW', icon: <Trophy className="w-4 h-4" />, primaryMobile: true },
  { id: 'education', label: 'Education', group: 'GROW', icon: <GraduationCap className="w-4 h-4" /> },
  { id: 'routines', label: 'Routines', group: 'GROW', icon: <HeartPulse className="w-4 h-4" /> },
  // INTELLIGENCE
  { id: 'ai', label: 'FamBee', group: 'INTELLIGENCE', icon: <Sparkles className="w-4 h-4" />, primaryMobile: true },
  // PROTECT
  { id: 'vault', label: 'Vault', group: 'PROTECT', icon: <FolderLock className="w-4 h-4" />, familyOnly: true },
  { id: 'settings', label: 'Settings', group: 'PROTECT', icon: <Settings className="w-4 h-4" /> },
];

const NAV_GROUPS: NavGroup[] = ['COORDINATE', 'CONNECT', 'GROW', 'INTELLIGENCE', 'PROTECT'];

export const App: React.FC = () => {
  const [booting, setBooting] = useState(true);
  const [user, setUser] = useState<UserAccount | null>(null);
  const [workspace, setWorkspace] = useState<FamilyWorkspace | null>(null);
  const [activeMemberId, setActiveMemberId] = useState<string>('');
  const [section, setSection] = useState<NavSection>('calendar');
  const [theme, setTheme] = useState<ThemeMode>(getSavedTheme());
  const [beeEnabled, setBeeEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('famsync_bee_enabled') !== 'false';
    } catch {
      return true;
    }
  });
  const toggleBee = () => {
    setBeeEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('famsync_bee_enabled', String(next));
      } catch {
        // ignore
      }
      return next;
    });
  };
  const [aiStatus, setAiStatus] = useState<{ hasGeminiKey: boolean; aiService: string }>({
    hasGeminiKey: false,
    aiService: 'Local Grounded Engine',
  });

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [sosOpen, setSosOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [workspaces, setWorkspaces] = useState<FamilyWorkspace[]>([]);
  const [newGroupOpen, setNewGroupOpen] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupCategory, setNewGroupCategory] = useState<Family['groupCategory']>('college');
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' | 'info' } | null>(null);

  const showToast = (msg: string, type: 'success' | 'error' | 'info' = 'success') => {
    setToast({ msg, type });
    window.setTimeout(() => setToast(null), 3200);
  };

  // Apply theme & listen to OS preference changes
  useEffect(() => {
    applyTheme(theme);
    if (theme === 'system' && window.matchMedia) {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      const listener = () => applyTheme('system');
      mq.addEventListener('change', listener);
      return () => mq.removeEventListener('change', listener);
    }
  }, [theme]);

  // Unified Search keyboard shortcut (Cmd/Ctrl+K)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Initial session hydration
  useEffect(() => {
    let mounted = true;
    checkAIStatus().then((s) => mounted && setAiStatus(s));

    const saved = getSavedSession();
    if (!saved) {
      setBooting(false);
      return;
    }

    setUser(saved.user);
    const targetFamId = saved.familyId || saved.user.activeFamilyId || saved.user.familyIds[0];
    if (!targetFamId) {
      setBooting(false);
      return;
    }

    loadFamilyWorkspace(targetFamId)
      .then((ws) => {
        if (!mounted) return;
        if (ws) {
          setWorkspace(ws);
          const savedMem = getSavedActiveMemberId(ws.family.id);
          const fallbackMem = ws.members.find((m) => m.userId === saved.user.id) || ws.members[0];
          setActiveMemberId(
            ws.members.some((m) => m.id === savedMem) ? savedMem! : fallbackMem?.id || ''
          );
        }
      })
      .finally(() => mounted && setBooting(false));

    return () => {
      mounted = false;
    };
  }, []);

  const viewer: FamilyMember | null = useMemo(() => {
    if (!workspace) return null;
    return workspace.members.find((m) => m.id === activeMemberId) || workspace.members[0] || null;
  }, [workspace, activeMemberId]);

  // Analog Sunset runtime theme check (Family workspace only)
  useEffect(() => {
    const evaluate = () => {
      if (!workspace || !viewer || isFriendsWorkspace(workspace.family)) {
        document.documentElement.removeAttribute('data-analog-sunset');
        return;
      }
      const pref = getMemberSunsetPref(workspace.analogSunset, viewer.id);
      const active = isAnalogSunsetActive(pref);
      if (active) document.documentElement.setAttribute('data-analog-sunset', 'true');
      else document.documentElement.removeAttribute('data-analog-sunset');
    };
    evaluate();
    const id = window.setInterval(evaluate, 60000);
    return () => window.clearInterval(id);
  }, [workspace, viewer]);

  const notifications = useMemo(() => {
    if (!workspace || !viewer) return [];
    return deriveNotifications(workspace, viewer, getTodayStr());
  }, [workspace, viewer]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const handleUpdateWorkspace = (updater: (prev: FamilyWorkspace) => FamilyWorkspace) => {
    setWorkspace((prev) => {
      if (!prev) return prev;
      const next = updater(prev);
      saveFamilyWorkspace(next);
      setWorkspaces((all) => all.map((w) => (w.family.id === next.family.id ? next : w)));
      return next;
    });
  };

  const switchToWorkspace = (targetWs: FamilyWorkspace) => {
    setWorkspace(targetWs);
    const savedMem = getSavedActiveMemberId(targetWs.family.id);
    const matchUser = user ? targetWs.members.find((m) => m.userId === user.id || m.email === user.email) : undefined;
    const nextMemId =
      (savedMem && targetWs.members.some((m) => m.id === savedMem) ? savedMem : undefined) ||
      matchUser?.id ||
      targetWs.members[0]?.id ||
      '';
    setActiveMemberId(nextMemId);
    if (nextMemId) saveActiveMemberId(targetWs.family.id, nextMemId);
    if (user && user.id !== 'demo-user') {
      saveSession({ ...user, activeFamilyId: targetWs.family.id }, targetWs.family.id);
    }
    if (isFriendsWorkspace(targetWs.family) && section === 'vault') {
      setSection('calendar');
    }
    setSection('calendar');
    showToast(`Switched to ${targetWs.family.name} (${isFriendsWorkspace(targetWs.family) ? 'Friends' : 'Family'}).`, 'info');
  };

  const handleCreateFriendsGroup = (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !newGroupName.trim()) return;
    const created = createNewFamilyWorkspace({
      name: newGroupName.trim(),
      workspaceType: 'friends',
      groupCategory: newGroupCategory,
      creator: user,
      members: [{ name: user.name, relation: 'Admin', role: 'admin' }],
    });
    saveFamilyWorkspace(created);
    setWorkspaces((prev) => [...prev, created]);
    if (user.id !== 'demo-user') {
      const updatedUser: UserAccount = {
        ...user,
        familyIds: Array.from(new Set([...user.familyIds, created.family.id])),
        activeFamilyId: created.family.id,
      };
      setUser(updatedUser);
      updateUserAccount(updatedUser).catch(() => {});
    }
    setNewGroupName('');
    setNewGroupOpen(false);
    switchToWorkspace(created);
  };

  const handleToggleTheme = () => {
    const isDark = document.documentElement.classList.contains('dark');
    const next: ThemeMode = isDark ? 'light' : 'dark';
    setTheme(next);
    applyTheme(next);
  };

  const handleAuthComplete = async (signedUser: UserAccount, ws: FamilyWorkspace | null) => {
    setUser(signedUser);
    let loaded = ws;
    if (!loaded && signedUser.familyIds.length > 0) {
      loaded = await loadFamilyWorkspace(signedUser.activeFamilyId || signedUser.familyIds[0]);
    }
    if (loaded) {
      setWorkspace(loaded);
      const localOthers = listLocalWorkspaces().filter((w) => w.family.id !== loaded!.family.id && (signedUser.familyIds.includes(w.family.id) || w.members.some((m) => m.userId === signedUser.id)));
      setWorkspaces([loaded, ...localOthers]);
      const mem = loaded.members.find((m) => m.userId === signedUser.id) || loaded.members[0];
      setActiveMemberId(mem?.id || '');
      if (mem) saveActiveMemberId(loaded.family.id, mem.id);
      setSection('calendar');
    }
  };

  const handleExploreSample = () => {
    const demoUser: UserAccount = {
      id: 'demo-user',
      name: 'Ananya',
      email: 'demo@famsync.local',
      familyIds: ['family-sample-kapoor', 'friends-sample-college'],
      activeFamilyId: 'family-sample-kapoor',
      provider: 'local',
      createdAt: new Date().toISOString(),
    };
    const sampleFamily = buildSampleWorkspace(demoUser.id);
    const sampleFriends = buildSampleFriendsWorkspace(demoUser.id);
    setUser(demoUser);
    setWorkspaces([sampleFamily, sampleFriends]);
    setWorkspace(sampleFamily);
    setActiveMemberId(sampleFamily.members[0].id);
    setSection('calendar');
    showToast('Loaded sample Family & Friends workspaces. Switch anytime from the sidebar.', 'info');
  };

  const handleSignOut = async () => {
    await signOutAccount();
    setUser(null);
    setWorkspace(null);
    setActiveMemberId('');
    setSection('calendar');
  };

  const handleSwitchFamily = () => {
    setWorkspace(null);
    if (user && user.id === 'demo-user') {
      setUser(null);
    } else if (user) {
      updateUserAccount({ ...user, activeFamilyId: undefined }).catch(() => {});
    }
  };

  const markAllRead = () => {
    handleUpdateWorkspace((prev) => ({
      ...prev,
      readNotificationIds: Array.from(new Set([...prev.readNotificationIds, ...notifications.map((n) => n.id)])),
    }));
  };

  if (booting) {
    return (
      <div className="min-h-screen bg-bg flex flex-col items-center justify-center gap-2.5">
        <FamSyncLogoIcon size={40} />
        <div className="text-xs text-muted">Loading FamSync…</div>
      </div>
    );
  }

  if (!user || !workspace || !viewer) {
    return (
      <div className="relative min-h-screen">
        <FloatingBee enabled={beeEnabled} />
        <div className="relative z-10">
          <AuthOnboarding
            existingUser={user && user.id !== 'demo-user' ? user : null}
            theme={theme}
            onToggleTheme={handleToggleTheme}
            onComplete={handleAuthComplete}
            onExploreSample={handleExploreSample}
          />
        </div>
      </div>
    );
  }

  const isChildView = viewer.role === 'child';
  const isFriends = isFriendsWorkspace(workspace.family);
  const visibleNavItems = NAV_ITEMS.filter((item) => {
    if (isFriends && item.familyOnly) return false;
    if (isFriends && item.id === 'timetable' && !workspace.family.showTimetableInFriends) return false;
    return true;
  });

  const allAvailableWorkspaces = workspaces.length > 0 ? workspaces : [workspace];

  return (
    <div className={`relative min-h-screen bg-bg text-ink flex flex-col ${isChildView && !isFriends ? 'role-child' : ''} ${isFriends ? 'ws-friends' : ''}`}>
      {/* Restored Signature Floating Honey Bee companion behind all interactive UI */}
      <FloatingBee enabled={beeEnabled} />

      {/* Redesigned Minimal Header: Cute Bee Logo Left • Central FamSync Wordmark • Controls Right */}
      <header className="sticky top-0 z-30 h-14 px-3.5 sm:px-5 border-b border-line bg-surface/88 backdrop-blur-md flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            onClick={() => setMobileMenuOpen(true)}
            className="p-2 rounded-xl hover:bg-hoverbg text-muted lg:hidden"
            aria-label="Open menu"
          >
            <Menu className="w-4 h-4" />
          </button>
          <button
            onClick={() => setSection('calendar')}
            className="flex items-center rounded-xl focus-visible:outline-none"
            aria-label="FamSync Home"
          >
            <FamSyncLogo iconSize={30} tagline={isFriends ? 'My Circle' : 'The Pack'} />
          </button>
          {workspace.family.isSample && (
            <Pill tone="amber" className="hidden xl:inline-flex">Sample</Pill>
          )}
          {isFriends && <Pill tone="blue" className="hidden sm:inline-flex">Friends</Pill>}
          {!isFriends && isChildView && <Pill tone="blue" className="hidden sm:inline-flex">Member</Pill>}
        </div>

        {/* Center: Intentional FamSync Brand Signature with Delicate Flanking Honeycomb Details */}
        <button
          type="button"
          onClick={() => setSection('calendar')}
          className="hidden md:flex flex-col items-center justify-center group px-4 py-1 rounded-2xl relative focus-visible:outline-none transition-transform duration-300 hover:scale-[1.015]"
          aria-label="FamSync — One Family, One Hive"
        >
          {/* Very subtle warm golden hover illumination */}
          <span
            className="pointer-events-none absolute inset-0 rounded-2xl opacity-0 group-hover:opacity-100 transition-opacity duration-500 blur-md"
            style={{ background: 'radial-gradient(ellipse at center, var(--bee-glow) 0%, transparent 72%)' }}
          />
          <span className="relative flex items-center gap-3">
            {/* Left delicate mini honeycomb cluster (3 small subtle hex outlines) */}
            <svg
              width="28"
              height="18"
              viewBox="0 0 28 18"
              fill="none"
              className="opacity-50 group-hover:opacity-90 transition-opacity duration-500"
              aria-hidden="true"
            >
              <line x1="0" y1="9" x2="6" y2="9" stroke="var(--accent)" strokeWidth="0.9" strokeOpacity="0.45" />
              <path d="M12.5 2L16.4 4.25V8.75L12.5 11L8.6 8.75V4.25L12.5 2Z" stroke="var(--accent)" strokeWidth="1" fill="var(--accent-soft)" fillOpacity="0.45" />
              <path d="M19.8 6L23.7 8.25V12.75L19.8 15L15.9 12.75V8.25L19.8 6Z" stroke="var(--accent)" strokeWidth="1" fill="var(--accent-soft)" fillOpacity="0.3" />
              <path d="M12.5 10L16.4 12.25V16.2L12.5 17.5L8.6 16.2V12.25L12.5 10Z" stroke="var(--accent)" strokeWidth="0.85" strokeOpacity="0.45" />
            </svg>

            {/* Central Wordmark + Subtitle */}
            <span className="flex flex-col items-center leading-none">
              <span className="text-[19px] font-semibold tracking-[-0.03em] text-ink transition-colors duration-300">
                Fam<span className="text-accent">Sync</span>
              </span>
              <span className="text-[9.5px] font-medium uppercase tracking-[0.22em] text-muted mt-1 group-hover:text-ink/80 transition-colors duration-300">
                {isFriends ? 'Friends · My Circle' : 'One Family · One Hive'}
              </span>
            </span>

            {/* Right delicate mini honeycomb cluster (mirrored) */}
            <svg
              width="28"
              height="18"
              viewBox="0 0 28 18"
              fill="none"
              className="opacity-50 group-hover:opacity-90 transition-opacity duration-500 scale-x-[-1]"
              aria-hidden="true"
            >
              <line x1="0" y1="9" x2="6" y2="9" stroke="var(--accent)" strokeWidth="0.9" strokeOpacity="0.45" />
              <path d="M12.5 2L16.4 4.25V8.75L12.5 11L8.6 8.75V4.25L12.5 2Z" stroke="var(--accent)" strokeWidth="1" fill="var(--accent-soft)" fillOpacity="0.45" />
              <path d="M19.8 6L23.7 8.25V12.75L19.8 15L15.9 12.75V8.25L19.8 6Z" stroke="var(--accent)" strokeWidth="1" fill="var(--accent-soft)" fillOpacity="0.3" />
              <path d="M12.5 10L16.4 12.25V16.2L12.5 17.5L8.6 16.2V12.25L12.5 10Z" stroke="var(--accent)" strokeWidth="0.85" strokeOpacity="0.45" />
            </svg>
          </span>
        </button>

        {/* Right Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={() => setSearchOpen(true)}
            className="p-2 rounded-xl border border-transparent hover:border-line hover:bg-hoverbg text-muted hover:text-ink transition"
            aria-label="Search workspace"
            title={`Search ${workspace.family.name} (Cmd/Ctrl+K)`}
          >
            <Search className="w-4 h-4" />
          </button>
          {!isFriends && (
            <button
              onClick={() => setSosOpen(true)}
              className="lg:hidden inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-danger-soft text-danger text-xs font-medium border border-danger/20"
            >
              <ShieldAlert className="w-3.5 h-3.5" /> SOS
            </button>
          )}
          <button
            onClick={() => setNotifOpen(true)}
            className="relative p-2 rounded-xl border border-transparent hover:border-line hover:bg-hoverbg text-muted hover:text-ink transition"
            aria-label="Notifications"
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-danger ring-2 ring-surface" />
            )}
          </button>
          <button
            onClick={handleToggleTheme}
            className="p-2 rounded-xl border border-transparent hover:border-line hover:bg-hoverbg text-muted hover:text-ink transition"
            aria-label="Toggle theme"
          >
            {document.documentElement.classList.contains('dark') ? (
              <Sun className="w-4 h-4" />
            ) : (
              <Moon className="w-4 h-4" />
            )}
          </button>
          <button
            onClick={() => setSection('settings')}
            className="hidden sm:inline-flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-xl border border-line bg-subtle/70 hover:bg-hoverbg transition ml-1"
            title={`${viewer.name} (${viewer.role}) — Open Settings`}
          >
            <AvatarDot initials={viewer.initials} color={viewer.color} size="xs" />
            <span className="text-xs font-medium text-ink max-w-[92px] truncate">{viewer.name}</span>
          </button>
        </div>
      </header>

      <div className="relative z-10 flex flex-1 min-h-0">
        {/* Desktop Minimal Sidebar */}
        <aside className="hidden lg:flex flex-col w-[232px] shrink-0 border-r border-line bg-subtle/50 sticky top-14 h-[calc(100vh-3.5rem)] px-3 py-3.5">
          {/* Workspace Switcher: Family (The Pack) vs Friends (My Circle) */}
          <div className="mb-3 space-y-1">
            <div className="flex items-center justify-between px-2">
              <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-faint">Workspace</span>
              <button
                onClick={() => setNewGroupOpen(true)}
                className="text-[10px] font-medium text-accent hover:underline inline-flex items-center gap-0.5"
                title="Create a new Friend group"
              >
                <Plus className="w-3 h-3" /> Group
              </button>
            </div>
            <div className="relative">
              <select
                value={workspace.family.id}
                onChange={(e) => {
                  const found = allAvailableWorkspaces.find((w) => w.family.id === e.target.value);
                  if (found) switchToWorkspace(found);
                }}
                className="w-full px-2.5 py-1.5 rounded-xl bg-surface border border-line text-xs font-semibold text-ink outline-none focus:border-accent cursor-pointer"
                aria-label="Switch workspace"
              >
                {allAvailableWorkspaces.map((w) => (
                  <option key={w.family.id} value={w.family.id}>
                    {isFriendsWorkspace(w.family) ? `Friends · ${w.family.name}` : `Family · ${w.family.name}`}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <nav className="flex-1 space-y-3 overflow-y-auto pr-0.5">
            {NAV_GROUPS.map((grp) => {
              const items = visibleNavItems.filter((i) => i.group === grp);
              if (items.length === 0) return null;
              return (
                <div key={grp} className="space-y-0.5">
                  <div className="px-2.5 pb-1 text-[9.5px] font-semibold uppercase tracking-[0.1em] text-faint">
                    {grp}
                  </div>
                  {items.map((item) => {
                    const active = section === item.id;
                    return (
                      <button
                        key={item.id}
                        onClick={() => setSection(item.id)}
                        className={`w-full flex items-center gap-2.5 px-3 py-1.5 rounded-xl text-[12.5px] font-medium border transition ${
                          active
                            ? 'bg-accent-soft text-ink border-accent/25 shadow-xs'
                            : 'text-muted border-transparent hover:text-ink hover:bg-hoverbg/70'
                        }`}
                        aria-current={active ? 'page' : undefined}
                      >
                        <span className={active ? 'text-accent' : ''}>{item.icon}</span>
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </nav>

          {/* SOS Quick Button (Family workspace) & Active Member Switcher */}
          <div className="pt-3 border-t border-line space-y-2.5">
            {!isFriends && (
              <button
                onClick={() => setSosOpen(true)}
                className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-danger-soft text-danger text-xs font-semibold hover:opacity-90 transition"
              >
                <ShieldAlert className="w-3.5 h-3.5" />
                Emergency SOS
              </button>
            )}

            <div className="flex items-center gap-2 px-2 py-1.5 rounded-xl bg-bg border border-line">
              <AvatarDot initials={viewer.initials} color={viewer.color} size="sm" />
              <div className="min-w-0 flex-1">
                <select
                  value={viewer.id}
                  onChange={(e) => {
                    setActiveMemberId(e.target.value);
                    saveActiveMemberId(workspace.family.id, e.target.value);
                  }}
                  className="w-full bg-transparent text-xs font-medium text-ink outline-none cursor-pointer truncate"
                  aria-label="Active family profile"
                >
                  {workspace.members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.role})
                    </option>
                  ))}
                </select>
                <div className="text-[10px] text-faint capitalize">{viewer.relation}</div>
              </div>
            </div>
          </div>
        </aside>

        {/* Main Content Area */}
        <div className="flex-1 min-w-0 flex flex-col">
          {/* Active Route Content */}
          <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto pb-24 lg:pb-10">
          {section === 'calendar' && (
            <CalendarHome
              data={workspace}
              viewer={viewer}
              onUpdate={handleUpdateWorkspace}
              onNavigate={setSection}
              onTriggerSOS={() => setSosOpen(true)}
              onToast={showToast}
            />
          )}
          {section === 'tasks' && (
            <TasksView data={workspace} viewer={viewer} onUpdate={handleUpdateWorkspace} onToast={showToast} />
          )}
          {section === 'timetable' && (
            <TimetableView data={workspace} viewer={viewer} onUpdate={handleUpdateWorkspace} onToast={showToast} />
          )}
          {section === 'memories' && (
            <MemoriesView data={workspace} viewer={viewer} onUpdate={handleUpdateWorkspace} onToast={showToast} />
          )}
          {section === 'wall' && (
            <FamilyWallView data={workspace} viewer={viewer} onNavigate={setSection} />
          )}
          {section === 'connect' && (
            <ConnectView
              data={workspace}
              viewer={viewer}
              onUpdate={handleUpdateWorkspace}
              onTriggerSOS={() => setSosOpen(true)}
              onToast={showToast}
            />
          )}
          {section === 'hangouts' && (
            <HangoutsView data={workspace} viewer={viewer} onUpdate={handleUpdateWorkspace} onToast={showToast} />
          )}
          {section === 'wishlist' && (
            <WishlistView data={workspace} viewer={viewer} onUpdate={handleUpdateWorkspace} onToast={showToast} />
          )}
          {section === 'challenges' && (
            <ChallengesView data={workspace} viewer={viewer} onUpdate={handleUpdateWorkspace} onToast={showToast} />
          )}
          {section === 'trips' && (
            <TripsView data={workspace} viewer={viewer} onUpdate={handleUpdateWorkspace} onNavigate={setSection} onToast={showToast} />
          )}
          {section === 'education' && (
            <EducationView data={workspace} viewer={viewer} onUpdate={handleUpdateWorkspace} onToast={showToast} />
          )}
          {section === 'routines' && (
            <RoutinesWellbeingView data={workspace} viewer={viewer} onUpdate={handleUpdateWorkspace} onToast={showToast} />
          )}
          {section === 'finances' && (
            <FinancesView data={workspace} viewer={viewer} onUpdate={handleUpdateWorkspace} onToast={showToast} />
          )}
          {section === 'vault' && !isFriends && (
            <VaultView data={workspace} user={user} viewer={viewer} onUpdate={handleUpdateWorkspace} onToast={showToast} />
          )}
          {section === 'announcements' && (
            <AnnouncementsView data={workspace} viewer={viewer} onUpdate={handleUpdateWorkspace} onToast={showToast} />
          )}
          {section === 'polls' && (
            <PollsView
              data={workspace}
              viewer={viewer}
              onUpdate={handleUpdateWorkspace}
              onNavigate={setSection}
              onToast={showToast}
            />
          )}
          {section === 'ai' && (
            <AssistantView
              data={workspace}
              viewer={viewer}
              aiStatus={aiStatus}
              onUpdate={handleUpdateWorkspace}
              onToast={showToast}
            />
          )}
          {section === 'settings' && (
            <SettingsView
              data={workspace}
              user={user}
              viewer={viewer}
              theme={theme}
              beeEnabled={beeEnabled}
              aiStatus={aiStatus}
              onToggleBee={toggleBee}
              onChangeTheme={(mode) => {
                setTheme(mode);
                applyTheme(mode);
              }}
              onUpdate={handleUpdateWorkspace}
              onSwitchFamily={handleSwitchFamily}
              onSignOut={handleSignOut}
              onToast={showToast}
            />
          )}
          </main>
        </div>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-16 bg-surface/95 backdrop-blur-md border-t border-line grid grid-cols-4 px-1">
        {visibleNavItems.filter((n) => n.primaryMobile).map((item) => {
          const active = section === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setSection(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition ${
                active ? 'text-accent' : 'text-muted'
              }`}
            >
              {item.icon}
              <span>{item.id === 'ai' ? 'FamBee' : item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 z-50 bg-black/40 flex" onClick={() => setMobileMenuOpen(false)}>
          <div
            className="w-72 max-w-[82vw] bg-surface h-full p-4 flex flex-col border-r border-line"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-4 border-b border-line">
              <FamSyncLogo compact iconSize={28} tagline="The Pack" />
              <button onClick={() => setMobileMenuOpen(false)} className="p-1.5 text-muted hover:text-ink">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto py-3 space-y-0.5">
              <div className="px-2 pb-2 mb-2 border-b border-line space-y-1.5">
                <select
                  value={workspace.family.id}
                  onChange={(e) => {
                    const found = allAvailableWorkspaces.find((w) => w.family.id === e.target.value);
                    if (found) {
                      switchToWorkspace(found);
                      setMobileMenuOpen(false);
                    }
                  }}
                  className="w-full px-2.5 py-2 rounded-xl border border-line bg-bg text-xs font-semibold text-ink"
                >
                  {allAvailableWorkspaces.map((w) => (
                    <option key={w.family.id} value={w.family.id}>
                      {isFriendsWorkspace(w.family) ? `Friends · ${w.family.name}` : `Family · ${w.family.name}`}
                    </option>
                  ))}
                </select>
                <button
                  onClick={() => { setMobileMenuOpen(false); setNewGroupOpen(true); }}
                  className="w-full text-left text-[11px] font-medium text-accent px-1 inline-flex items-center gap-1"
                >
                  <Users className="w-3 h-3" /> + New Friend Group
                </button>
              </div>
              {visibleNavItems.map((item) => (
                <button
                  key={item.id}
                  onClick={() => {
                    setSection(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium ${
                    section === item.id ? 'bg-accent-soft text-accent' : 'text-muted hover:bg-subtle'
                  }`}
                >
                  {item.icon}
                  {item.label}
                </button>
              ))}
            </div>
            <div className="pt-3 border-t border-line">
              <label className="block text-[10px] uppercase tracking-wider text-faint mb-1">Active profile</label>
              <select
                value={viewer.id}
                onChange={(e) => {
                  setActiveMemberId(e.target.value);
                  saveActiveMemberId(workspace.family.id, e.target.value);
                }}
                className="w-full px-3 py-2 rounded-xl border border-line bg-bg text-xs text-ink"
              >
                {workspace.members.map((m) => (
                  <option key={m.id} value={m.id}>{m.name} ({m.role})</option>
                ))}
              </select>
            </div>
          </div>
        </div>
      )}

      {/* Notification Center Modal */}
      <Modal
        open={notifOpen}
        onClose={() => setNotifOpen(false)}
        title="Notifications"
        subtitle={`${unreadCount} unread`}
      >
        <div className="space-y-3">
          {notifications.length > 0 && unreadCount > 0 && (
            <div className="flex justify-end">
              <button onClick={markAllRead} className="text-xs font-medium text-accent hover:underline">
                Mark all read
              </button>
            </div>
          )}
          {notifications.length === 0 ? (
            <p className="text-xs text-muted text-center py-6">No notifications right now.</p>
          ) : (
            <div className="divide-y divide-line">
              {notifications.map((n) => (
                <button
                  key={n.id}
                  onClick={() => {
                    handleUpdateWorkspace((prev) => ({
                      ...prev,
                      readNotificationIds: Array.from(new Set([...prev.readNotificationIds, n.id])),
                    }));
                    setSection(n.targetSection);
                    setNotifOpen(false);
                  }}
                  className="w-full text-left py-3 hover:bg-bg/50 px-2 -mx-2 rounded-xl transition flex items-start justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      {!n.read && <span className="w-1.5 h-1.5 rounded-full bg-accent shrink-0" />}
                      <span className="text-xs font-semibold text-ink">{n.title}</span>
                    </div>
                    <p className="text-xs text-muted mt-0.5">{n.message}</p>
                  </div>
                  <Pill tone={n.priority === 'high' ? 'danger' : n.priority === 'normal' ? 'amber' : 'neutral'}>
                    {n.category}
                  </Pill>
                </button>
              ))}
            </div>
          )}
        </div>
      </Modal>

      {/* Universal Context-Aware Voice Assistant */}
      {section !== 'settings' && (
        <VoiceAssistant
          data={workspace}
          viewer={viewer}
          activeSection={section}
          aiStatus={aiStatus}
          onUpdate={handleUpdateWorkspace}
          onToast={showToast}
        />
      )}

      {/* SOS Modal (Family workspace only) */}
      {!isFriends && (
        <SOSModal
          open={sosOpen}
          onClose={() => setSosOpen(false)}
          data={workspace}
          viewer={viewer}
          onUpdate={handleUpdateWorkspace}
          onToast={showToast}
        />
      )}

      {/* Unified Workspace-Scoped Search (Cmd/Ctrl+K) */}
      <UnifiedSearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        data={workspace}
        viewer={viewer}
        onNavigate={setSection}
      />

      {/* Create New Friends Group Modal */}
      <Modal
        open={newGroupOpen}
        onClose={() => setNewGroupOpen(false)}
        title="Create a Friend Group"
        subtitle="Friends groups are completely isolated from your Family Vault, GPS, finances, and private events."
      >
        <form onSubmit={handleCreateFriendsGroup} className="space-y-3">
          <div>
            <Label>Group name</Label>
            <input
              className={inputCls}
              value={newGroupName}
              onChange={(e) => setNewGroupName(e.target.value)}
              placeholder="e.g., College Friends, Gym Buddies, Travel Crew"
              required
            />
          </div>
          <div>
            <Label>Category</Label>
            <select
              className={inputCls}
              value={newGroupCategory}
              onChange={(e) => setNewGroupCategory(e.target.value as Family['groupCategory'])}
            >
              <option value="college">College Friends</option>
              <option value="school">School Friends</option>
              <option value="gym">Gym Buddies</option>
              <option value="gaming">Gaming Squad</option>
              <option value="travel">Travel Group</option>
              <option value="custom">Custom Group</option>
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setNewGroupOpen(false)} className={btnSecondary}>Cancel</button>
            <button type="submit" className={btnPrimary}>Create Group</button>
          </div>
        </form>
      </Modal>

      {/* Minimal Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-36 lg:bottom-20 right-4 sm:right-6 z-50 animate-subtle"
        >
          <div
            className={`px-4 py-2.5 rounded-xl text-xs font-medium shadow-panel border ${
              toast.type === 'error'
                ? 'bg-danger-soft text-danger border-danger/30'
                : toast.type === 'info'
                ? 'bg-surface text-ink border-line'
                : 'bg-ink text-bg border-ink'
            }`}
          >
            {toast.msg}
          </div>
        </div>
      )}
    </div>
  );
};

export default App;

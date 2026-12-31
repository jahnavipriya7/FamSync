export type NavSection =
  | 'calendar'
  | 'tasks'
  | 'timetable'
  | 'memories'
  | 'wall'
  | 'connect'
  | 'hangouts'
  | 'wishlist'
  | 'challenges'
  | 'trips'
  | 'education'
  | 'routines'
  | 'finances'
  | 'vault'
  | 'announcements'
  | 'polls'
  | 'ai'
  | 'settings';

export type WorkspaceType = 'family' | 'friends';

export type MemberRole = 'admin' | 'adult' | 'child';
export type ThemeMode = 'light' | 'dark' | 'system';
export type RecurrenceRule = 'none' | 'daily' | 'weekly' | 'monthly' | 'yearly';
export type EventVisibility = 'family' | 'selected' | 'private' | 'busy_only';
export type RSVPStatus = 'going' | 'maybe' | 'declined' | 'pending';

export interface UserAccount {
  id: string;
  name: string;
  email: string;
  passwordHash?: string; // local Web Crypto PBKDF2 hash only (never plaintext)
  passwordSalt?: string;
  familyIds: string[];
  activeFamilyId?: string;
  provider: 'local' | 'firebase';
  createdAt: string;
}

export interface FamilyPermissions {
  childrenCanViewFinance: boolean;
  childrenCanViewVault: boolean;
  childrenCanCreateSharedEvents: boolean;
  parentsCanViewChildPersonalEvents: boolean;
  parentsCanViewChildTimetable: boolean;
  parentsCanManageChildLocation: boolean;
  adultsCanManageBudget: boolean;
}

export interface NotificationPreferences {
  calendar: boolean;
  tasks: boolean;
  birthdays: boolean;
  sos: boolean;
  requests: boolean;
  polls: boolean;
  expenses: boolean;
  documents: boolean;
  announcements: boolean;
  challenges: boolean;
  trips: boolean;
  analogSunset: boolean;
}

export interface InviteToken {
  token: string;
  email?: string;
  role: MemberRole;
  createdByMemberId: string;
  createdAt: string;
  expiresAt: string; // ISO
  revoked: boolean;
  acceptedByUserIds: string[];
  label?: string;
}

export type WidgetId =
  | 'today_events'
  | 'my_tasks'
  | 'family_tasks'
  | 'birthdays'
  | 'availability'
  | 'announcements'
  | 'budget_summary'
  | 'memories'
  | 'sos_shortcut';

export interface WidgetConfig {
  id: WidgetId;
  label: string;
  enabled: boolean;
  order: number;
  size: 'compact' | 'wide';
}

export interface Family {
  id: string;
  name: string;
  workspaceType?: WorkspaceType; // undefined treated as 'family' for backward compatibility
  groupCategory?: 'family' | 'college' | 'school' | 'gym' | 'gaming' | 'travel' | 'custom';
  inviteCode: string;
  inviteTokens?: InviteToken[];
  showTimetableInFriends?: boolean;
  city?: string;
  currency: string;
  currencySymbol: string;
  primaryAdminUserId: string;
  primaryAdminMemberId: string;
  createdAt: string;
  permissions: FamilyPermissions;
  isSample?: boolean;
}

export interface EmergencyProfile {
  bloodGroup?: string;
  allergies?: string;
  medicalConditions?: string;
  medications?: string;
  insuranceProvider?: string;
  insurancePolicyNumber?: string;
  doctorName?: string;
  doctorPhone?: string;
  notes?: string;
}

export interface FamilyMember {
  id: string;
  familyId: string;
  userId?: string;
  name: string;
  relation: string;
  role: MemberRole;
  isPrimaryAdmin?: boolean;
  age?: number;
  email?: string;
  phone?: string;
  birthday?: string; // YYYY-MM-DD
  anniversary?: string; // YYYY-MM-DD
  color: string; // muted hex dot color
  initials: string;
  emergencyProfile?: EmergencyProfile;
  joinedAt: string;
  isSample?: boolean;
}

export interface CalendarEvent {
  id: string;
  familyId: string;
  title: string;
  description?: string;
  location?: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  allDay?: boolean;
  category: 'family' | 'personal' | 'school' | 'work' | 'medical' | 'birthday' | 'anniversary' | 'trip' | 'errand';
  visibility: EventVisibility;
  visibleToMemberIds: string[]; // used when visibility === 'selected'
  participantMemberIds: string[];
  rsvp: Record<string, RSVPStatus>;
  recurrence: RecurrenceRule;
  reminderMinutes: number;
  createdByMemberId: string;
  linkedTripId?: string;
  linkedTaskId?: string;
  linkedRequestId?: string;
  cancelled?: boolean;
  createdAt: string;
  isSample?: boolean;
}

export interface TaskComment {
  id: string;
  memberId: string;
  text: string;
  createdAt: string;
}

export interface TaskItem {
  id: string;
  familyId: string;
  title: string;
  notes?: string;
  scope: 'personal' | 'assigned' | 'shared';
  ownerMemberId: string; // creator / personal owner
  assignedMemberIds: string[]; // empty for claimable shared tasks
  claimedByMemberId?: string;
  dueDate?: string; // YYYY-MM-DD
  dueTime?: string; // HH:mm
  priority: 'low' | 'medium' | 'high';
  completed: boolean;
  completedAt?: string;
  completedByMemberId?: string;
  reminderMinutes?: number;
  rotationMemberIds?: string[];
  rotationCadence?: 'weekly' | 'biweekly' | 'monthly';
  rotationIndex?: number;
  comments: TaskComment[];
  createdAt: string;
  isSample?: boolean;
}

export interface TimetableSlot {
  id: string;
  familyId: string;
  memberId: string;
  dayOfWeek: number; // 0=Sun..6=Sat
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  title: string;
  type:
    | 'school'
    | 'college'
    | 'mathematics'
    | 'laboratory'
    | 'work'
    | 'coaching'
    | 'tuition'
    | 'gym'
    | 'sports'
    | 'appointment'
    | 'custom';
  location?: string;
  instructor?: string;
  notes?: string;
  recurrence?: 'weekly' | 'biweekly' | 'once';
  specificDate?: string;
  visibleToFamily: boolean;
  isSample?: boolean;
}

export interface AcademicItem {
  id: string;
  familyId: string;
  memberId: string;
  type: 'exam' | 'assignment' | 'project' | 'holiday' | 'ptm' | 'study';
  subject: string;
  title: string;
  date: string; // YYYY-MM-DD
  time?: string;
  notes?: string;
  completed: boolean;
  createdAt: string;
  isSample?: boolean;
}

export interface MemoryAlbum {
  id: string;
  familyId: string;
  title: string;
  description?: string;
  location?: string;
  tripDate?: string; // YYYY-MM-DD
  visibility: 'family' | 'selected' | 'private';
  allowedMemberIds: string[];
  createdByMemberId: string;
  createdAt: string;
  isSample?: boolean;
}

export interface FamilyMemory {
  id: string;
  familyId: string;
  albumId?: string;
  type: 'photo' | 'milestone' | 'birthday' | 'anniversary' | 'trip';
  title: string;
  caption: string;
  date: string; // YYYY-MM-DD
  location?: string;
  authorMemberId: string;
  mediaStorageId?: string; // IndexedDB key or Firebase Storage path
  mediaType?: string;
  remoteUrl?: string;
  visibility: 'family' | 'selected' | 'private';
  allowedMemberIds: string[];
  createdAt: string;
  isSample?: boolean;
}

export type AvailabilityStatus =
  | 'At home'
  | 'At work'
  | 'At college'
  | 'Busy'
  | 'Sleeping'
  | 'Travelling'
  | 'Available'
  | 'Coming home'
  | 'Running late'
  | 'Need a pickup'
  | 'Reached safely'
  | 'Available to talk';

export interface MemberAvailability {
  memberId: string;
  status: AvailabilityStatus;
  note?: string;
  expectedReturnTime?: string; // HH:mm
  updatedAt: string;
}

export interface LocationSharingState {
  memberId: string;
  enabled: boolean;
  paused: boolean;
  shareWithMemberIds: string[];
  temporaryUntil?: string; // ISO
  lat?: number;
  lng?: number;
  accuracyM?: number;
  label?: string;
  lastUpdatedAt?: string;
}

export interface FamilyRequest {
  id: string;
  familyId: string;
  type: 'pickup' | 'ride' | 'appointment' | 'household' | 'other';
  title: string;
  fromLocation?: string;
  destination?: string;
  requestedDate: string; // YYYY-MM-DD
  requestedTime: string; // HH:mm
  notes?: string;
  requesterMemberId: string;
  volunteerMemberId?: string;
  status: 'open' | 'accepted' | 'in_progress' | 'completed';
  linkedEventId?: string;
  createdAt: string;
  isSample?: boolean;
}

export interface EmergencyContact {
  id: string;
  familyId: string;
  name: string;
  relation: string;
  phone: string;
  email?: string;
  notifyOnSOS: boolean;
  isPrimary?: boolean;
  isSample?: boolean;
}

export interface EmergencyIncident {
  id: string;
  familyId: string;
  triggeredByMemberId: string;
  triggeredAt: string;
  status: 'active' | 'resolved' | 'false_alarm';
  resolvedAt?: string;
  locationLabel?: string;
  lat?: number;
  lng?: number;
  notifiedContactIds: string[];
  recordingStorageId?: string;
  recordingMimeType?: string;
  notes?: string;
}

export type ExpenseCategory =
  | 'Groceries'
  | 'Housing'
  | 'Utilities'
  | 'Education'
  | 'Healthcare'
  | 'Transport'
  | 'Dining'
  | 'Travel'
  | 'Subscriptions'
  | 'Household'
  | 'Other';

export type ExpenseSplitMode = 'none' | 'equal' | 'custom' | 'percentage';

export interface Expense {
  id: string;
  familyId: string;
  title: string;
  amount: number;
  type: 'expense' | 'income';
  category: ExpenseCategory | 'Salary' | 'Other Income';
  date: string; // YYYY-MM-DD
  ownerMemberId: string; // paidBy member ID
  description?: string;
  isRecurring: boolean;
  billDueDate?: string;
  paid: boolean;
  receiptStorageId?: string;
  receiptFileName?: string;
  linkedTripName?: string;
  linkedTripId?: string;
  splitMode?: ExpenseSplitMode;
  splitMemberIds?: string[];
  splits?: Record<string, number>; // memberId -> owed amount
  splitPercentages?: Record<string, number>; // memberId -> percent (0..100)
  isSettlement?: boolean;
  settledFromMemberId?: string;
  settledToMemberId?: string;
  createdAt: string;
  isSample?: boolean;
}

export interface BudgetPlan {
  id: string;
  familyId: string;
  month: string; // YYYY-MM
  totalLimit: number;
  categoryLimits: Partial<Record<ExpenseCategory, number>>;
  isSample?: boolean;
}

export interface SavingsGoal {
  id: string;
  familyId: string;
  title: string;
  targetAmount: number;
  currentAmount: number;
  targetDate?: string;
  createdAt: string;
  isSample?: boolean;
}

export interface SubscriptionItem {
  id: string;
  familyId: string;
  name: string;
  amount: number;
  frequency: 'monthly' | 'quarterly' | 'yearly';
  nextRenewalDate: string; // YYYY-MM-DD
  category: string;
  responsibleMemberId: string;
  active: boolean;
  notes?: string;
  createdAt: string;
  isSample?: boolean;
}

export type DocumentCategory =
  | 'Identity'
  | 'Birth Certificate'
  | 'Passport'
  | 'Driving Licence'
  | 'Educational'
  | 'Insurance'
  | 'Property'
  | 'Financial'
  | 'Medical'
  | 'Other';

export interface DocumentAccessLog {
  id: string;
  memberId: string;
  memberName: string;
  action: 'viewed' | 'downloaded' | 'uploaded' | 'unlocked';
  timestamp: string;
}

export interface VaultDocument {
  id: string;
  familyId: string;
  title: string;
  category: DocumentCategory;
  ownerMemberId?: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  storageBackend: 'indexeddb' | 'firebase' | 'sample';
  storageRefId?: string;
  downloadUrl?: string;
  expiryDate?: string;
  tags: string[];
  notes?: string;
  sensitive: boolean; // requires password reauthentication to view/download
  accessRoles: MemberRole[];
  allowedMemberIds: string[];
  accessLog: DocumentAccessLog[];
  uploadedByMemberId: string;
  uploadedAt: string;
  isSample?: boolean;
}

export interface Announcement {
  id: string;
  familyId: string;
  title: string;
  message: string;
  authorMemberId: string;
  pinned: boolean;
  expiresAt?: string; // YYYY-MM-DD
  acknowledgedByIds: string[];
  attachmentName?: string;
  attachmentStorageId?: string;
  createdAt: string;
  isSample?: boolean;
}

export interface PollOption {
  id: string;
  label: string;
  voterMemberIds: string[];
}

export interface PollComment {
  id: string;
  memberId: string;
  text: string;
  createdAt: string;
}

export interface FamilyPoll {
  id: string;
  familyId: string;
  question: string;
  category: 'outing' | 'restaurant' | 'destination' | 'movie' | 'activity' | 'date' | 'purchase' | 'decision';
  options: PollOption[];
  deadline: string; // YYYY-MM-DD
  eligibleRoles: MemberRole[];
  createdByMemberId: string;
  closed: boolean;
  anonymous?: boolean;
  allowMultiple?: boolean;
  pollType?: 'single' | 'multiple' | 'ranked' | 'yesno' | 'date';
  comments?: PollComment[];
  linkedTripId?: string;
  convertedEventId?: string;
  convertedTripActivityId?: string;
  createdAt: string;
  isSample?: boolean;
}

export interface NotificationItem {
  id: string;
  familyId: string;
  category: keyof NotificationPreferences;
  priority: 'low' | 'normal' | 'high';
  title: string;
  message: string;
  timestamp: string;
  targetSection: NavSection;
  read: boolean;
}

export type ChallengeMode = 'challenge' | 'goal';
export type ChallengeCategory =
  | 'fitness'
  | 'steps'
  | 'running'
  | 'sports'
  | 'academic'
  | 'subject_marks'
  | 'reading'
  | 'productivity'
  | 'gaming'
  | 'household'
  | 'personal'
  | 'custom';

export type ChallengeDuration = 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'yearly' | 'custom' | 'ongoing';
export type ChallengeRecurrence = 'none' | 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'yearly';
export type ChallengeFormat = 'individual' | 'team' | 'collaborative';
export type ChallengeVerification = 'manual' | 'evidence' | 'participant_confirm' | 'admin_moderation';

export interface ChallengeProgressEntry {
  id: string;
  periodId: string;
  memberId: string;
  value: number; // delta or score entry
  note?: string;
  evidenceRef?: string;
  verified: boolean;
  verifiedByMemberIds: string[];
  disputed?: boolean;
  disputeReason?: string;
  createdAt: string;
}

export interface ChallengePeriod {
  id: string;
  label: string; // e.g., "Week of Dec 28" or "Dec 2026"
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  status: 'upcoming' | 'active' | 'completed';
  winnerMemberIds: string[];
  totalsByMember: Record<string, number>;
  completedAt?: string;
}

export interface ChallengeRewardChange {
  id: string;
  proposedByMemberId: string;
  proposedAt: string;
  previousReward: string;
  newReward: string;
  previousStake?: string;
  newStake?: string;
  previousRules?: string;
  newRules?: string;
  reason?: string;
  approvals: Record<string, 'pending' | 'accepted' | 'rejected'>;
  status: 'pending' | 'approved' | 'rejected';
}

export interface ChallengeMilestone {
  percent: number;
  label: string;
  reachedByMemberIds: string[];
}

export interface ChallengeOrGoal {
  id: string;
  familyId: string;
  mode: ChallengeMode;
  title: string;
  description?: string;
  category: ChallengeCategory;
  rules?: string;
  format: ChallengeFormat;
  duration: ChallengeDuration;
  recurrence: ChallengeRecurrence;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  participantMemberIds: string[];
  targetValue: number;
  unit: string; // e.g. 'steps', 'books', 'km', 'marks', 'tasks', 'minutes'
  metricMode: 'sum' | 'highest' | 'count' | 'first_to_target';
  winningCriteria: string;
  tieBreaker?: string;
  reward: string;
  friendlyStake?: string; // strictly non-monetary
  verificationMethod: ChallengeVerification;
  reminderDay?: string; // e.g., 'Sunday'
  currentPeriodId: string;
  periods: ChallengePeriod[];
  entries: ChallengeProgressEntry[];
  milestones: ChallengeMilestone[];
  rewardChanges: ChallengeRewardChange[];
  disputes: { id: string; memberId: string; message: string; resolved: boolean; createdAt: string }[];
  status: 'upcoming' | 'active' | 'completed';
  createdByMemberId: string;
  createdAt: string;
  isSample?: boolean;
}

export interface TripItineraryItem {
  id: string;
  dayDate: string; // YYYY-MM-DD
  startTime?: string;
  title: string;
  location?: string;
  notes?: string;
}

export interface TripActivity {
  id: string;
  title: string;
  suggestedByMemberId: string;
  date?: string;
  estimatedCost?: number;
  voterMemberIds: string[];
  status: 'suggested' | 'approved';
  linkedEventId?: string;
}

export interface TripPackingItem {
  id: string;
  label: string;
  assignedMemberId?: string;
  packed: boolean;
}

export interface TripExpenseEstimate {
  id: string;
  category: string;
  label: string;
  amount: number;
}

export interface TripPlan {
  id: string;
  familyId: string;
  title: string;
  destination: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  participantMemberIds: string[];
  budgetLimit?: number;
  accommodation?: string;
  transport?: string;
  bookingNotes?: string;
  itinerary: TripItineraryItem[];
  activities: TripActivity[];
  packingList: TripPackingItem[];
  estimates: TripExpenseEstimate[];
  albumId?: string;
  status: 'planning' | 'upcoming' | 'completed';
  createdByMemberId: string;
  createdAt: string;
  isSample?: boolean;
}

export interface AnalogSunsetStep {
  id: string;
  label: string;
  optional?: boolean;
  reminderTime?: string; // HH:mm
}

export interface AnalogSunsetMemberPref {
  enabled: boolean;
  mode: 'daily' | 'weekdays' | 'custom';
  startTime: string; // HH:mm e.g. '20:30'
  weekendStartTime: string; // HH:mm e.g. '21:30'
  endTime: string; // HH:mm e.g. '06:30'
  activeDays: number[]; // 0=Sun..6=Sat
  remindersEnabled: boolean;
  manualOverride?: 'on' | 'off' | null;
}

export interface AnalogSunsetConfig {
  sharedFamilyParticipation: boolean;
  steps: AnalogSunsetStep[];
  memberPrefs: Record<string, AnalogSunsetMemberPref>;
  completionsByDate: Record<string, Record<string, string[]>>; // YYYY-MM-DD -> memberId -> stepIds[]
}

export type AIActionType =
  | 'add_event'
  | 'add_task'
  | 'add_timetable_slot'
  | 'add_expense'
  | 'add_announcement'
  | 'add_poll'
  | 'add_request'
  | 'add_challenge'
  | 'log_challenge_progress'
  | 'add_wishlist'
  | 'delete_event'
  | 'delete_task'
  | 'delete_timetable_slot';

export interface AIProposedAction {
  id: string;
  type: AIActionType;
  label: string;
  summary: string;
  payload: Record<string, any>;
  status: 'pending' | 'confirmed' | 'cancelled';
}

export interface AIDataCard {
  title: string;
  items: { label: string; value: string; hint?: string }[];
}

export interface AIChatMessage {
  id: string;
  familyId: string;
  memberId: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  source?: 'gemini-live' | 'local-engine';
  dataCards?: AIDataCard[];
  proposedActions?: AIProposedAction[];
}

export type WishlistCategory =
  | 'product'
  | 'gadget'
  | 'book'
  | 'clothing'
  | 'experience'
  | 'travel'
  | 'activity'
  | 'gift'
  | 'custom';

export interface WishlistItem {
  id: string;
  familyId: string;
  ownerMemberId: string; // intended recipient
  name: string;
  description?: string;
  url?: string;
  imageUrl?: string;
  estimatedPrice?: number;
  priority: 'low' | 'medium' | 'high';
  category: WishlistCategory;
  occasion?: string; // e.g., 'Birthday', 'Anniversary'
  desiredDate?: string; // YYYY-MM-DD
  visibility: 'shared' | 'personal';
  /** Secret gift reservation — strictly hidden from `ownerMemberId` */
  reservedByMemberId?: string;
  purchased?: boolean;
  contributors?: { memberId: string; amount: number }[];
  createdAt: string;
  isSample?: boolean;
}

export interface HangoutPlan {
  id: string;
  familyId: string;
  title: string;
  activityType: 'movie' | 'dinner' | 'restaurant' | 'shopping' | 'sports' | 'gaming' | 'outing' | 'birthday' | 'custom';
  preferredDate: string; // YYYY-MM-DD
  preferredTime: string; // HH:mm
  locationSuggestion?: string;
  budgetPerPerson?: number;
  invitedMemberIds: string[];
  rsvp: Record<string, RSVPStatus>;
  status: 'planning' | 'confirmed' | 'cancelled';
  spontaneous?: boolean;
  linkedEventId?: string;
  createdByMemberId: string;
  createdAt: string;
  isSample?: boolean;
}

export interface TimeCapsule {
  id: string;
  familyId: string;
  title: string;
  description?: string;
  unlockDate: string; // YYYY-MM-DD
  createdByMemberId: string;
  participantMemberIds: string[];
  visibility: 'family' | 'selected' | 'private';
  contributions: {
    id: string;
    memberId: string;
    message: string;
    prediction?: string;
    createdAt: string;
  }[];
  createdAt: string;
  isSample?: boolean;
}

export interface LifeChapter {
  id: string;
  familyId: string;
  title: string;
  category: 'school' | 'college' | 'career' | 'travel' | 'milestone' | 'growth' | 'custom';
  startDate: string;
  endDate?: string;
  notes?: string;
  ownerMemberId: string;
  visibility: 'private' | 'family' | 'selected';
  highlightIds?: string[]; // references to memory/event IDs
  createdAt: string;
  isSample?: boolean;
}

export interface WellbeingState {
  hydrationTargetGlasses: number;
  hydrationByDate: Record<string, Record<string, number>>; // YYYY-MM-DD -> memberId -> glasses
  gratitudeEntries: { id: string; memberId: string; date: string; text: string; visibility: 'private' | 'family'; createdAt: string }[];
  moodEntries: { id: string; memberId: string; date: string; mood: 'calm' | 'happy' | 'focused' | 'tired' | 'stressed'; note?: string; shared: boolean; createdAt: string }[];
  reflections: { id: string; memberId: string; weekStart: string; achievements: string; lessons: string; priorities: string; createdAt: string }[];
  quietHours?: { enabled: boolean; startTime: string; endTime: string };
  focusSessions: { id: string; title: string; durationMin: number; hostMemberId: string; participantMemberIds: string[]; completedAt: string }[];
}

export interface CareerMilestone {
  id: string;
  familyId: string;
  memberId: string;
  type: 'application' | 'interview' | 'certification' | 'goal' | 'milestone';
  title: string;
  organization?: string;
  targetDate?: string;
  status: 'planned' | 'in_progress' | 'completed';
  notes?: string;
  createdAt: string;
  isSample?: boolean;
}

export interface SkillItem {
  id: string;
  familyId: string;
  memberId: string;
  name: string;
  category: 'coding' | 'language' | 'music' | 'sports' | 'communication' | 'custom';
  level: 'beginner' | 'intermediate' | 'advanced';
  hoursLogged: number;
  createdAt: string;
}

export interface LearningResource {
  id: string;
  familyId: string;
  title: string;
  subject: string;
  url?: string;
  notes?: string;
  addedByMemberId: string;
  createdAt: string;
}

export interface AutopilotWorkflow {
  id: string;
  familyId: string;
  name: string;
  cadence: 'weekly_sunday' | 'monthly_first' | 'daily_morning';
  summaryScope: ('calendar' | 'tasks' | 'birthdays' | 'finances' | 'challenges')[];
  enabled: boolean;
  lastRunAt?: string;
  lastSummary?: string;
  createdByMemberId: string;
  createdAt: string;
}

export interface FamilyWorkspace {
  family: Family;
  members: FamilyMember[];
  events: CalendarEvent[];
  tasks: TaskItem[];
  deletedEvents?: CalendarEvent[];
  deletedTasks?: TaskItem[];
  timetables: TimetableSlot[];
  academics: AcademicItem[];
  careerMilestones?: CareerMilestone[];
  skills?: SkillItem[];
  learningResources?: LearningResource[];
  albums: MemoryAlbum[];
  memories: FamilyMemory[];
  timeCapsules?: TimeCapsule[];
  lifeChapters?: LifeChapter[];
  availability: Record<string, MemberAvailability>;
  locations: Record<string, LocationSharingState>;
  requests: FamilyRequest[];
  hangouts?: HangoutPlan[];
  wishlist?: WishlistItem[];
  emergencyContacts: EmergencyContact[];
  emergencyIncidents: EmergencyIncident[];
  expenses: Expense[];
  budgets: BudgetPlan[];
  savingsGoals: SavingsGoal[];
  subscriptions: SubscriptionItem[];
  documents: VaultDocument[];
  announcements: Announcement[];
  polls: FamilyPoll[];
  challenges?: ChallengeOrGoal[];
  trips?: TripPlan[];
  analogSunset?: AnalogSunsetConfig;
  wellbeing?: WellbeingState;
  autopilot?: AutopilotWorkflow[];
  readNotificationIds: string[];
  notificationPreferences: NotificationPreferences;
  widgetOrder: WidgetConfig[];
  aiHistory: AIChatMessage[];
}

export type NavSection =
  | 'calendar'
  | 'tasks'
  | 'timetable'
  | 'memories'
  | 'connect'
  | 'finances'
  | 'vault'
  | 'announcements'
  | 'polls'
  | 'ai'
  | 'settings';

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
  inviteCode: string;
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

export interface Expense {
  id: string;
  familyId: string;
  title: string;
  amount: number;
  type: 'expense' | 'income';
  category: ExpenseCategory | 'Salary' | 'Other Income';
  date: string; // YYYY-MM-DD
  ownerMemberId: string;
  description?: string;
  isRecurring: boolean;
  billDueDate?: string;
  paid: boolean;
  receiptStorageId?: string;
  receiptFileName?: string;
  linkedTripName?: string;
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

export interface FamilyPoll {
  id: string;
  familyId: string;
  question: string;
  category: 'outing' | 'restaurant' | 'destination' | 'movie' | 'activity' | 'decision';
  options: PollOption[];
  deadline: string; // YYYY-MM-DD
  eligibleRoles: MemberRole[];
  createdByMemberId: string;
  closed: boolean;
  convertedEventId?: string;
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

export type AIActionType =
  | 'add_event'
  | 'add_task'
  | 'add_timetable_slot'
  | 'add_expense'
  | 'add_announcement'
  | 'add_poll'
  | 'add_request'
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

export interface FamilyWorkspace {
  family: Family;
  members: FamilyMember[];
  events: CalendarEvent[];
  tasks: TaskItem[];
  timetables: TimetableSlot[];
  academics: AcademicItem[];
  albums: MemoryAlbum[];
  memories: FamilyMemory[];
  availability: Record<string, MemberAvailability>;
  locations: Record<string, LocationSharingState>;
  requests: FamilyRequest[];
  emergencyContacts: EmergencyContact[];
  emergencyIncidents: EmergencyIncident[];
  expenses: Expense[];
  budgets: BudgetPlan[];
  savingsGoals: SavingsGoal[];
  subscriptions: SubscriptionItem[];
  documents: VaultDocument[];
  announcements: Announcement[];
  polls: FamilyPoll[];
  readNotificationIds: string[];
  notificationPreferences: NotificationPreferences;
  widgetOrder: WidgetConfig[];
  aiHistory: AIChatMessage[];
}

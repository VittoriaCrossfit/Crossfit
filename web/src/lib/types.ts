// Tipos de los DTOs de la API (JSON en camelCase; enums como texto).

export type Role = 'Admin' | 'Coach' | 'Nutritionist' | 'Athlete';
export type Gender = 'Male' | 'Female' | 'Other';
export type AthleteLevel = 'Beginner' | 'Intermediate' | 'Advanced' | 'Competitor';
export type MembershipPeriod = 'Monthly' | 'Quarterly' | 'Annual';
export type MembershipStatus = 'Active' | 'Expired' | 'Cancelled' | 'PendingPayment';
export type PaymentMethod = 'Cash' | 'Transfer' | 'Card' | 'Stripe' | 'MercadoPago';
export type PaymentStatus = 'Paid' | 'Pending' | 'Overdue' | 'Cancelled';
export type SessionStatus = 'Scheduled' | 'Cancelled';
export type ReservationStatus = 'Confirmed' | 'Pending' | 'Cancelled';
export type CheckInMethod = 'QR' | 'Manual';
export type ExerciseCategory = 'Strength' | 'Gymnastics';
export type ExerciseUnit = 'Kg' | 'Reps';
export type WodType = 'Strength' | 'Metcon' | 'Gymnastics' | 'Weightlifting' | 'Endurance' | 'Mobility';
export type WodLevel = 'All' | 'Beginner' | 'Intermediate' | 'Advanced';
export type ScoreType = 'ForTime' | 'Amrap' | 'Reps' | 'Load' | 'None';
export type Division = 'RX' | 'Scaled';
export type PrSource = 'Log' | 'WodResult' | 'MaxRepTest' | 'Manual';
export type HarvardClassification = 'Excellent' | 'Good' | 'Average' | 'LowAverage' | 'Poor';
export type MaxRepExercise = 'PullUps' | 'PushUps' | 'SitUps' | 'Burpees' | 'AirSquats' | 'Dips';
export type PhotoAngle = 'Front' | 'LeftProfile' | 'RightProfile' | 'Back';
export type AlertType = 'Attendance' | 'BodyFat' | 'Weight' | 'MuscleMass' | 'Strength' | 'Payment' | 'Membership';
export type AlertSeverity = 'Positive' | 'Info' | 'Warning' | 'Critical';
export type AlertAudience = 'All' | 'Coach' | 'Nutritionist' | 'Admin';
export type InsightKind = 'Performance' | 'Nutrition';
export type PromotionAudience = 'All' | 'Athletes' | 'Public';
export type WodGoal = 'General' | 'Strength' | 'Endurance' | 'FatLoss' | 'Gymnastics' | 'Weightlifting' | 'Mobility';

/** Fechas "YYYY-MM-DD" (DateOnly), horas "HH:mm:ss" (TimeOnly) y fechas-hora ISO (DateTime). */
export type DateOnly = string;
export type TimeOnly = string;
export type IsoDateTime = string;

export interface Paged<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

// ---------------------------------------------------------------- Auth / usuarios
export interface User {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  fullName: string;
  role: Role;
  phone?: string | null;
  isActive: boolean;
  branchId?: string | null;
  avatarUrl?: string | null;
  createdAt: IsoDateTime;
  lastLoginAt?: IsoDateTime | null;
}

export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  expiresAt: IsoDateTime;
  user: User;
}

export interface MessageResponse {
  message: string;
  devResetLink?: string | null;
}

export interface CreateUserResponse {
  user: User;
  temporaryPassword?: string | null;
}

export interface AuditLog {
  id: number;
  userId?: string | null;
  action: string;
  entity: string;
  entityId?: string | null;
  details?: string | null;
  ip?: string | null;
  createdAt: IsoDateTime;
}

export interface StaffMember {
  id: string;
  fullName: string;
  role: Role;
  avatarUrl?: string | null;
}

// ---------------------------------------------------------------- Atletas
export interface AthleteListItem {
  id: string;
  fullName: string;
  email: string;
  phone?: string | null;
  isActive: boolean;
  avatarUrl?: string | null;
  level: AthleteLevel;
  coachName?: string | null;
  nutritionistName?: string | null;
  lastAttendance?: DateOnly | null;
  trainingActive: boolean;
  membershipEndDate?: DateOnly | null;
  hasActiveMembership: boolean;
}

export interface MedicalInfo {
  injuries?: string | null;
  physicalRestrictions?: string | null;
  allergies?: string | null;
  medications?: string | null;
  observations?: string | null;
  updatedAt?: IsoDateTime | null;
}

export interface AthleteProfile {
  id: string;
  firstName: string;
  lastName: string;
  fullName: string;
  email: string;
  phone?: string | null;
  isActive: boolean;
  avatarUrl?: string | null;
  birthDate?: DateOnly | null;
  age?: number | null;
  gender?: Gender | null;
  address?: string | null;
  emergencyContactName?: string | null;
  emergencyContactPhone?: string | null;
  emergencyContactRelation?: string | null;
  bloodType?: string | null;
  heightCm?: number | null;
  level: AthleteLevel;
  goal?: string | null;
  coachId?: string | null;
  coachName?: string | null;
  nutritionistId?: string | null;
  nutritionistName?: string | null;
  checkInCode: string;
  joinedOn: DateOnly;
  medical?: MedicalInfo | null;
}

export interface PrBrief {
  exercise: string;
  reps?: number | null;
  value: number;
  unit: string;
  achievedOn: DateOnly;
}

export interface HarvardBrief {
  date: DateOnly;
  result: number;
  classification: HarvardClassification;
  classificationLabel: string;
}

export interface LastWodBrief {
  wodId: string;
  name: string;
  date: DateOnly;
  score: string;
  division: Division;
}

export interface MembershipBrief {
  id: string;
  plan: string;
  startDate: DateOnly;
  endDate: DateOnly;
  status: MembershipStatus;
  daysLeft: number;
  includesNutrition: boolean;
}

export interface BodyBrief {
  date: DateOnly;
  weightKg: number;
  bodyFatPct?: number | null;
  muscleMassKg?: number | null;
  bmi?: number | null;
  weightDelta?: number | null;
  bodyFatDelta?: number | null;
  muscleDelta?: number | null;
}

export interface AthleteSummary {
  id: string;
  fullName: string;
  firstName: string;
  avatarUrl?: string | null;
  level: AthleteLevel;
  levelLabel: string;
  age?: number | null;
  heightCm?: number | null;
  goal?: string | null;
  coachName?: string | null;
  nutritionistName?: string | null;
  body?: BodyBrief | null;
  topPrs: PrBrief[];
  attendanceThisMonth: number;
  lastHarvard?: HarvardBrief | null;
  lastWod?: LastWodBrief | null;
  membership?: MembershipBrief | null;
}

export interface MonthPoint {
  month: string;
  label: string;
  attendance: number;
  workouts: number;
  prs: number;
  weightKg?: number | null;
  bodyFatPct?: number | null;
  muscleMassKg?: number | null;
  harvard?: number | null;
}

export interface WeekPoint {
  weekStart: DateOnly;
  label: string;
  count: number;
}

export interface AttendanceStats {
  week: number;
  month: number;
  year: number;
  streakWeeks: number;
  averagePerWeek: number;
  lastAttendance?: DateOnly | null;
  weekly: WeekPoint[];
}

// ---------------------------------------------------------------- Sucursales / horarios / clases
export interface Branch {
  id: string;
  name: string;
  address?: string | null;
  phone?: string | null;
  email?: string | null;
  isActive: boolean;
  checkInQr?: string | null;
}

export interface Schedule {
  id: string;
  branchId: string;
  branchName: string;
  name: string;
  dayOfWeek: number;
  startTime: TimeOnly;
  endTime: TimeOnly;
  capacity: number;
  coachId?: string | null;
  coachName?: string | null;
  isActive: boolean;
}

export interface MyReservation {
  id: string;
  status: ReservationStatus;
  waitlistPosition?: number | null;
}

export interface ClassSession {
  id: string;
  date: DateOnly;
  startTime: TimeOnly;
  endTime: TimeOnly;
  name: string;
  branchId: string;
  branchName: string;
  coachId?: string | null;
  coachName?: string | null;
  capacity: number;
  confirmed: number;
  waitlist: number;
  status: SessionStatus;
  isPast: boolean;
  myReservation?: MyReservation | null;
}

export interface Reservation {
  id: string;
  sessionId: string;
  date: DateOnly;
  startTime: TimeOnly;
  endTime: TimeOnly;
  className: string;
  athleteId: string;
  athleteName: string;
  status: ReservationStatus;
  waitlistPosition?: number | null;
  createdAt: IsoDateTime;
}

export interface RosterItem {
  reservationId: string;
  athleteId: string;
  athleteName: string;
  avatarUrl?: string | null;
  status: ReservationStatus;
  waitlistPosition?: number | null;
  checkedIn: boolean;
}

// ---------------------------------------------------------------- Asistencia
export interface Attendance {
  id: string;
  athleteId: string;
  athleteName: string;
  date: DateOnly;
  time: TimeOnly;
  method: CheckInMethod;
  sessionId?: string | null;
  className?: string | null;
}

export interface CheckInResult {
  attendance: Attendance;
  alreadyRegistered: boolean;
  avatarUrl?: string | null;
  membership?: MembershipBrief | null;
  membershipOk: boolean;
  message: string;
}

// ---------------------------------------------------------------- WODs / resultados / PRs
export interface Exercise {
  id: number;
  name: string;
  category: ExerciseCategory;
  unit: ExerciseUnit;
}

export interface WodResult {
  id: string;
  wodId: string;
  wodName: string;
  date: DateOnly;
  wodType: WodType;
  scoreType: ScoreType;
  athleteId: string;
  athleteName: string;
  timeSeconds?: number | null;
  weightKg?: number | null;
  rounds?: number | null;
  reps?: number | null;
  division: Division;
  notes?: string | null;
  score: string;
  rank?: number | null;
}

export interface Wod {
  id: string;
  date: DateOnly;
  name: string;
  type: WodType;
  description: string;
  timeCapMinutes?: number | null;
  level: WodLevel;
  scoreType: ScoreType;
  exerciseId?: number | null;
  exerciseName?: string | null;
  repScheme?: number | null;
  sortOrder: number;
  isPublished: boolean;
  aiGenerated: boolean;
  createdByName?: string | null;
  resultsCount: number;
  myResult?: WodResult | null;
}

export interface SaveWodRequest {
  date: DateOnly;
  name: string;
  type: WodType;
  description: string;
  timeCapMinutes?: number | null;
  level: WodLevel;
  scoreType: ScoreType;
  exerciseId?: number | null;
  repScheme?: number | null;
  sortOrder: number;
  isPublished: boolean;
  aiGenerated: boolean;
  branchId?: string | null;
}

export interface NewPrInfo {
  id: string;
  exercise: string;
  reps?: number | null;
  value: number;
  previousValue?: number | null;
  unit: string;
}

export interface RegisterResultResponse {
  result: WodResult;
  newPr?: NewPrInfo | null;
}

export interface RepMax {
  reps: number;
  value: number;
  achievedOn: DateOnly;
}

export interface CurrentPr {
  exerciseId: number;
  exercise: string;
  category: ExerciseCategory;
  unit: ExerciseUnit;
  oneRepMax?: number | null;
  estimatedOneRepMax?: number | null;
  maxReps?: number | null;
  repMaxes: RepMax[];
  lastAchievedOn: DateOnly;
}

export interface PrHistoryItem {
  id: string;
  exerciseId: number;
  exercise: string;
  category: ExerciseCategory;
  reps?: number | null;
  value: number;
  previousValue?: number | null;
  unit: string;
  achievedOn: DateOnly;
  source: PrSource;
}

export interface RecentPr {
  id: string;
  athleteId: string;
  athleteName: string;
  exercise: string;
  reps?: number | null;
  value: number;
  previousValue?: number | null;
  unit: string;
  achievedOn: DateOnly;
}

export interface LogEntry {
  id: string;
  exerciseId: number;
  exercise: string;
  reps: number;
  weightKg?: number | null;
  performedOn: DateOnly;
  notes?: string | null;
  estimatedOneRepMax?: number | null;
}

export interface LogLiftResponse {
  entry: LogEntry;
  newPr?: NewPrInfo | null;
}

// ---------------------------------------------------------------- Pruebas físicas
export interface HarvardTest {
  id: string;
  athleteId: string;
  testDate: DateOnly;
  durationSeconds: number;
  heartRate: number;
  heartRateSecond?: number | null;
  heartRateThird?: number | null;
  result: number;
  classification: HarvardClassification;
  classificationLabel: string;
  notes?: string | null;
  formula: string;
}

export interface HarvardPreview {
  result: number;
  classification: HarvardClassification;
  classificationLabel: string;
  formula: string;
}

export interface MaxRepTest {
  id: string;
  athleteId: string;
  testDate: DateOnly;
  exercise: MaxRepExercise;
  exerciseLabel: string;
  reps: number;
  durationSeconds?: number | null;
  notes?: string | null;
  previousBest?: number | null;
  isBest: boolean;
}

export interface MaxRepSummary {
  exercise: MaxRepExercise;
  exerciseLabel: string;
  best?: number | null;
  bestDate?: DateOnly | null;
  last?: number | null;
  lastDate?: DateOnly | null;
  previous?: number | null;
  tests: number;
}

export interface PendingEvaluation {
  athleteId: string;
  athleteName: string;
  coachName?: string | null;
  lastHarvard?: DateOnly | null;
  lastMaxReps?: DateOnly | null;
  daysSince?: number | null;
  reason: string;
}

// ---------------------------------------------------------------- Nutrición
export interface Evaluation {
  id: string;
  athleteId: string;
  evaluationDate: DateOnly;
  weightKg: number;
  heightCm?: number | null;
  bmi?: number | null;
  bmiCategory?: string | null;
  bodyFatPct?: number | null;
  muscleMassKg?: number | null;
  visceralFat?: number | null;
  bodyWaterPct?: number | null;
  boneMassKg?: number | null;
  basalMetabolismKcal?: number | null;
  neckCm?: number | null;
  chestCm?: number | null;
  waistCm?: number | null;
  abdomenCm?: number | null;
  hipCm?: number | null;
  armCm?: number | null;
  thighCm?: number | null;
  calfCm?: number | null;
  observations?: string | null;
  nutritionistName?: string | null;
  weightDelta?: number | null;
  bodyFatDelta?: number | null;
  muscleDelta?: number | null;
}

export interface MetricDiff {
  key: string;
  label: string;
  unit: string;
  from?: number | null;
  to?: number | null;
  change?: number | null;
  changePct?: number | null;
  lowerIsBetter: boolean;
}

export interface Comparison {
  from: Evaluation;
  to: Evaluation;
  days: number;
  metrics: MetricDiff[];
}

export interface WeightPoint {
  date: DateOnly;
  weightKg: number;
  bodyFatPct?: number | null;
  muscleMassKg?: number | null;
  bmi?: number | null;
}

export interface Diet {
  id: string;
  athleteId: string;
  title: string;
  description?: string | null;
  fileName?: string | null;
  fileUrl?: string | null;
  contentType?: string | null;
  startDate: DateOnly;
  endDate?: DateOnly | null;
  isActive: boolean;
  nutritionistName?: string | null;
  createdAt: IsoDateTime;
}

export interface NutritionNote {
  id: string;
  athleteId: string;
  note: string;
  noteDate: DateOnly;
  authorName?: string | null;
  createdAt: IsoDateTime;
}

export interface PendingBodyEvaluation {
  athleteId: string;
  athleteName: string;
  nutritionistName?: string | null;
  lastEvaluation?: DateOnly | null;
  daysSince?: number | null;
  hasNutritionPlan: boolean;
  reason: string;
}

export interface Photo {
  id: string;
  angle: PhotoAngle;
  url: string;
  createdAt: IsoDateTime;
}

export interface PhotoSet {
  date: DateOnly;
  photos: Photo[];
}

// ---------------------------------------------------------------- Membresías / pagos
export interface Plan {
  id: string;
  name: string;
  period: MembershipPeriod;
  durationMonths: number;
  price: number;
  currency: string;
  includesNutrition: boolean;
  description?: string | null;
  benefits: string[];
  isActive: boolean;
  sortOrder: number;
  monthlyEquivalent: number;
}

export interface Membership {
  id: string;
  athleteId: string;
  athleteName: string;
  planId: string;
  planName: string;
  period: MembershipPeriod;
  startDate: DateOnly;
  endDate: DateOnly;
  status: MembershipStatus;
  price: number;
  daysLeft: number;
  includesNutrition: boolean;
  createdAt: IsoDateTime;
}

export interface Payment {
  id: string;
  athleteId: string;
  athleteName: string;
  membershipId?: string | null;
  amount: number;
  currency: string;
  method: PaymentMethod;
  methodLabel: string;
  status: PaymentStatus;
  concept: string;
  dueDate?: DateOnly | null;
  paidAt?: IsoDateTime | null;
  reference?: string | null;
  notes?: string | null;
  createdAt: IsoDateTime;
}

export interface MethodTotal {
  method: PaymentMethod;
  label: string;
  amount: number;
  count: number;
}

export interface MonthRevenue {
  month: string;
  label: string;
  paid: number;
  pending: number;
}

export interface PaymentSummary {
  paidThisMonth: number;
  paidLastMonth: number;
  pendingAmount: number;
  pendingCount: number;
  overdueAmount: number;
  overdueCount: number;
  byMethod: MethodTotal[];
  monthly: MonthRevenue[];
}

export interface CheckoutSession {
  provider: string;
  sessionId: string;
  url: string;
}

export interface Providers {
  stripe: boolean;
  mercadoPago: boolean;
}

// ---------------------------------------------------------------- Dashboards
export interface AlertBrief {
  id: string;
  athleteId?: string | null;
  athleteName?: string | null;
  type: AlertType;
  severity: AlertSeverity;
  title: string;
  message: string;
  createdAt: IsoDateTime;
  isRead: boolean;
}

export interface ClassToday {
  id: string;
  startTime: TimeOnly;
  endTime: TimeOnly;
  name: string;
  coachName?: string | null;
  capacity: number;
  confirmed: number;
  waitlist: number;
  checkedIn: number;
  status: SessionStatus;
}

export interface DayCount {
  date: DateOnly;
  label: string;
  count: number;
}

export interface LabelValue {
  label: string;
  value: number;
  count: number;
}

export interface MonthAmount {
  month: string;
  label: string;
  amount: number;
}

export interface AthleteCount {
  athleteId: string;
  athleteName: string;
  avatarUrl?: string | null;
  count: number;
  lastAttendance?: DateOnly | null;
}

export interface WodToday {
  id: string;
  name: string;
  type: WodType;
  description: string;
  timeCapMinutes?: number | null;
  level: WodLevel;
  scoreType: ScoreType;
  exerciseName?: string | null;
  resultsCount: number;
  myScore?: string | null;
}

export interface AdminDashboard {
  totalAthletes: number;
  activeAthletes: number;
  inactiveAthletes: number;
  newAthletesThisMonth: number;
  activeMemberships: number;
  expiringSoon: number;
  withoutMembership: number;
  revenueThisMonth: number;
  revenueLastMonth: number;
  pendingAmount: number;
  pendingCount: number;
  overdueAmount: number;
  overdueCount: number;
  checkInsToday: number;
  checkInsThisWeek: number;
  averageDailyAttendance: number;
  attendanceLast30Days: DayCount[];
  membershipsByPlan: LabelValue[];
  revenue: MonthAmount[];
  classesToday: ClassToday[];
  openAlerts: number;
  alerts: AlertBrief[];
  coaches: number;
  nutritionists: number;
  currency: string;
}

export interface CoachDashboard {
  activeAthletes: number;
  inactiveAthletes: number;
  averageAttendancePerWeek: number;
  prsThisMonth: number;
  pendingEvaluations: number;
  checkInsToday: number;
  todayWods: WodToday[];
  classesToday: ClassToday[];
  recentPrs: RecentPr[];
  topAttendance: AthleteCount[];
  inactive: AthleteCount[];
  weeklyAttendance: WeekPoint[];
  openAlerts: number;
  alerts: AlertBrief[];
}

export interface BodyChange {
  athleteId: string;
  athleteName: string;
  avatarUrl?: string | null;
  from: DateOnly;
  to: DateOnly;
  weightFrom: number;
  weightTo: number;
  fatFrom?: number | null;
  fatTo?: number | null;
  muscleFrom?: number | null;
  muscleTo?: number | null;
}

export interface PendingBrief {
  athleteId: string;
  athleteName: string;
  lastEvaluation?: DateOnly | null;
  daysSince?: number | null;
}

export interface NutritionistDashboard {
  athletesWithPlan: number;
  assignedToMe: number;
  pendingEvaluations: number;
  evaluationsThisMonth: number;
  averageWeightChange?: number | null;
  averageFatChange?: number | null;
  averageMuscleChange?: number | null;
  improvingFat: number;
  worseningFat: number;
  changes: BodyChange[];
  pending: PendingBrief[];
  evaluationsByWeek: DayCount[];
  openAlerts: number;
  alerts: AlertBrief[];
}

export interface NextClass {
  reservationId: string;
  sessionId: string;
  date: DateOnly;
  startTime: TimeOnly;
  endTime: TimeOnly;
  name: string;
  coachName?: string | null;
  status: ReservationStatus;
  waitlistPosition?: number | null;
}

export interface AthletePrItem {
  exercise: string;
  reps?: number | null;
  value: number;
  previousValue?: number | null;
  unit: string;
  achievedOn: DateOnly;
}

export interface AthleteDashboard {
  firstName: string;
  fullName: string;
  avatarUrl?: string | null;
  levelLabel: string;
  goal?: string | null;
  todayWods: WodToday[];
  nextClass?: NextClass | null;
  attendance: AttendanceStats;
  body?: BodyBrief | null;
  latestPrs: AthletePrItem[];
  lastHarvard?: HarvardBrief | null;
  evolution: MonthPoint[];
  membership?: MembershipBrief | null;
  unreadNotifications: number;
  highlights: AlertBrief[];
}

// ---------------------------------------------------------------- IA / notificaciones / promociones
export interface AlertItem {
  id: string;
  athleteId?: string | null;
  athleteName?: string | null;
  type: AlertType;
  severity: AlertSeverity;
  audience: AlertAudience;
  title: string;
  message: string;
  isRead: boolean;
  resolvedAt?: IsoDateTime | null;
  createdAt: IsoDateTime;
}

export interface AiAnalysis {
  kind: InsightKind;
  source: string;
  summary: string;
  highlights: string[];
  recommendations: string[];
  riskLevel: string;
  generatedAt: IsoDateTime;
}

export interface GeneratedWod {
  name: string;
  type: WodType;
  description: string;
  timeCapMinutes?: number | null;
  level: WodLevel;
  scoreType: ScoreType;
  exerciseName?: string | null;
  repScheme?: number | null;
  coachNotes: string;
  source: string;
}

export interface GenerateWodResponse {
  wod: GeneratedWod;
  exerciseId?: number | null;
}

export interface AiStatus {
  azureOpenAi: boolean;
  engine: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  body: string;
  type: string;
  link?: string | null;
  isRead: boolean;
  createdAt: IsoDateTime;
}

export interface NotificationList {
  unread: number;
  items: NotificationItem[];
}

export interface Promotion {
  id: string;
  title: string;
  description?: string | null;
  imageUrl?: string | null;
  linkUrl?: string | null;
  audience: PromotionAudience;
  startDate?: DateOnly | null;
  endDate?: DateOnly | null;
  isActive: boolean;
  sortOrder: number;
}

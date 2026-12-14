import type {
  AlertSeverity,
  AlertType,
  AthleteLevel,
  CheckInMethod,
  Division,
  Gender,
  HarvardClassification,
  MaxRepExercise,
  MembershipPeriod,
  MembershipStatus,
  PaymentMethod,
  PaymentStatus,
  PhotoAngle,
  PromotionAudience,
  ReservationStatus,
  Role,
  ScoreType,
  WodGoal,
  WodLevel,
  WodType,
} from './types';

export const roleLabel: Record<Role, string> = {
  Admin: 'Administrador',
  Coach: 'Coach',
  Nutritionist: 'Nutrióloga',
  Athlete: 'Atleta',
};

export const genderLabel: Record<Gender, string> = { Male: 'Masculino', Female: 'Femenino', Other: 'Otro' };

export const levelLabel: Record<AthleteLevel, string> = {
  Beginner: 'Principiante',
  Intermediate: 'Intermedio',
  Advanced: 'Avanzado',
  Competitor: 'Competidor',
};

export const wodTypeLabel: Record<WodType, string> = {
  Strength: 'Fuerza',
  Metcon: 'Metcon',
  Gymnastics: 'Gimnásticos',
  Weightlifting: 'Halterofilia',
  Endurance: 'Resistencia',
  Mobility: 'Movilidad',
};

export const wodLevelLabel: Record<WodLevel, string> = {
  All: 'Todos los niveles',
  Beginner: 'Principiante',
  Intermediate: 'Intermedio',
  Advanced: 'Avanzado',
};

export const scoreTypeLabel: Record<ScoreType, string> = {
  ForTime: 'Por tiempo',
  Amrap: 'AMRAP (rondas + reps)',
  Reps: 'Repeticiones',
  Load: 'Carga (kg)',
  None: 'Sin puntuación',
};

export const goalLabel: Record<WodGoal, string> = {
  General: 'Acondicionamiento general',
  Strength: 'Fuerza',
  Endurance: 'Resistencia',
  FatLoss: 'Pérdida de grasa',
  Gymnastics: 'Gimnásticos',
  Weightlifting: 'Halterofilia',
  Mobility: 'Movilidad / recuperación',
};

export const divisionLabel: Record<Division, string> = { RX: 'RX', Scaled: 'Scaled' };

export const periodLabel: Record<MembershipPeriod, string> = { Monthly: 'Mensual', Quarterly: 'Trimestral', Annual: 'Anual' };

export const membershipStatusLabel: Record<MembershipStatus, string> = {
  Active: 'Activa',
  Expired: 'Vencida',
  Cancelled: 'Cancelada',
  PendingPayment: 'Pago pendiente',
};

export const paymentMethodLabel: Record<PaymentMethod, string> = {
  Cash: 'Efectivo',
  Transfer: 'Transferencia',
  Card: 'Tarjeta',
  Stripe: 'Stripe',
  MercadoPago: 'Mercado Pago',
};

export const paymentStatusLabel: Record<PaymentStatus, string> = {
  Paid: 'Pagado',
  Pending: 'Pendiente',
  Overdue: 'Vencido',
  Cancelled: 'Cancelado',
};

export const reservationStatusLabel: Record<ReservationStatus, string> = {
  Confirmed: 'Confirmada',
  Pending: 'En espera',
  Cancelled: 'Cancelada',
};

export const checkInMethodLabel: Record<CheckInMethod, string> = { QR: 'QR', Manual: 'Manual' };

export const harvardLabel: Record<HarvardClassification, string> = {
  Excellent: 'Excelente',
  Good: 'Buena',
  Average: 'Promedio',
  LowAverage: 'Bajo promedio',
  Poor: 'Mala',
};

export const maxRepLabel: Record<MaxRepExercise, string> = {
  PullUps: 'Pull Ups',
  PushUps: 'Push Ups',
  SitUps: 'Sit Ups',
  Burpees: 'Burpees',
  AirSquats: 'Air Squats',
  Dips: 'Dips',
};

export const angleLabel: Record<PhotoAngle, string> = {
  Front: 'Frente',
  LeftProfile: 'Perfil izquierdo',
  RightProfile: 'Perfil derecho',
  Back: 'Espalda',
};

export const severityLabel: Record<AlertSeverity, string> = {
  Positive: 'Logro',
  Info: 'Informativa',
  Warning: 'Atención',
  Critical: 'Crítica',
};

export const alertTypeLabel: Record<AlertType, string> = {
  Attendance: 'Asistencia',
  BodyFat: 'Grasa corporal',
  Weight: 'Peso',
  MuscleMass: 'Masa muscular',
  Strength: 'Fuerza',
  Payment: 'Pago',
  Membership: 'Membresía',
};

export const audienceLabel: Record<PromotionAudience, string> = {
  All: 'Todos (con sesión y login)',
  Athletes: 'Solo usuarios con sesión',
  Public: 'Solo pantalla pública / login',
};

export const dayNames = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

export function enumOptions<T extends string>(labels: Record<T, string>): { value: T; label: string }[] {
  return (Object.keys(labels) as T[]).map((value) => ({ value, label: labels[value] }));
}

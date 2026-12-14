namespace Vittoria.Api.Domain;

// Los nombres de estos enums se guardan como texto en PostgreSQL (ver CHECKs en database/schema.sql).
// Si agregas un valor aquí, agrégalo también al CHECK correspondiente.

public enum UserRole { Admin, Coach, Nutritionist, Athlete }

public enum Gender { Male, Female, Other }

public enum AthleteLevel { Beginner, Intermediate, Advanced, Competitor }

public enum MembershipPeriod { Monthly, Quarterly, Annual }

public enum MembershipStatus { Active, Expired, Cancelled, PendingPayment }

public enum PaymentMethod { Cash, Transfer, Card, Stripe, MercadoPago }

public enum PaymentStatus { Paid, Pending, Overdue, Cancelled }

public enum SessionStatus { Scheduled, Cancelled }

public enum ReservationStatus { Confirmed, Pending, Cancelled }

public enum CheckInMethod { QR, Manual }

public enum ExerciseCategory { Strength, Gymnastics }

public enum ExerciseUnit { Kg, Reps }

public enum WodType { Strength, Metcon, Gymnastics, Weightlifting, Endurance, Mobility }

public enum WodLevel { All, Beginner, Intermediate, Advanced }

public enum ScoreType { ForTime, Amrap, Reps, Load, None }

public enum Division { RX, Scaled }

public enum PrSource { Log, WodResult, MaxRepTest, Manual }

public enum HarvardClassification { Excellent, Good, Average, LowAverage, Poor }

public enum MaxRepExercise { PullUps, PushUps, SitUps, Burpees, AirSquats, Dips }

public enum PhotoAngle { Front, LeftProfile, RightProfile, Back }

public enum AlertType { Attendance, BodyFat, Weight, MuscleMass, Strength, Payment, Membership }

public enum AlertSeverity { Positive, Info, Warning, Critical }

public enum AlertAudience { All, Coach, Nutritionist, Admin }

public enum InsightKind { Performance, Nutrition }

public enum PromotionAudience { All, Athletes, Public }

/// <summary>Objetivo del WOD para el asistente de IA (no se persiste).</summary>
public enum WodGoal { General, Strength, Endurance, FatLoss, Gymnastics, Weightlifting, Mobility }

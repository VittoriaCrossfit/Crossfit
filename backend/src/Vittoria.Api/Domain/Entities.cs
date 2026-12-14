namespace Vittoria.Api.Domain;

// Entidades mapeadas 1:1 con database/schema.sql (EF Core convierte PascalCase -> snake_case).

#region Identidad y sucursales

public class Branch
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Name { get; set; } = "";
    public string? Address { get; set; }
    public string? Phone { get; set; }
    public string? Email { get; set; }
    public string CheckinSecret { get; set; } = Guid.NewGuid().ToString("N");
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

public class User
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Email { get; set; } = "";
    public string PasswordHash { get; set; } = "";
    public string FirstName { get; set; } = "";
    public string LastName { get; set; } = "";
    public string? Phone { get; set; }
    public UserRole Role { get; set; }
    public bool IsActive { get; set; } = true;
    public Guid? BranchId { get; set; }
    public Branch? Branch { get; set; }
    public string? AvatarKey { get; set; }
    public DateTime? LastLoginAt { get; set; }
    public DateTime? DeletedAt { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

    public Athlete? Athlete { get; set; }

    public string FullName => $"{FirstName} {LastName}".Trim();
}

public class RefreshToken
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid UserId { get; set; }
    public User? User { get; set; }
    public string TokenHash { get; set; } = "";
    public DateTime ExpiresAt { get; set; }
    public DateTime? RevokedAt { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

public class PasswordResetToken
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid UserId { get; set; }
    public User? User { get; set; }
    public string TokenHash { get; set; } = "";
    public DateTime ExpiresAt { get; set; }
    public DateTime? UsedAt { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

#endregion

#region Atletas

public class Athlete
{
    /// <summary>Mismo Id que el usuario (relación 1:1).</summary>
    public Guid Id { get; set; }
    public User? User { get; set; }
    public DateOnly? BirthDate { get; set; }
    public Gender? Gender { get; set; }
    public string? Address { get; set; }
    public string? EmergencyContactName { get; set; }
    public string? EmergencyContactPhone { get; set; }
    public string? EmergencyContactRelation { get; set; }
    public string? BloodType { get; set; }
    public decimal? HeightCm { get; set; }
    public AthleteLevel Level { get; set; } = AthleteLevel.Beginner;
    public string? Goal { get; set; }
    public Guid? CoachId { get; set; }
    public User? Coach { get; set; }
    public Guid? NutritionistId { get; set; }
    public User? Nutritionist { get; set; }
    public string CheckInCode { get; set; } = "";
    public DateOnly JoinedOn { get; set; }

    public AthleteMedicalInfo? MedicalInfo { get; set; }
}

public class AthleteMedicalInfo
{
    public Guid AthleteId { get; set; }
    public string? Injuries { get; set; }
    public string? PhysicalRestrictions { get; set; }
    public string? Allergies { get; set; }
    public string? Medications { get; set; }
    public string? Observations { get; set; }
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
    public Guid? UpdatedBy { get; set; }
}

#endregion

#region Membresías y pagos

public class MembershipPlan
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Name { get; set; } = "";
    public MembershipPeriod Period { get; set; }
    public int DurationMonths { get; set; } = 1;
    public decimal Price { get; set; }
    public string Currency { get; set; } = "MXN";
    public bool IncludesNutrition { get; set; }
    public string? Description { get; set; }
    public List<string> Benefits { get; set; } = [];
    public bool IsActive { get; set; } = true;
    public int SortOrder { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

public class Membership
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid AthleteId { get; set; }
    public Athlete? Athlete { get; set; }
    public Guid PlanId { get; set; }
    public MembershipPlan? Plan { get; set; }
    public DateOnly StartDate { get; set; }
    public DateOnly EndDate { get; set; }
    public MembershipStatus Status { get; set; }
    public decimal Price { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public Guid? CreatedBy { get; set; }
}

public class Payment
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid AthleteId { get; set; }
    public Athlete? Athlete { get; set; }
    public Guid? MembershipId { get; set; }
    public Membership? Membership { get; set; }
    public decimal Amount { get; set; }
    public string Currency { get; set; } = "MXN";
    public PaymentMethod Method { get; set; }
    public PaymentStatus Status { get; set; }
    public string Concept { get; set; } = "";
    public DateOnly? DueDate { get; set; }
    public DateTime? PaidAt { get; set; }
    public string? Reference { get; set; }
    public string? ProviderId { get; set; }
    public string? Notes { get; set; }
    public Guid? RegisteredBy { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

#endregion

#region Clases, reservaciones y asistencia

public class ClassSchedule
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid BranchId { get; set; }
    public Branch? Branch { get; set; }
    public string Name { get; set; } = "CrossFit";
    /// <summary>0 = domingo ... 6 = sábado (igual que System.DayOfWeek).</summary>
    public int DayOfWeek { get; set; }
    public TimeOnly StartTime { get; set; }
    public TimeOnly EndTime { get; set; }
    public int Capacity { get; set; } = 15;
    public Guid? CoachId { get; set; }
    public User? Coach { get; set; }
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

public class ClassSession
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid? ScheduleId { get; set; }
    public Guid BranchId { get; set; }
    public Branch? Branch { get; set; }
    public string Name { get; set; } = "CrossFit";
    public DateOnly Date { get; set; }
    public TimeOnly StartTime { get; set; }
    public TimeOnly EndTime { get; set; }
    public int Capacity { get; set; }
    public Guid? CoachId { get; set; }
    public User? Coach { get; set; }
    public SessionStatus Status { get; set; } = SessionStatus.Scheduled;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public List<Reservation> Reservations { get; set; } = [];
}

public class Reservation
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid SessionId { get; set; }
    public ClassSession? Session { get; set; }
    public Guid AthleteId { get; set; }
    public Athlete? Athlete { get; set; }
    public ReservationStatus Status { get; set; }
    public int? WaitlistPosition { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? CancelledAt { get; set; }
}

public class Attendance
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid AthleteId { get; set; }
    public Athlete? Athlete { get; set; }
    public Guid? BranchId { get; set; }
    public Guid? SessionId { get; set; }
    public DateOnly CheckInDate { get; set; }
    public TimeOnly CheckInTime { get; set; }
    public CheckInMethod Method { get; set; }
    public Guid? RegisteredBy { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

#endregion

#region Entrenamiento

public class Exercise
{
    public int Id { get; set; }
    public string Name { get; set; } = "";
    public ExerciseCategory Category { get; set; }
    public ExerciseUnit Unit { get; set; }
    public int SortOrder { get; set; }
    public bool IsActive { get; set; } = true;
}

public class Wod
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public DateOnly Date { get; set; }
    public string Name { get; set; } = "";
    public WodType Type { get; set; }
    public string Description { get; set; } = "";
    public int? TimeCapMinutes { get; set; }
    public WodLevel Level { get; set; } = WodLevel.All;
    public ScoreType ScoreType { get; set; } = ScoreType.ForTime;
    public int? ExerciseId { get; set; }
    public Exercise? Exercise { get; set; }
    public int? RepScheme { get; set; }
    public Guid? BranchId { get; set; }
    public int SortOrder { get; set; }
    public bool IsPublished { get; set; } = true;
    public bool AiGenerated { get; set; }
    public Guid? CreatedBy { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}

public class WodResult
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid WodId { get; set; }
    public Wod? Wod { get; set; }
    public Guid AthleteId { get; set; }
    public Athlete? Athlete { get; set; }
    public int? TimeSeconds { get; set; }
    public decimal? WeightKg { get; set; }
    public int? Rounds { get; set; }
    public int? Reps { get; set; }
    public Division Division { get; set; } = Division.RX;
    public string? Notes { get; set; }
    public DateOnly PerformedOn { get; set; }
    public Guid? RegisteredBy { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}

public class ExerciseLog
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid AthleteId { get; set; }
    public int ExerciseId { get; set; }
    public Exercise? Exercise { get; set; }
    public int Reps { get; set; }
    public decimal? WeightKg { get; set; }
    public DateOnly PerformedOn { get; set; }
    public string? Notes { get; set; }
    public Guid? CreatedBy { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

public class PersonalRecord
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid AthleteId { get; set; }
    public Athlete? Athlete { get; set; }
    public int ExerciseId { get; set; }
    public Exercise? Exercise { get; set; }
    /// <summary>Esquema de repeticiones (1RM, 3RM...). Null para gimnásticos (máximo de reps).</summary>
    public int? Reps { get; set; }
    public decimal Value { get; set; }
    public decimal? PreviousValue { get; set; }
    public DateOnly AchievedOn { get; set; }
    public PrSource Source { get; set; }
    public Guid? SourceId { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

public class HarvardTest
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid AthleteId { get; set; }
    public DateOnly TestDate { get; set; }
    public int DurationSeconds { get; set; } = 300;
    public int HeartRate { get; set; }
    public int? HeartRateSecond { get; set; }
    public int? HeartRateThird { get; set; }
    public decimal Result { get; set; }
    public HarvardClassification Classification { get; set; }
    public string? Notes { get; set; }
    public Guid? RegisteredBy { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

public class MaxRepTest
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid AthleteId { get; set; }
    public DateOnly TestDate { get; set; }
    public MaxRepExercise Exercise { get; set; }
    public int Reps { get; set; }
    public int? DurationSeconds { get; set; }
    public string? Notes { get; set; }
    public Guid? RegisteredBy { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

#endregion

#region Nutrición

public class BodyEvaluation
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid AthleteId { get; set; }
    public DateOnly EvaluationDate { get; set; }
    public decimal WeightKg { get; set; }
    public decimal? HeightCm { get; set; }
    public decimal? Bmi { get; set; }
    public decimal? BodyFatPct { get; set; }
    public decimal? MuscleMassKg { get; set; }
    public decimal? VisceralFat { get; set; }
    public decimal? BodyWaterPct { get; set; }
    public decimal? BoneMassKg { get; set; }
    public int? BasalMetabolismKcal { get; set; }
    public decimal? NeckCm { get; set; }
    public decimal? ChestCm { get; set; }
    public decimal? WaistCm { get; set; }
    public decimal? AbdomenCm { get; set; }
    public decimal? HipCm { get; set; }
    public decimal? ArmCm { get; set; }
    public decimal? ThighCm { get; set; }
    public decimal? CalfCm { get; set; }
    public string? Observations { get; set; }
    public Guid? NutritionistId { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

public class DietPlan
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid AthleteId { get; set; }
    public Guid? NutritionistId { get; set; }
    public string Title { get; set; } = "";
    public string? Description { get; set; }
    public string? FileKey { get; set; }
    public string? FileName { get; set; }
    public string? ContentType { get; set; }
    public DateOnly StartDate { get; set; }
    public DateOnly? EndDate { get; set; }
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

public class NutritionNote
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid AthleteId { get; set; }
    public Guid? AuthorId { get; set; }
    public string Note { get; set; } = "";
    public DateOnly NoteDate { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

public class ProgressPhoto
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid AthleteId { get; set; }
    public DateOnly PhotoDate { get; set; }
    public PhotoAngle Angle { get; set; }
    public string FileKey { get; set; } = "";
    public Guid? UploadedBy { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

#endregion

#region Plataforma: IA, notificaciones, promociones, auditoría

public class AiAlert
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid? AthleteId { get; set; }
    public Athlete? Athlete { get; set; }
    public AlertType Type { get; set; }
    public AlertSeverity Severity { get; set; }
    public AlertAudience Audience { get; set; }
    public string Title { get; set; } = "";
    public string Message { get; set; } = "";
    public string DedupKey { get; set; } = "";
    public bool IsRead { get; set; }
    public DateTime? ResolvedAt { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

public class AiInsight
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid AthleteId { get; set; }
    public InsightKind Kind { get; set; }
    public string Source { get; set; } = "";
    public string Content { get; set; } = "";
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

public class Notification
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid UserId { get; set; }
    public string Title { get; set; } = "";
    public string Body { get; set; } = "";
    public string Type { get; set; } = "";
    public string? Link { get; set; }
    public DateTime? ReadAt { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

public class DeviceToken
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid UserId { get; set; }
    public string Token { get; set; } = "";
    public string Platform { get; set; } = "";
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime LastSeenAt { get; set; } = DateTime.UtcNow;
}

public class Promotion
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Title { get; set; } = "";
    public string? Description { get; set; }
    public string? ImageKey { get; set; }
    public string? ImageUrl { get; set; }
    public string? LinkUrl { get; set; }
    public PromotionAudience Audience { get; set; } = PromotionAudience.All;
    public DateOnly? StartDate { get; set; }
    public DateOnly? EndDate { get; set; }
    public bool IsActive { get; set; } = true;
    public int SortOrder { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

public class AuditLog
{
    public long Id { get; set; }
    public Guid? UserId { get; set; }
    public string Action { get; set; } = "";
    public string Entity { get; set; } = "";
    public string? EntityId { get; set; }
    public string? Details { get; set; }
    public string? Ip { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

#endregion

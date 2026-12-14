using Microsoft.EntityFrameworkCore;
using Vittoria.Api.Domain;

namespace Vittoria.Api.Data;

public sealed class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    public DbSet<Branch> Branches => Set<Branch>();
    public DbSet<User> Users => Set<User>();
    public DbSet<RefreshToken> RefreshTokens => Set<RefreshToken>();
    public DbSet<PasswordResetToken> PasswordResetTokens => Set<PasswordResetToken>();
    public DbSet<Athlete> Athletes => Set<Athlete>();
    public DbSet<AthleteMedicalInfo> AthleteMedicalInfo => Set<AthleteMedicalInfo>();
    public DbSet<MembershipPlan> MembershipPlans => Set<MembershipPlan>();
    public DbSet<Membership> Memberships => Set<Membership>();
    public DbSet<Payment> Payments => Set<Payment>();
    public DbSet<ClassSchedule> ClassSchedules => Set<ClassSchedule>();
    public DbSet<ClassSession> ClassSessions => Set<ClassSession>();
    public DbSet<Reservation> Reservations => Set<Reservation>();
    public DbSet<Attendance> Attendances => Set<Attendance>();
    public DbSet<Exercise> Exercises => Set<Exercise>();
    public DbSet<Wod> Wods => Set<Wod>();
    public DbSet<WodResult> WodResults => Set<WodResult>();
    public DbSet<ExerciseLog> ExerciseLogs => Set<ExerciseLog>();
    public DbSet<PersonalRecord> PersonalRecords => Set<PersonalRecord>();
    public DbSet<HarvardTest> HarvardTests => Set<HarvardTest>();
    public DbSet<MaxRepTest> MaxRepTests => Set<MaxRepTest>();
    public DbSet<BodyEvaluation> BodyEvaluations => Set<BodyEvaluation>();
    public DbSet<DietPlan> DietPlans => Set<DietPlan>();
    public DbSet<NutritionNote> NutritionNotes => Set<NutritionNote>();
    public DbSet<ProgressPhoto> ProgressPhotos => Set<ProgressPhoto>();
    public DbSet<AiAlert> AiAlerts => Set<AiAlert>();
    public DbSet<AiInsight> AiInsights => Set<AiInsight>();
    public DbSet<Notification> Notifications => Set<Notification>();
    public DbSet<DeviceToken> DeviceTokens => Set<DeviceToken>();
    public DbSet<Promotion> Promotions => Set<Promotion>();
    public DbSet<AuditLog> AuditLogs => Set<AuditLog>();

    protected override void OnModelCreating(ModelBuilder b)
    {
        b.Entity<Branch>().ToTable("branches");

        b.Entity<User>(e =>
        {
            e.ToTable("users");
            e.HasOne(u => u.Branch).WithMany().HasForeignKey(u => u.BranchId);
        });

        b.Entity<RefreshToken>(e =>
        {
            e.ToTable("refresh_tokens");
            e.HasOne(r => r.User).WithMany().HasForeignKey(r => r.UserId);
        });

        b.Entity<PasswordResetToken>(e =>
        {
            e.ToTable("password_reset_tokens");
            e.HasOne(r => r.User).WithMany().HasForeignKey(r => r.UserId);
        });

        b.Entity<Athlete>(e =>
        {
            e.ToTable("athletes");
            e.HasOne(a => a.User).WithOne(u => u.Athlete).HasForeignKey<Athlete>(a => a.Id);
            e.HasOne(a => a.Coach).WithMany().HasForeignKey(a => a.CoachId);
            e.HasOne(a => a.Nutritionist).WithMany().HasForeignKey(a => a.NutritionistId);
            e.HasOne(a => a.MedicalInfo).WithOne().HasForeignKey<AthleteMedicalInfo>(m => m.AthleteId);
        });

        b.Entity<AthleteMedicalInfo>(e =>
        {
            e.ToTable("athlete_medical_info");
            e.HasKey(m => m.AthleteId);
        });

        b.Entity<MembershipPlan>().ToTable("membership_plans");

        b.Entity<Membership>(e =>
        {
            e.ToTable("memberships");
            e.HasOne(m => m.Athlete).WithMany().HasForeignKey(m => m.AthleteId);
            e.HasOne(m => m.Plan).WithMany().HasForeignKey(m => m.PlanId);
        });

        b.Entity<Payment>(e =>
        {
            e.ToTable("payments");
            e.HasOne(p => p.Athlete).WithMany().HasForeignKey(p => p.AthleteId);
            e.HasOne(p => p.Membership).WithMany().HasForeignKey(p => p.MembershipId);
        });

        b.Entity<ClassSchedule>(e =>
        {
            e.ToTable("class_schedules");
            e.HasOne(s => s.Branch).WithMany().HasForeignKey(s => s.BranchId);
            e.HasOne(s => s.Coach).WithMany().HasForeignKey(s => s.CoachId);
        });

        b.Entity<ClassSession>(e =>
        {
            e.ToTable("class_sessions");
            e.HasOne(s => s.Branch).WithMany().HasForeignKey(s => s.BranchId);
            e.HasOne(s => s.Coach).WithMany().HasForeignKey(s => s.CoachId);
            e.HasMany(s => s.Reservations).WithOne(r => r.Session).HasForeignKey(r => r.SessionId);
        });

        b.Entity<Reservation>(e =>
        {
            e.ToTable("reservations");
            e.HasOne(r => r.Athlete).WithMany().HasForeignKey(r => r.AthleteId);
        });

        b.Entity<Attendance>(e =>
        {
            e.ToTable("attendances");
            e.HasOne(a => a.Athlete).WithMany().HasForeignKey(a => a.AthleteId);
        });

        b.Entity<Exercise>().ToTable("exercises");

        b.Entity<Wod>(e =>
        {
            e.ToTable("wods");
            e.HasOne(w => w.Exercise).WithMany().HasForeignKey(w => w.ExerciseId);
        });

        b.Entity<WodResult>(e =>
        {
            e.ToTable("wod_results");
            e.HasOne(r => r.Wod).WithMany().HasForeignKey(r => r.WodId);
            e.HasOne(r => r.Athlete).WithMany().HasForeignKey(r => r.AthleteId);
        });

        b.Entity<ExerciseLog>(e =>
        {
            e.ToTable("exercise_logs");
            e.HasOne(l => l.Exercise).WithMany().HasForeignKey(l => l.ExerciseId);
        });

        b.Entity<PersonalRecord>(e =>
        {
            e.ToTable("personal_records");
            e.HasOne(p => p.Athlete).WithMany().HasForeignKey(p => p.AthleteId);
            e.HasOne(p => p.Exercise).WithMany().HasForeignKey(p => p.ExerciseId);
        });

        b.Entity<HarvardTest>().ToTable("harvard_tests");
        b.Entity<MaxRepTest>().ToTable("max_rep_tests");
        b.Entity<BodyEvaluation>().ToTable("body_evaluations");
        b.Entity<DietPlan>().ToTable("diet_plans");
        b.Entity<NutritionNote>().ToTable("nutrition_notes");
        b.Entity<ProgressPhoto>().ToTable("progress_photos");

        b.Entity<AiAlert>(e =>
        {
            e.ToTable("ai_alerts");
            e.HasOne(a => a.Athlete).WithMany().HasForeignKey(a => a.AthleteId);
        });

        b.Entity<AiInsight>().ToTable("ai_insights");
        b.Entity<Notification>().ToTable("notifications");
        b.Entity<DeviceToken>().ToTable("device_tokens");
        b.Entity<Promotion>().ToTable("promotions");
        b.Entity<AuditLog>().ToTable("audit_logs");

        // Todos los enums se guardan como texto (coinciden con los CHECK del esquema SQL).
        foreach (var entityType in b.Model.GetEntityTypes())
        {
            foreach (var property in entityType.GetProperties())
            {
                var type = Nullable.GetUnderlyingType(property.ClrType) ?? property.ClrType;
                if (type.IsEnum)
                    property.SetProviderClrType(typeof(string));
            }
        }
    }
}

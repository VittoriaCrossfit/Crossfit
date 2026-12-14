// Modelos de la API (espejo de los DTO del backend). Fechas "YYYY-MM-DD" (DateOnly) se
// conservan como String y se formatean en la vista; las fechas-hora ISO se convierten a DateTime local.

typedef Json = Map<String, dynamic>;

double? _d(dynamic v) => v == null ? null : (v as num).toDouble();
double _d0(dynamic v) => v == null ? 0 : (v as num).toDouble();
int? _i(dynamic v) => v == null ? null : (v as num).toInt();
int _i0(dynamic v) => v == null ? 0 : (v as num).toInt();
String? _s(dynamic v) => v?.toString();
DateTime? _dt(dynamic v) => v == null ? null : DateTime.parse(v as String).toLocal();
List<T> _list<T>(dynamic v, T Function(Json) f) => v is List ? v.map((e) => f(e as Json)).toList() : <T>[];
List<String> _strings(dynamic v) => v is List ? v.map((e) => e.toString()).toList() : <String>[];

// ---------------------------------------------------------------- Auth
class AppUser {
  AppUser({
    required this.id,
    required this.email,
    required this.firstName,
    required this.lastName,
    required this.fullName,
    required this.role,
    this.phone,
    required this.isActive,
    this.avatarUrl,
    this.createdAt,
    this.lastLoginAt,
  });

  final String id;
  final String email;
  final String firstName;
  final String lastName;
  final String fullName;
  final String role;
  final String? phone;
  final bool isActive;
  final String? avatarUrl;
  final DateTime? createdAt;
  final DateTime? lastLoginAt;

  bool get isAthlete => role == 'Athlete';

  factory AppUser.fromJson(Json j) => AppUser(
        id: j['id'] as String,
        email: j['email'] as String,
        firstName: j['firstName'] as String? ?? '',
        lastName: j['lastName'] as String? ?? '',
        fullName: j['fullName'] as String? ?? '',
        role: j['role'] as String,
        phone: _s(j['phone']),
        isActive: j['isActive'] as bool? ?? true,
        avatarUrl: _s(j['avatarUrl']),
        createdAt: _dt(j['createdAt']),
        lastLoginAt: _dt(j['lastLoginAt']),
      );

  Json toJson() => {
        'id': id,
        'email': email,
        'firstName': firstName,
        'lastName': lastName,
        'fullName': fullName,
        'role': role,
        'phone': phone,
        'isActive': isActive,
        'avatarUrl': avatarUrl,
        'createdAt': createdAt?.toUtc().toIso8601String(),
        'lastLoginAt': lastLoginAt?.toUtc().toIso8601String(),
      };
}

class AuthSession {
  AuthSession({required this.accessToken, required this.refreshToken, required this.expiresAt, required this.user});

  final String accessToken;
  final String refreshToken;
  final DateTime expiresAt;
  final AppUser user;

  AuthSession copyWith({AppUser? user}) => AuthSession(accessToken: accessToken, refreshToken: refreshToken, expiresAt: expiresAt, user: user ?? this.user);

  factory AuthSession.fromJson(Json j) => AuthSession(
        accessToken: j['accessToken'] as String,
        refreshToken: j['refreshToken'] as String,
        expiresAt: DateTime.parse(j['expiresAt'] as String).toLocal(),
        user: AppUser.fromJson(j['user'] as Json),
      );

  Json toJson() => {
        'accessToken': accessToken,
        'refreshToken': refreshToken,
        'expiresAt': expiresAt.toUtc().toIso8601String(),
        'user': user.toJson(),
      };
}

// ---------------------------------------------------------------- Dashboard del atleta
class WodToday {
  WodToday({required this.id, required this.name, required this.type, required this.description, this.timeCapMinutes, required this.level, required this.scoreType, this.exerciseName, required this.resultsCount, this.myScore});

  final String id;
  final String name;
  final String type;
  final String description;
  final int? timeCapMinutes;
  final String level;
  final String scoreType;
  final String? exerciseName;
  final int resultsCount;
  final String? myScore;

  factory WodToday.fromJson(Json j) => WodToday(
        id: j['id'] as String,
        name: j['name'] as String,
        type: j['type'] as String,
        description: j['description'] as String? ?? '',
        timeCapMinutes: _i(j['timeCapMinutes']),
        level: j['level'] as String? ?? 'All',
        scoreType: j['scoreType'] as String? ?? 'None',
        exerciseName: _s(j['exerciseName']),
        resultsCount: _i0(j['resultsCount']),
        myScore: _s(j['myScore']),
      );
}

class NextClass {
  NextClass({required this.reservationId, required this.sessionId, required this.date, required this.startTime, required this.endTime, required this.name, this.coachName, required this.status, this.waitlistPosition});

  final String reservationId;
  final String sessionId;
  final String date;
  final String startTime;
  final String endTime;
  final String name;
  final String? coachName;
  final String status;
  final int? waitlistPosition;

  factory NextClass.fromJson(Json j) => NextClass(
        reservationId: j['reservationId'] as String,
        sessionId: j['sessionId'] as String,
        date: j['date'] as String,
        startTime: j['startTime'] as String,
        endTime: j['endTime'] as String,
        name: j['name'] as String,
        coachName: _s(j['coachName']),
        status: j['status'] as String,
        waitlistPosition: _i(j['waitlistPosition']),
      );
}

class WeekPoint {
  WeekPoint({required this.weekStart, required this.label, required this.count});
  final String weekStart;
  final String label;
  final int count;

  factory WeekPoint.fromJson(Json j) => WeekPoint(weekStart: j['weekStart'] as String, label: j['label'] as String, count: _i0(j['count']));
}

class AttendanceStats {
  AttendanceStats({required this.week, required this.month, required this.year, required this.streakWeeks, required this.averagePerWeek, this.lastAttendance, required this.weekly});

  final int week;
  final int month;
  final int year;
  final int streakWeeks;
  final double averagePerWeek;
  final String? lastAttendance;
  final List<WeekPoint> weekly;

  factory AttendanceStats.fromJson(Json j) => AttendanceStats(
        week: _i0(j['week']),
        month: _i0(j['month']),
        year: _i0(j['year']),
        streakWeeks: _i0(j['streakWeeks']),
        averagePerWeek: _d0(j['averagePerWeek']),
        lastAttendance: _s(j['lastAttendance']),
        weekly: _list(j['weekly'], WeekPoint.fromJson),
      );
}

class BodyBrief {
  BodyBrief({required this.date, required this.weightKg, this.bodyFatPct, this.muscleMassKg, this.bmi, this.weightDelta, this.bodyFatDelta, this.muscleDelta});

  final String date;
  final double weightKg;
  final double? bodyFatPct;
  final double? muscleMassKg;
  final double? bmi;
  final double? weightDelta;
  final double? bodyFatDelta;
  final double? muscleDelta;

  factory BodyBrief.fromJson(Json j) => BodyBrief(
        date: j['date'] as String,
        weightKg: _d0(j['weightKg']),
        bodyFatPct: _d(j['bodyFatPct']),
        muscleMassKg: _d(j['muscleMassKg']),
        bmi: _d(j['bmi']),
        weightDelta: _d(j['weightDelta']),
        bodyFatDelta: _d(j['bodyFatDelta']),
        muscleDelta: _d(j['muscleDelta']),
      );
}

class PrItem {
  PrItem({required this.exercise, this.reps, required this.value, this.previousValue, required this.unit, required this.achievedOn});

  final String exercise;
  final int? reps;
  final double value;
  final double? previousValue;
  final String unit; // "kg" | "reps"
  final String achievedOn;

  factory PrItem.fromJson(Json j) => PrItem(
        exercise: j['exercise'] as String,
        reps: _i(j['reps']),
        value: _d0(j['value']),
        previousValue: _d(j['previousValue']),
        unit: (j['unit'] as String? ?? '').toLowerCase(),
        achievedOn: j['achievedOn'] as String,
      );
}

class HarvardBrief {
  HarvardBrief({required this.date, required this.result, required this.classification, required this.classificationLabel});
  final String date;
  final double result;
  final String classification;
  final String classificationLabel;

  factory HarvardBrief.fromJson(Json j) => HarvardBrief(
        date: j['date'] as String,
        result: _d0(j['result']),
        classification: j['classification'] as String,
        classificationLabel: j['classificationLabel'] as String? ?? '',
      );
}

class MonthPoint {
  MonthPoint({required this.month, required this.label, required this.attendance, required this.workouts, required this.prs, this.weightKg, this.bodyFatPct, this.muscleMassKg, this.harvard});

  final String month;
  final String label;
  final int attendance;
  final int workouts;
  final int prs;
  final double? weightKg;
  final double? bodyFatPct;
  final double? muscleMassKg;
  final double? harvard;

  factory MonthPoint.fromJson(Json j) => MonthPoint(
        month: j['month'] as String,
        label: j['label'] as String,
        attendance: _i0(j['attendance']),
        workouts: _i0(j['workouts']),
        prs: _i0(j['prs']),
        weightKg: _d(j['weightKg']),
        bodyFatPct: _d(j['bodyFatPct']),
        muscleMassKg: _d(j['muscleMassKg']),
        harvard: _d(j['harvard']),
      );
}

class MembershipBrief {
  MembershipBrief({required this.id, required this.plan, required this.startDate, required this.endDate, required this.status, required this.daysLeft, required this.includesNutrition});

  final String id;
  final String plan;
  final String startDate;
  final String endDate;
  final String status;
  final int daysLeft;
  final bool includesNutrition;

  factory MembershipBrief.fromJson(Json j) => MembershipBrief(
        id: j['id'] as String,
        plan: j['plan'] as String,
        startDate: j['startDate'] as String,
        endDate: j['endDate'] as String,
        status: j['status'] as String,
        daysLeft: _i0(j['daysLeft']),
        includesNutrition: j['includesNutrition'] as bool? ?? false,
      );
}

class AlertBrief {
  AlertBrief({required this.id, required this.type, required this.severity, required this.title, required this.message, required this.createdAt, required this.isRead});

  final String id;
  final String type;
  final String severity; // Positive | Info | Warning | Critical
  final String title;
  final String message;
  final DateTime createdAt;
  final bool isRead;

  factory AlertBrief.fromJson(Json j) => AlertBrief(
        id: j['id'] as String,
        type: j['type'] as String,
        severity: j['severity'] as String,
        title: j['title'] as String,
        message: j['message'] as String? ?? '',
        createdAt: _dt(j['createdAt']) ?? DateTime.now(),
        isRead: j['isRead'] as bool? ?? false,
      );
}

class AthleteDashboard {
  AthleteDashboard({
    required this.firstName,
    required this.fullName,
    this.avatarUrl,
    required this.levelLabel,
    this.goal,
    required this.todayWods,
    this.nextClass,
    required this.attendance,
    this.body,
    required this.latestPrs,
    this.lastHarvard,
    required this.evolution,
    this.membership,
    required this.unreadNotifications,
    required this.highlights,
  });

  final String firstName;
  final String fullName;
  final String? avatarUrl;
  final String levelLabel;
  final String? goal;
  final List<WodToday> todayWods;
  final NextClass? nextClass;
  final AttendanceStats attendance;
  final BodyBrief? body;
  final List<PrItem> latestPrs;
  final HarvardBrief? lastHarvard;
  final List<MonthPoint> evolution;
  final MembershipBrief? membership;
  final int unreadNotifications;
  final List<AlertBrief> highlights;

  factory AthleteDashboard.fromJson(Json j) => AthleteDashboard(
        firstName: j['firstName'] as String? ?? '',
        fullName: j['fullName'] as String? ?? '',
        avatarUrl: _s(j['avatarUrl']),
        levelLabel: j['levelLabel'] as String? ?? '',
        goal: _s(j['goal']),
        todayWods: _list(j['todayWods'], WodToday.fromJson),
        nextClass: j['nextClass'] == null ? null : NextClass.fromJson(j['nextClass'] as Json),
        attendance: AttendanceStats.fromJson(j['attendance'] as Json),
        body: j['body'] == null ? null : BodyBrief.fromJson(j['body'] as Json),
        latestPrs: _list(j['latestPrs'], PrItem.fromJson),
        lastHarvard: j['lastHarvard'] == null ? null : HarvardBrief.fromJson(j['lastHarvard'] as Json),
        evolution: _list(j['evolution'], MonthPoint.fromJson),
        membership: j['membership'] == null ? null : MembershipBrief.fromJson(j['membership'] as Json),
        unreadNotifications: _i0(j['unreadNotifications']),
        highlights: _list(j['highlights'], AlertBrief.fromJson),
      );
}

// ---------------------------------------------------------------- WODs y resultados
class WodResult {
  WodResult({required this.id, required this.wodId, required this.athleteId, required this.athleteName, this.timeSeconds, this.weightKg, this.rounds, this.reps, required this.division, this.notes, required this.score, this.rank});

  final String id;
  final String wodId;
  final String athleteId;
  final String athleteName;
  final int? timeSeconds;
  final double? weightKg;
  final int? rounds;
  final int? reps;
  final String division; // RX | Scaled
  final String? notes;
  final String score;
  final int? rank;

  factory WodResult.fromJson(Json j) => WodResult(
        id: j['id'] as String,
        wodId: j['wodId'] as String,
        athleteId: j['athleteId'] as String,
        athleteName: j['athleteName'] as String? ?? '',
        timeSeconds: _i(j['timeSeconds']),
        weightKg: _d(j['weightKg']),
        rounds: _i(j['rounds']),
        reps: _i(j['reps']),
        division: j['division'] as String? ?? 'RX',
        notes: _s(j['notes']),
        score: j['score'] as String? ?? '',
        rank: _i(j['rank']),
      );
}

class Wod {
  Wod({required this.id, required this.date, required this.name, required this.type, required this.description, this.timeCapMinutes, required this.level, required this.scoreType, this.exerciseName, required this.aiGenerated, required this.resultsCount, this.myResult});

  final String id;
  final String date;
  final String name;
  final String type;
  final String description;
  final int? timeCapMinutes;
  final String level;
  final String scoreType; // ForTime | Amrap | Reps | Load | None
  final String? exerciseName;
  final bool aiGenerated;
  final int resultsCount;
  final WodResult? myResult;

  factory Wod.fromJson(Json j) => Wod(
        id: j['id'] as String,
        date: j['date'] as String,
        name: j['name'] as String,
        type: j['type'] as String,
        description: j['description'] as String? ?? '',
        timeCapMinutes: _i(j['timeCapMinutes']),
        level: j['level'] as String? ?? 'All',
        scoreType: j['scoreType'] as String? ?? 'None',
        exerciseName: _s(j['exerciseName']),
        aiGenerated: j['aiGenerated'] as bool? ?? false,
        resultsCount: _i0(j['resultsCount']),
        myResult: j['myResult'] == null ? null : WodResult.fromJson(j['myResult'] as Json),
      );
}

class NewPrInfo {
  NewPrInfo({required this.exercise, this.reps, required this.value, this.previousValue, required this.unit});
  final String exercise;
  final int? reps;
  final double value;
  final double? previousValue;
  final String unit;

  factory NewPrInfo.fromJson(Json j) => NewPrInfo(
        exercise: j['exercise'] as String,
        reps: _i(j['reps']),
        value: _d0(j['value']),
        previousValue: _d(j['previousValue']),
        unit: (j['unit'] as String? ?? '').toLowerCase(),
      );

  static NewPrInfo? maybe(dynamic v) => v == null ? null : NewPrInfo.fromJson(v as Json);
}

// ---------------------------------------------------------------- Clases
class MyReservation {
  MyReservation({required this.id, required this.status, this.waitlistPosition});
  final String id;
  final String status; // Confirmed | Pending | Cancelled
  final int? waitlistPosition;

  factory MyReservation.fromJson(Json j) => MyReservation(id: j['id'] as String, status: j['status'] as String, waitlistPosition: _i(j['waitlistPosition']));
}

class ClassSession {
  ClassSession({required this.id, required this.date, required this.startTime, required this.endTime, required this.name, required this.branchName, this.coachName, required this.capacity, required this.confirmed, required this.waitlist, required this.status, required this.isPast, this.myReservation});

  final String id;
  final String date;
  final String startTime;
  final String endTime;
  final String name;
  final String branchName;
  final String? coachName;
  final int capacity;
  final int confirmed;
  final int waitlist;
  final String status; // Scheduled | Cancelled
  final bool isPast;
  final MyReservation? myReservation;

  bool get isFull => confirmed >= capacity;
  bool get hasActiveReservation => myReservation != null && myReservation!.status != 'Cancelled';

  factory ClassSession.fromJson(Json j) => ClassSession(
        id: j['id'] as String,
        date: j['date'] as String,
        startTime: j['startTime'] as String,
        endTime: j['endTime'] as String,
        name: j['name'] as String,
        branchName: j['branchName'] as String? ?? '',
        coachName: _s(j['coachName']),
        capacity: _i0(j['capacity']),
        confirmed: _i0(j['confirmed']),
        waitlist: _i0(j['waitlist']),
        status: j['status'] as String? ?? 'Scheduled',
        isPast: j['isPast'] as bool? ?? false,
        myReservation: j['myReservation'] == null ? null : MyReservation.fromJson(j['myReservation'] as Json),
      );
}

class Reservation {
  Reservation({required this.id, required this.sessionId, required this.date, required this.startTime, required this.endTime, required this.className, required this.status, this.waitlistPosition});

  final String id;
  final String sessionId;
  final String date;
  final String startTime;
  final String endTime;
  final String className;
  final String status;
  final int? waitlistPosition;

  factory Reservation.fromJson(Json j) => Reservation(
        id: j['id'] as String,
        sessionId: j['sessionId'] as String,
        date: j['date'] as String,
        startTime: j['startTime'] as String,
        endTime: j['endTime'] as String,
        className: j['className'] as String? ?? '',
        status: j['status'] as String,
        waitlistPosition: _i(j['waitlistPosition']),
      );
}

// ---------------------------------------------------------------- Perfil y asistencia
class MedicalInfo {
  MedicalInfo({this.injuries, this.physicalRestrictions, this.allergies, this.medications, this.observations});
  final String? injuries;
  final String? physicalRestrictions;
  final String? allergies;
  final String? medications;
  final String? observations;

  factory MedicalInfo.fromJson(Json j) => MedicalInfo(
        injuries: _s(j['injuries']),
        physicalRestrictions: _s(j['physicalRestrictions']),
        allergies: _s(j['allergies']),
        medications: _s(j['medications']),
        observations: _s(j['observations']),
      );
}

class AthleteProfile {
  AthleteProfile({required this.id, required this.firstName, required this.lastName, required this.fullName, required this.email, this.phone, this.avatarUrl, this.birthDate, this.age, this.gender, this.address, this.heightCm, required this.level, this.goal, this.coachName, this.nutritionistName, required this.checkInCode, required this.joinedOn, this.bloodType, this.emergencyContactName, this.emergencyContactPhone, this.emergencyContactRelation, this.medical});

  final String id;
  final String firstName;
  final String lastName;
  final String fullName;
  final String email;
  final String? phone;
  final String? avatarUrl;
  final String? birthDate;
  final int? age;
  final String? gender;
  final String? address;
  final double? heightCm;
  final String level;
  final String? goal;
  final String? coachName;
  final String? nutritionistName;
  final String checkInCode;
  final String joinedOn;
  final String? bloodType;
  final String? emergencyContactName;
  final String? emergencyContactPhone;
  final String? emergencyContactRelation;
  final MedicalInfo? medical;

  /// Cuerpo para PUT /api/athletes/{id}: conserva todos los datos actuales y aplica solo los cambios.
  /// (El atleta no puede cambiar su nivel ni sus asignaciones; la API los ignora.)
  Json toUpdateJson({String? phone, String? goal, String? emergencyContactName, String? emergencyContactPhone, String? emergencyContactRelation}) => {
        'firstName': firstName,
        'lastName': lastName,
        'phone': phone ?? this.phone,
        'birthDate': birthDate,
        'gender': gender,
        'address': address,
        'emergencyContactName': emergencyContactName ?? this.emergencyContactName,
        'emergencyContactPhone': emergencyContactPhone ?? this.emergencyContactPhone,
        'emergencyContactRelation': emergencyContactRelation ?? this.emergencyContactRelation,
        'bloodType': bloodType,
        'heightCm': heightCm,
        'goal': goal ?? this.goal,
      };

  factory AthleteProfile.fromJson(Json j) => AthleteProfile(
        id: j['id'] as String,
        firstName: j['firstName'] as String? ?? '',
        lastName: j['lastName'] as String? ?? '',
        fullName: j['fullName'] as String? ?? '',
        email: j['email'] as String? ?? '',
        phone: _s(j['phone']),
        avatarUrl: _s(j['avatarUrl']),
        birthDate: _s(j['birthDate']),
        age: _i(j['age']),
        gender: _s(j['gender']),
        address: _s(j['address']),
        heightCm: _d(j['heightCm']),
        level: j['level'] as String? ?? 'Beginner',
        goal: _s(j['goal']),
        coachName: _s(j['coachName']),
        nutritionistName: _s(j['nutritionistName']),
        checkInCode: j['checkInCode'] as String? ?? '',
        joinedOn: j['joinedOn'] as String? ?? '',
        bloodType: _s(j['bloodType']),
        emergencyContactName: _s(j['emergencyContactName']),
        emergencyContactPhone: _s(j['emergencyContactPhone']),
        emergencyContactRelation: _s(j['emergencyContactRelation']),
        medical: j['medical'] == null ? null : MedicalInfo.fromJson(j['medical'] as Json),
      );
}

class CheckInResult {
  CheckInResult({required this.alreadyRegistered, required this.membershipOk, required this.message, this.className, this.membership});
  final bool alreadyRegistered;
  final bool membershipOk;
  final String message;
  final String? className;
  final MembershipBrief? membership;

  factory CheckInResult.fromJson(Json j) => CheckInResult(
        alreadyRegistered: j['alreadyRegistered'] as bool? ?? false,
        membershipOk: j['membershipOk'] as bool? ?? true,
        message: j['message'] as String? ?? '',
        className: (j['attendance'] as Json?)?['className'] as String?,
        membership: j['membership'] == null ? null : MembershipBrief.fromJson(j['membership'] as Json),
      );
}

// ---------------------------------------------------------------- PRs
class Exercise {
  Exercise({required this.id, required this.name, required this.category, required this.unit});
  final int id;
  final String name;
  final String category; // Strength | Gymnastics
  final String unit; // Kg | Reps

  bool get isKg => unit == 'Kg';

  factory Exercise.fromJson(Json j) => Exercise(id: _i0(j['id']), name: j['name'] as String, category: j['category'] as String, unit: j['unit'] as String);
}

class RepMax {
  RepMax({required this.reps, required this.value, required this.achievedOn});
  final int reps;
  final double value;
  final String achievedOn;

  factory RepMax.fromJson(Json j) => RepMax(reps: _i0(j['reps']), value: _d0(j['value']), achievedOn: j['achievedOn'] as String);
}

class CurrentPr {
  CurrentPr({required this.exerciseId, required this.exercise, required this.category, required this.unit, this.oneRepMax, this.estimatedOneRepMax, this.maxReps, required this.repMaxes, required this.lastAchievedOn});

  final int exerciseId;
  final String exercise;
  final String category;
  final String unit;
  final double? oneRepMax;
  final double? estimatedOneRepMax;
  final int? maxReps;
  final List<RepMax> repMaxes;
  final String lastAchievedOn;

  bool get isKg => unit == 'Kg';

  factory CurrentPr.fromJson(Json j) => CurrentPr(
        exerciseId: _i0(j['exerciseId']),
        exercise: j['exercise'] as String,
        category: j['category'] as String,
        unit: j['unit'] as String,
        oneRepMax: _d(j['oneRepMax']),
        estimatedOneRepMax: _d(j['estimatedOneRepMax']),
        maxReps: _i(j['maxReps']),
        repMaxes: _list(j['repMaxes'], RepMax.fromJson),
        lastAchievedOn: j['lastAchievedOn'] as String? ?? '',
      );
}

class PrHistoryItem {
  PrHistoryItem({required this.id, this.reps, required this.value, this.previousValue, required this.unit, required this.achievedOn, required this.source});
  final String id;
  final int? reps;
  final double value;
  final double? previousValue;
  final String unit;
  final String achievedOn;
  final String source;

  factory PrHistoryItem.fromJson(Json j) => PrHistoryItem(
        id: j['id'] as String,
        reps: _i(j['reps']),
        value: _d0(j['value']),
        previousValue: _d(j['previousValue']),
        unit: (j['unit'] as String? ?? '').toLowerCase(),
        achievedOn: j['achievedOn'] as String,
        source: j['source'] as String? ?? 'Log',
      );
}

class LogEntry {
  LogEntry({required this.id, required this.reps, this.weightKg, required this.performedOn, this.notes, this.estimatedOneRepMax});
  final String id;
  final int reps;
  final double? weightKg;
  final String performedOn;
  final String? notes;
  final double? estimatedOneRepMax;

  factory LogEntry.fromJson(Json j) => LogEntry(
        id: j['id'] as String,
        reps: _i0(j['reps']),
        weightKg: _d(j['weightKg']),
        performedOn: j['performedOn'] as String,
        notes: _s(j['notes']),
        estimatedOneRepMax: _d(j['estimatedOneRepMax']),
      );
}

// ---------------------------------------------------------------- Evolución física y pruebas
class WeightPoint {
  WeightPoint({required this.date, required this.weightKg, this.bodyFatPct, this.muscleMassKg, this.bmi});
  final String date;
  final double weightKg;
  final double? bodyFatPct;
  final double? muscleMassKg;
  final double? bmi;

  factory WeightPoint.fromJson(Json j) => WeightPoint(
        date: j['date'] as String,
        weightKg: _d0(j['weightKg']),
        bodyFatPct: _d(j['bodyFatPct']),
        muscleMassKg: _d(j['muscleMassKg']),
        bmi: _d(j['bmi']),
      );
}

class HarvardTest {
  HarvardTest({required this.id, required this.testDate, required this.result, required this.classification, required this.classificationLabel, required this.durationSeconds});
  final String id;
  final String testDate;
  final double result;
  final String classification;
  final String classificationLabel;
  final int durationSeconds;

  factory HarvardTest.fromJson(Json j) => HarvardTest(
        id: j['id'] as String,
        testDate: j['testDate'] as String,
        result: _d0(j['result']),
        classification: j['classification'] as String,
        classificationLabel: j['classificationLabel'] as String? ?? '',
        durationSeconds: _i0(j['durationSeconds']),
      );
}

class MaxRepSummary {
  MaxRepSummary({required this.exercise, required this.exerciseLabel, this.best, this.bestDate, this.last, this.previous, required this.tests});
  final String exercise;
  final String exerciseLabel;
  final int? best;
  final String? bestDate;
  final int? last;
  final int? previous;
  final int tests;

  factory MaxRepSummary.fromJson(Json j) => MaxRepSummary(
        exercise: j['exercise'] as String,
        exerciseLabel: j['exerciseLabel'] as String? ?? '',
        best: _i(j['best']),
        bestDate: _s(j['bestDate']),
        last: _i(j['last']),
        previous: _i(j['previous']),
        tests: _i0(j['tests']),
      );
}

// ---------------------------------------------------------------- Membresías y pagos
class Plan {
  Plan({required this.id, required this.name, required this.period, required this.durationMonths, required this.price, required this.currency, required this.includesNutrition, this.description, required this.benefits, required this.monthlyEquivalent});

  final String id;
  final String name;
  final String period;
  final int durationMonths;
  final double price;
  final String currency;
  final bool includesNutrition;
  final String? description;
  final List<String> benefits;
  final double monthlyEquivalent;

  factory Plan.fromJson(Json j) => Plan(
        id: j['id'] as String,
        name: j['name'] as String,
        period: j['period'] as String,
        durationMonths: _i0(j['durationMonths']),
        price: _d0(j['price']),
        currency: j['currency'] as String? ?? 'MXN',
        includesNutrition: j['includesNutrition'] as bool? ?? false,
        description: _s(j['description']),
        benefits: _strings(j['benefits']),
        monthlyEquivalent: _d0(j['monthlyEquivalent']),
      );
}

class Payment {
  Payment({required this.id, required this.amount, required this.currency, required this.method, required this.methodLabel, required this.status, required this.concept, this.dueDate, this.paidAt, required this.createdAt});

  final String id;
  final double amount;
  final String currency;
  final String method;
  final String methodLabel;
  final String status; // Paid | Pending | Overdue | Cancelled
  final String concept;
  final String? dueDate;
  final DateTime? paidAt;
  final DateTime createdAt;

  bool get isOpen => status == 'Pending' || status == 'Overdue';

  factory Payment.fromJson(Json j) => Payment(
        id: j['id'] as String,
        amount: _d0(j['amount']),
        currency: j['currency'] as String? ?? 'MXN',
        method: j['method'] as String,
        methodLabel: j['methodLabel'] as String? ?? '',
        status: j['status'] as String,
        concept: j['concept'] as String? ?? '',
        dueDate: _s(j['dueDate']),
        paidAt: _dt(j['paidAt']),
        createdAt: _dt(j['createdAt']) ?? DateTime.now(),
      );
}

class Providers {
  Providers({required this.stripe, required this.mercadoPago});
  final bool stripe;
  final bool mercadoPago;

  factory Providers.fromJson(Json j) => Providers(stripe: j['stripe'] as bool? ?? false, mercadoPago: j['mercadoPago'] as bool? ?? false);
}

// ---------------------------------------------------------------- Nutrición
class Evaluation {
  Evaluation({required this.id, required this.date, required this.weightKg, this.bmi, this.bmiCategory, this.bodyFatPct, this.muscleMassKg, this.visceralFat, this.bodyWaterPct, this.basalKcal, this.waistCm, this.hipCm, this.observations, this.nutritionistName, this.weightDelta, this.bodyFatDelta, this.muscleDelta});
  final String id;
  final String date;
  final double weightKg;
  final double? bmi;
  final String? bmiCategory;
  final double? bodyFatPct;
  final double? muscleMassKg;
  final double? visceralFat;
  final double? bodyWaterPct;
  final int? basalKcal;
  final double? waistCm;
  final double? hipCm;
  final String? observations;
  final String? nutritionistName;
  final double? weightDelta;
  final double? bodyFatDelta;
  final double? muscleDelta;

  factory Evaluation.fromJson(Json j) => Evaluation(
        id: j['id'] as String,
        date: j['evaluationDate'] as String,
        weightKg: _d0(j['weightKg']),
        bmi: _d(j['bmi']),
        bmiCategory: _s(j['bmiCategory']),
        bodyFatPct: _d(j['bodyFatPct']),
        muscleMassKg: _d(j['muscleMassKg']),
        visceralFat: _d(j['visceralFat']),
        bodyWaterPct: _d(j['bodyWaterPct']),
        basalKcal: _i(j['basalMetabolismKcal']),
        waistCm: _d(j['waistCm']),
        hipCm: _d(j['hipCm']),
        observations: _s(j['observations']),
        nutritionistName: _s(j['nutritionistName']),
        weightDelta: _d(j['weightDelta']),
        bodyFatDelta: _d(j['bodyFatDelta']),
        muscleDelta: _d(j['muscleDelta']),
      );
}

class Diet {
  Diet({required this.id, required this.title, this.description, this.fileName, this.fileUrl, required this.startDate, this.endDate, required this.isActive, this.nutritionistName});
  final String id;
  final String title;
  final String? description;
  final String? fileName;
  final String? fileUrl;
  final String startDate;
  final String? endDate;
  final bool isActive;
  final String? nutritionistName;

  factory Diet.fromJson(Json j) => Diet(
        id: j['id'] as String,
        title: j['title'] as String,
        description: _s(j['description']),
        fileName: _s(j['fileName']),
        fileUrl: _s(j['fileUrl']),
        startDate: j['startDate'] as String,
        endDate: _s(j['endDate']),
        isActive: j['isActive'] as bool? ?? false,
        nutritionistName: _s(j['nutritionistName']),
      );
}

class NutritionNote {
  NutritionNote({required this.id, required this.note, required this.date, this.authorName});
  final String id;
  final String note;
  final String date;
  final String? authorName;

  factory NutritionNote.fromJson(Json j) => NutritionNote(id: j['id'] as String, note: j['note'] as String? ?? '', date: j['noteDate'] as String, authorName: _s(j['authorName']));
}

class ProgressPhoto {
  ProgressPhoto({required this.id, required this.angle, required this.url});
  final String id;
  final String angle; // Front | LeftProfile | RightProfile | Back
  final String url;

  factory ProgressPhoto.fromJson(Json j) => ProgressPhoto(id: j['id'] as String, angle: j['angle'] as String, url: j['url'] as String);
}

class PhotoSet {
  PhotoSet({required this.date, required this.photos});
  final String date;
  final List<ProgressPhoto> photos;

  factory PhotoSet.fromJson(Json j) => PhotoSet(date: j['date'] as String, photos: _list(j['photos'], ProgressPhoto.fromJson));
}

// ---------------------------------------------------------------- Análisis con IA
class AiAnalysis {
  AiAnalysis({required this.kind, required this.source, required this.summary, required this.highlights, required this.recommendations, required this.riskLevel, required this.generatedAt});
  final String kind; // Performance | Nutrition
  final String source; // azure-openai | reglas
  final String summary;
  final List<String> highlights;
  final List<String> recommendations;
  final String riskLevel; // bajo | medio | alto
  final DateTime generatedAt;

  factory AiAnalysis.fromJson(Json j) => AiAnalysis(
        kind: j['kind'] as String? ?? 'Performance',
        source: j['source'] as String? ?? '',
        summary: j['summary'] as String? ?? '',
        highlights: _strings(j['highlights']),
        recommendations: _strings(j['recommendations']),
        riskLevel: (j['riskLevel'] as String? ?? 'bajo').toLowerCase(),
        generatedAt: _dt(j['generatedAt']) ?? DateTime.now(),
      );
}

// ---------------------------------------------------------------- Notificaciones y promociones
class NotificationItem {
  NotificationItem({required this.id, required this.title, required this.body, required this.type, this.link, required this.isRead, required this.createdAt});
  final String id;
  final String title;
  final String body;
  final String type;
  final String? link;
  final bool isRead;
  final DateTime createdAt;

  factory NotificationItem.fromJson(Json j) => NotificationItem(
        id: j['id'] as String,
        title: j['title'] as String,
        body: j['body'] as String? ?? '',
        type: j['type'] as String? ?? '',
        link: _s(j['link']),
        isRead: j['isRead'] as bool? ?? false,
        createdAt: _dt(j['createdAt']) ?? DateTime.now(),
      );
}

class Promotion {
  Promotion({required this.id, required this.title, this.description, this.imageUrl, this.linkUrl});
  final String id;
  final String title;
  final String? description;
  final String? imageUrl;
  final String? linkUrl;

  factory Promotion.fromJson(Json j) => Promotion(
        id: j['id'] as String,
        title: j['title'] as String,
        description: _s(j['description']),
        imageUrl: _s(j['imageUrl']),
        linkUrl: _s(j['linkUrl']),
      );
}

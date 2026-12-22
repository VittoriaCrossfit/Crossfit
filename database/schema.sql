-- =====================================================================
--  VITTORIA CROSSFIT — Esquema de base de datos (PostgreSQL 15+)
--  Fuente de verdad del modelo de datos. La API lo ejecuta automáticamente
--  si la base está vacía (Database:AutoCreateSchema = true) o puede
--  ejecutarse a mano:  psql -d vittoria -f schema.sql
--
--  Convenciones:
--   * Tablas y columnas en snake_case (EF Core usa UseSnakeCaseNamingConvention).
--   * Los enums se guardan como texto con CHECK (coinciden con los enums de C#).
--   * Fechas de calendario -> date ; horas de clase -> time ; marcas de tiempo -> timestamptz (UTC).
-- =====================================================================

-- ---------------------------------------------------------------------
-- SUCURSALES Y USUARIOS
-- ---------------------------------------------------------------------
CREATE TABLE branches (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name            varchar(120) NOT NULL,
    address         varchar(300),
    phone           varchar(30),
    email           varchar(150),
    checkin_secret  varchar(64)  NOT NULL DEFAULT replace(gen_random_uuid()::text, '-', ''),
    is_active       boolean      NOT NULL DEFAULT true,
    created_at      timestamptz  NOT NULL DEFAULT now()
);

CREATE TABLE users (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    email           varchar(150) NOT NULL,
    password_hash   varchar(300) NOT NULL,
    first_name      varchar(80)  NOT NULL,
    last_name       varchar(120) NOT NULL,
    phone           varchar(30),
    role            varchar(20)  NOT NULL CHECK (role IN ('Admin','Coach','Nutritionist','Athlete')),
    is_active       boolean      NOT NULL DEFAULT true,
    branch_id       uuid REFERENCES branches(id) ON DELETE SET NULL,
    avatar_key      varchar(400),
    last_login_at   timestamptz,
    deleted_at      timestamptz,
    created_at      timestamptz  NOT NULL DEFAULT now(),
    updated_at      timestamptz  NOT NULL DEFAULT now()
);
-- Un correo solo puede repetirse si el usuario anterior fue eliminado (borrado lógico).
CREATE UNIQUE INDEX ux_users_email_active ON users (email) WHERE deleted_at IS NULL;
CREATE INDEX ix_users_role ON users (role) WHERE deleted_at IS NULL;

CREATE TABLE refresh_tokens (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash  varchar(128) NOT NULL UNIQUE,
    expires_at  timestamptz NOT NULL,
    revoked_at  timestamptz,
    created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_refresh_tokens_user ON refresh_tokens (user_id);

CREATE TABLE password_reset_tokens (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash  varchar(128) NOT NULL UNIQUE,
    expires_at  timestamptz NOT NULL,
    used_at     timestamptz,
    created_at  timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------
-- ATLETAS (id = users.id, relación 1:1)
-- ---------------------------------------------------------------------
CREATE TABLE athletes (
    id                          uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    birth_date                  date,
    gender                      varchar(10) CHECK (gender IN ('Male','Female','Other')),
    address                     varchar(300),
    emergency_contact_name      varchar(150),
    emergency_contact_phone     varchar(30),
    emergency_contact_relation  varchar(60),
    blood_type                  varchar(3) CHECK (blood_type IN ('A+','A-','B+','B-','AB+','AB-','O+','O-')),
    height_cm                   numeric(5,1) CHECK (height_cm IS NULL OR height_cm BETWEEN 80 AND 250),
    level                       varchar(20) NOT NULL DEFAULT 'Beginner'
                                CHECK (level IN ('Beginner','Intermediate','Advanced','Competitor')),
    goal                        varchar(300),
    coach_id                    uuid REFERENCES users(id) ON DELETE SET NULL,
    nutritionist_id             uuid REFERENCES users(id) ON DELETE SET NULL,
    check_in_code               varchar(40) NOT NULL UNIQUE,
    joined_on                   date NOT NULL DEFAULT current_date
);
CREATE INDEX ix_athletes_coach ON athletes (coach_id);
CREATE INDEX ix_athletes_nutritionist ON athletes (nutritionist_id);

CREATE TABLE athlete_medical_info (
    athlete_id              uuid PRIMARY KEY REFERENCES athletes(id) ON DELETE CASCADE,
    injuries                text,
    physical_restrictions   text,
    allergies               text,
    medications             text,
    observations            text,
    updated_at              timestamptz NOT NULL DEFAULT now(),
    updated_by              uuid REFERENCES users(id) ON DELETE SET NULL
);

-- ---------------------------------------------------------------------
-- MEMBRESÍAS Y PAGOS
-- ---------------------------------------------------------------------
CREATE TABLE membership_plans (
    id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name                varchar(120) NOT NULL,
    period              varchar(12)  NOT NULL CHECK (period IN ('Monthly','Quarterly','Annual')),
    duration_months     integer      NOT NULL CHECK (duration_months > 0),
    price               numeric(10,2) NOT NULL CHECK (price >= 0),
    currency            char(3)      NOT NULL DEFAULT 'MXN',
    includes_nutrition  boolean      NOT NULL DEFAULT false,
    description         text,
    benefits            text[]       NOT NULL DEFAULT '{}',
    is_active           boolean      NOT NULL DEFAULT true,
    sort_order          integer      NOT NULL DEFAULT 0,
    created_at          timestamptz  NOT NULL DEFAULT now()
);

CREATE TABLE memberships (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    athlete_id  uuid NOT NULL REFERENCES athletes(id) ON DELETE CASCADE,
    plan_id     uuid NOT NULL REFERENCES membership_plans(id),
    start_date  date NOT NULL,
    end_date    date NOT NULL,
    status      varchar(16) NOT NULL CHECK (status IN ('Active','Expired','Cancelled','PendingPayment')),
    price       numeric(10,2) NOT NULL,
    created_at  timestamptz NOT NULL DEFAULT now(),
    created_by  uuid REFERENCES users(id) ON DELETE SET NULL,
    CHECK (end_date >= start_date)
);
CREATE INDEX ix_memberships_athlete ON memberships (athlete_id, end_date DESC);
CREATE INDEX ix_memberships_status ON memberships (status, end_date);

CREATE TABLE payments (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    athlete_id      uuid NOT NULL REFERENCES athletes(id) ON DELETE CASCADE,
    membership_id   uuid REFERENCES memberships(id) ON DELETE SET NULL,
    amount          numeric(10,2) NOT NULL CHECK (amount >= 0),
    currency        char(3) NOT NULL DEFAULT 'MXN',
    method          varchar(12) NOT NULL CHECK (method IN ('Cash','Transfer','Card','Stripe','MercadoPago')),
    status          varchar(10) NOT NULL CHECK (status IN ('Paid','Pending','Overdue','Cancelled')),
    concept         varchar(200) NOT NULL,
    due_date        date,
    paid_at         timestamptz,
    reference       varchar(120),
    provider_id     varchar(200),
    notes           text,
    registered_by   uuid REFERENCES users(id) ON DELETE SET NULL,
    created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_payments_status ON payments (status, due_date);
CREATE INDEX ix_payments_athlete ON payments (athlete_id, created_at DESC);
CREATE INDEX ix_payments_paid_at ON payments (paid_at) WHERE status = 'Paid';

-- ---------------------------------------------------------------------
-- HORARIOS, CLASES, RESERVACIONES Y ASISTENCIA
-- ---------------------------------------------------------------------
CREATE TABLE class_schedules (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    branch_id   uuid NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    name        varchar(80) NOT NULL DEFAULT 'CrossFit',
    day_of_week integer NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),   -- 0 = domingo (igual que System.DayOfWeek)
    start_time  time NOT NULL,
    end_time    time NOT NULL,
    capacity    integer NOT NULL CHECK (capacity > 0),
    coach_id    uuid REFERENCES users(id) ON DELETE SET NULL,
    is_active   boolean NOT NULL DEFAULT true,
    created_at  timestamptz NOT NULL DEFAULT now(),
    CHECK (end_time > start_time)
);

CREATE TABLE class_sessions (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    schedule_id uuid REFERENCES class_schedules(id) ON DELETE SET NULL,
    branch_id   uuid NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    name        varchar(80) NOT NULL,
    date        date NOT NULL,
    start_time  time NOT NULL,
    end_time    time NOT NULL,
    capacity    integer NOT NULL CHECK (capacity > 0),
    coach_id    uuid REFERENCES users(id) ON DELETE SET NULL,
    status      varchar(10) NOT NULL DEFAULT 'Scheduled' CHECK (status IN ('Scheduled','Cancelled')),
    created_at  timestamptz NOT NULL DEFAULT now(),
    UNIQUE (schedule_id, date)
);
CREATE INDEX ix_class_sessions_date ON class_sessions (date, start_time);

CREATE TABLE reservations (
    id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id        uuid NOT NULL REFERENCES class_sessions(id) ON DELETE CASCADE,
    athlete_id        uuid NOT NULL REFERENCES athletes(id) ON DELETE CASCADE,
    status            varchar(10) NOT NULL CHECK (status IN ('Confirmed','Pending','Cancelled')),
    waitlist_position integer,
    created_at        timestamptz NOT NULL DEFAULT now(),
    updated_at        timestamptz NOT NULL DEFAULT now(),
    cancelled_at      timestamptz
);
-- Un atleta no puede tener dos reservaciones vigentes en la misma clase.
CREATE UNIQUE INDEX ux_reservations_active ON reservations (session_id, athlete_id) WHERE status <> 'Cancelled';
CREATE INDEX ix_reservations_athlete ON reservations (athlete_id, created_at DESC);

CREATE TABLE attendances (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    athlete_id      uuid NOT NULL REFERENCES athletes(id) ON DELETE CASCADE,
    branch_id       uuid REFERENCES branches(id) ON DELETE SET NULL,
    session_id      uuid REFERENCES class_sessions(id) ON DELETE SET NULL,
    check_in_date   date NOT NULL,
    check_in_time   time NOT NULL,
    method          varchar(8) NOT NULL CHECK (method IN ('QR','Manual')),
    registered_by   uuid REFERENCES users(id) ON DELETE SET NULL,
    created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_attendances_athlete_date ON attendances (athlete_id, check_in_date DESC);
CREATE INDEX ix_attendances_date ON attendances (check_in_date);

-- ---------------------------------------------------------------------
-- ENTRENAMIENTO: EJERCICIOS, WODs, RESULTADOS, PRs
-- ---------------------------------------------------------------------
CREATE TABLE exercises (
    id          serial PRIMARY KEY,
    name        varchar(60) NOT NULL UNIQUE,
    category    varchar(12) NOT NULL CHECK (category IN ('Strength','Gymnastics')),
    unit        varchar(6)  NOT NULL CHECK (unit IN ('Kg','Reps')),
    sort_order  integer NOT NULL DEFAULT 0,
    is_active   boolean NOT NULL DEFAULT true
);

CREATE TABLE wods (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    date             date NOT NULL,
    name             varchar(120) NOT NULL,
    type             varchar(14) NOT NULL CHECK (type IN ('Strength','Metcon','Gymnastics','Weightlifting','Endurance','Mobility')),
    description      text NOT NULL,
    time_cap_minutes integer CHECK (time_cap_minutes IS NULL OR time_cap_minutes BETWEEN 1 AND 240),
    level            varchar(14) NOT NULL DEFAULT 'All' CHECK (level IN ('All','Beginner','Intermediate','Advanced')),
    score_type       varchar(8)  NOT NULL DEFAULT 'ForTime' CHECK (score_type IN ('ForTime','Amrap','Reps','Load','None')),
    exercise_id      integer REFERENCES exercises(id) ON DELETE SET NULL,  -- WOD de fuerza ligado a un ejercicio => detección de PR
    rep_scheme       integer CHECK (rep_scheme IS NULL OR rep_scheme BETWEEN 1 AND 20),  -- 1 = 1RM, 3 = 3RM, ...
    branch_id        uuid REFERENCES branches(id) ON DELETE SET NULL,
    sort_order       integer NOT NULL DEFAULT 0,
    is_published     boolean NOT NULL DEFAULT true,
    ai_generated     boolean NOT NULL DEFAULT false,
    created_by       uuid REFERENCES users(id) ON DELETE SET NULL,
    created_at       timestamptz NOT NULL DEFAULT now(),
    updated_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_wods_date ON wods (date, sort_order);

CREATE TABLE wod_results (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    wod_id         uuid NOT NULL REFERENCES wods(id) ON DELETE CASCADE,
    athlete_id     uuid NOT NULL REFERENCES athletes(id) ON DELETE CASCADE,
    time_seconds   integer CHECK (time_seconds IS NULL OR time_seconds > 0),
    weight_kg      numeric(6,2) CHECK (weight_kg IS NULL OR weight_kg >= 0),
    rounds         integer CHECK (rounds IS NULL OR rounds >= 0),
    reps           integer CHECK (reps IS NULL OR reps >= 0),
    division       varchar(6) NOT NULL DEFAULT 'RX' CHECK (division IN ('RX','Scaled')),
    notes          text,
    performed_on   date NOT NULL,
    registered_by  uuid REFERENCES users(id) ON DELETE SET NULL,
    created_at     timestamptz NOT NULL DEFAULT now(),
    updated_at     timestamptz NOT NULL DEFAULT now(),
    UNIQUE (wod_id, athlete_id)
);
CREATE INDEX ix_wod_results_athlete ON wod_results (athlete_id, performed_on DESC);

CREATE TABLE exercise_logs (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    athlete_id    uuid NOT NULL REFERENCES athletes(id) ON DELETE CASCADE,
    exercise_id   integer NOT NULL REFERENCES exercises(id),
    reps          integer NOT NULL CHECK (reps > 0),
    weight_kg     numeric(6,2) CHECK (weight_kg IS NULL OR weight_kg > 0),
    performed_on  date NOT NULL,
    notes         text,
    created_by    uuid REFERENCES users(id) ON DELETE SET NULL,
    created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_exercise_logs_athlete ON exercise_logs (athlete_id, exercise_id, performed_on DESC);

-- Historial de PRs: cada fila es un récord superado. El PR vigente es el valor máximo.
--  * Fuerza:      reps = esquema (1RM, 3RM...), value = kg
--  * Gimnásticos: reps = NULL, value = repeticiones máximas
CREATE TABLE personal_records (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    athlete_id      uuid NOT NULL REFERENCES athletes(id) ON DELETE CASCADE,
    exercise_id     integer NOT NULL REFERENCES exercises(id),
    reps            integer,
    value           numeric(7,2) NOT NULL CHECK (value > 0),
    previous_value  numeric(7,2),
    achieved_on     date NOT NULL,
    source          varchar(12) NOT NULL CHECK (source IN ('Log','WodResult','MaxRepTest','Manual')),
    source_id       uuid,
    created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_prs_athlete ON personal_records (athlete_id, exercise_id, reps, value DESC);
CREATE INDEX ix_prs_achieved ON personal_records (achieved_on DESC);

-- ---------------------------------------------------------------------
-- EVALUACIONES FÍSICAS
-- ---------------------------------------------------------------------
CREATE TABLE harvard_tests (
    id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    athlete_id          uuid NOT NULL REFERENCES athletes(id) ON DELETE CASCADE,
    test_date           date NOT NULL,
    duration_seconds    integer NOT NULL DEFAULT 300 CHECK (duration_seconds BETWEEN 1 AND 300),
    heart_rate          integer NOT NULL CHECK (heart_rate BETWEEN 20 AND 150),          -- pulsaciones 1:00-1:30 (conteo de 30 s)
    heart_rate_second   integer CHECK (heart_rate_second IS NULL OR heart_rate_second BETWEEN 20 AND 150),  -- 2:00-2:30
    heart_rate_third    integer CHECK (heart_rate_third  IS NULL OR heart_rate_third  BETWEEN 20 AND 150),  -- 3:00-3:30
    result              numeric(6,2) NOT NULL,
    classification      varchar(12) NOT NULL CHECK (classification IN ('Excellent','Good','Average','LowAverage','Poor')),
    notes               text,
    registered_by       uuid REFERENCES users(id) ON DELETE SET NULL,
    created_at          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_harvard_athlete ON harvard_tests (athlete_id, test_date DESC);

CREATE TABLE max_rep_tests (
    id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    athlete_id        uuid NOT NULL REFERENCES athletes(id) ON DELETE CASCADE,
    test_date         date NOT NULL,
    exercise          varchar(10) NOT NULL CHECK (exercise IN ('PullUps','PushUps','SitUps','Burpees','AirSquats','Dips')),
    reps              integer NOT NULL CHECK (reps >= 0),
    duration_seconds  integer CHECK (duration_seconds IS NULL OR duration_seconds > 0),
    notes             text,
    registered_by     uuid REFERENCES users(id) ON DELETE SET NULL,
    created_at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_max_rep_athlete ON max_rep_tests (athlete_id, exercise, test_date DESC);

-- ---------------------------------------------------------------------
-- NUTRICIÓN
-- ---------------------------------------------------------------------
CREATE TABLE body_evaluations (
    id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    athlete_id              uuid NOT NULL REFERENCES athletes(id) ON DELETE CASCADE,
    evaluation_date         date NOT NULL,
    weight_kg               numeric(5,2) NOT NULL CHECK (weight_kg BETWEEN 20 AND 350),
    height_cm               numeric(5,1),
    bmi                     numeric(5,2),
    body_fat_pct            numeric(5,2) CHECK (body_fat_pct IS NULL OR body_fat_pct BETWEEN 1 AND 75),
    muscle_mass_kg          numeric(5,2),
    visceral_fat            numeric(5,2),
    body_water_pct          numeric(5,2),
    bone_mass_kg            numeric(5,2),
    basal_metabolism_kcal   integer,
    neck_cm                 numeric(5,1),
    chest_cm                numeric(5,1),
    waist_cm                numeric(5,1),
    abdomen_cm              numeric(5,1),
    hip_cm                  numeric(5,1),
    arm_cm                  numeric(5,1),
    thigh_cm                numeric(5,1),
    calf_cm                 numeric(5,1),
    observations            text,
    nutritionist_id         uuid REFERENCES users(id) ON DELETE SET NULL,
    created_at              timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_body_eval_athlete ON body_evaluations (athlete_id, evaluation_date DESC);

CREATE TABLE diet_plans (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    athlete_id       uuid NOT NULL REFERENCES athletes(id) ON DELETE CASCADE,
    nutritionist_id  uuid REFERENCES users(id) ON DELETE SET NULL,
    title            varchar(150) NOT NULL,
    description      text,
    file_key         varchar(400),
    file_name        varchar(255),
    content_type     varchar(100),
    start_date       date NOT NULL,
    end_date         date,
    is_active        boolean NOT NULL DEFAULT true,
    created_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_diet_plans_athlete ON diet_plans (athlete_id, start_date DESC);

CREATE TABLE nutrition_notes (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    athlete_id  uuid NOT NULL REFERENCES athletes(id) ON DELETE CASCADE,
    author_id   uuid REFERENCES users(id) ON DELETE SET NULL,
    note        text NOT NULL,
    note_date   date NOT NULL,
    created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_nutrition_notes_athlete ON nutrition_notes (athlete_id, note_date DESC);

CREATE TABLE progress_photos (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    athlete_id   uuid NOT NULL REFERENCES athletes(id) ON DELETE CASCADE,
    photo_date   date NOT NULL,
    angle        varchar(12) NOT NULL CHECK (angle IN ('Front','LeftProfile','RightProfile','Back')),
    file_key     varchar(400) NOT NULL,
    uploaded_by  uuid REFERENCES users(id) ON DELETE SET NULL,
    created_at   timestamptz NOT NULL DEFAULT now(),
    UNIQUE (athlete_id, photo_date, angle)
);

-- ---------------------------------------------------------------------
-- IA, NOTIFICACIONES, PROMOCIONES Y AUDITORÍA
-- ---------------------------------------------------------------------
CREATE TABLE ai_alerts (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    athlete_id   uuid REFERENCES athletes(id) ON DELETE CASCADE,
    type         varchar(12) NOT NULL CHECK (type IN ('Attendance','BodyFat','Weight','MuscleMass','Strength','Payment','Membership')),
    severity     varchar(10) NOT NULL CHECK (severity IN ('Positive','Info','Warning','Critical')),
    audience     varchar(14) NOT NULL CHECK (audience IN ('All','Coach','Nutritionist','Admin')),
    title        varchar(150) NOT NULL,
    message      text NOT NULL,
    dedup_key    varchar(200) NOT NULL,
    is_read      boolean NOT NULL DEFAULT false,
    resolved_at  timestamptz,
    created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_ai_alerts_open ON ai_alerts (audience, created_at DESC) WHERE resolved_at IS NULL;
CREATE INDEX ix_ai_alerts_dedup ON ai_alerts (dedup_key, created_at DESC);

CREATE TABLE ai_insights (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    athlete_id  uuid NOT NULL REFERENCES athletes(id) ON DELETE CASCADE,
    kind        varchar(12) NOT NULL CHECK (kind IN ('Performance','Nutrition')),
    source      varchar(30) NOT NULL,
    content     text NOT NULL,
    created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_ai_insights_athlete ON ai_insights (athlete_id, kind, created_at DESC);

CREATE TABLE notifications (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title       varchar(150) NOT NULL,
    body        text NOT NULL,
    type        varchar(40) NOT NULL,
    link        varchar(300),
    read_at     timestamptz,
    created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_notifications_user ON notifications (user_id, created_at DESC);

CREATE TABLE device_tokens (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id       uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token         varchar(400) NOT NULL UNIQUE,
    platform      varchar(20) NOT NULL,
    created_at    timestamptz NOT NULL DEFAULT now(),
    last_seen_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE promotions (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    title        varchar(150) NOT NULL,
    description  text,
    image_key    varchar(400),          -- archivo subido (Blob / almacenamiento local)
    image_url    varchar(500),          -- o ruta pública fija, p. ej. /promos/vittoria-flyer.jpg
    link_url     varchar(500),
    audience     varchar(10) NOT NULL DEFAULT 'All' CHECK (audience IN ('All','Athletes','Public')),
    start_date   date,
    end_date     date,
    is_active    boolean NOT NULL DEFAULT true,
    sort_order   integer NOT NULL DEFAULT 0,
    created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE audit_logs (
    id          bigserial PRIMARY KEY,
    user_id     uuid,
    action      varchar(80) NOT NULL,
    entity      varchar(60) NOT NULL,
    entity_id   varchar(60),
    details     text,
    ip          varchar(60),
    created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_audit_logs_created ON audit_logs (created_at DESC);

-- Catálogo fijo de ejercicios con detección automática de PR
INSERT INTO exercises (name, category, unit, sort_order) VALUES
  ('Back Squat',   'Strength',   'Kg',   1),
  ('Front Squat',  'Strength',   'Kg',   2),
  ('Deadlift',     'Strength',   'Kg',   3),
  ('Strict Press', 'Strength',   'Kg',   4),
  ('Push Press',   'Strength',   'Kg',   5),
  ('Bench Press',  'Strength',   'Kg',   6),
  ('Snatch',       'Strength',   'Kg',   7),
  ('Power Snatch', 'Strength',   'Kg',   8),
  ('Clean',        'Strength',   'Kg',   9),
  ('Power Clean',  'Strength',   'Kg',  10),
  ('Clean & Jerk', 'Strength',   'Kg',  11),
  ('Thruster',     'Strength',   'Kg',  12),
  ('Pull-Ups',     'Gymnastics', 'Reps', 13),
  ('Push-Ups',     'Gymnastics', 'Reps', 14),
  ('Dips',         'Gymnastics', 'Reps', 15),
  ('Toes to Bar',  'Gymnastics', 'Reps', 16),
  ('Muscle Ups',   'Gymnastics', 'Reps', 17);

-- Archivos subidos cuando Storage:Provider = Database (servidores sin disco permanente).
-- La API también la crea si no existe, para bases creadas antes de esta tabla.
CREATE TABLE IF NOT EXISTS stored_files (
    key           varchar(300) PRIMARY KEY,
    content_type  varchar(150) NOT NULL,
    size_bytes    bigint       NOT NULL,
    data          bytea        NOT NULL,
    created_at    timestamptz  NOT NULL DEFAULT now()
);

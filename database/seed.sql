-- =====================================================================
--  VITTORIA CROSSFIT — Datos de demostración
--  Todas las fechas son relativas a current_date, así el demo siempre
--  se ve "vivo". Contraseña de todos los usuarios demo:  Vittoria2026!
--  ¡Cámbiala (o no cargues este archivo) en producción!
-- =====================================================================

-- ---------------------------------------------------------------------
-- Sucursal (datos del flyer oficial)
-- ---------------------------------------------------------------------
INSERT INTO branches (id, name, address, phone, email) VALUES
  ('b1000000-0000-4000-8000-000000000001', 'Vittoria CrossFit — Los Fresnos',
   '134 C P° San Joaquín, Fraccionamiento Los Fresnos', '462 346 6507', 'contacto@vittoria.test');

-- ---------------------------------------------------------------------
-- Usuarios (hash PBKDF2-SHA256 de "Vittoria2026!")
-- ---------------------------------------------------------------------
INSERT INTO users (id, email, password_hash, first_name, last_name, phone, role, branch_id) VALUES
  ('a1000000-0000-4000-8000-000000000001', 'admin@vittoria.test',      'PBKDF2-SHA256$100000$Wh88nnstSm+ODBs9X3qcLg==$e1AeIX8R718Hewt8wC38+3fKzPyiQXZLn93JRgk4WMo=', 'Administración', 'Vittoria', '462 346 6507', 'Admin',        'b1000000-0000-4000-8000-000000000001'),
  ('c1000000-0000-4000-8000-000000000001', 'coach@vittoria.test',      'PBKDF2-SHA256$100000$Wh88nnstSm+ODBs9X3qcLg==$e1AeIX8R718Hewt8wC38+3fKzPyiQXZLn93JRgk4WMo=', 'Juan',    'Pérez',     '462 100 0001', 'Coach',        'b1000000-0000-4000-8000-000000000001'),
  ('c1000000-0000-4000-8000-000000000002', 'daniela@vittoria.test',    'PBKDF2-SHA256$100000$Wh88nnstSm+ODBs9X3qcLg==$e1AeIX8R718Hewt8wC38+3fKzPyiQXZLn93JRgk4WMo=', 'Daniela', 'Ruiz',      '462 100 0002', 'Coach',        'b1000000-0000-4000-8000-000000000001'),
  ('d1000000-0000-4000-8000-000000000001', 'nutriologa@vittoria.test', 'PBKDF2-SHA256$100000$Wh88nnstSm+ODBs9X3qcLg==$e1AeIX8R718Hewt8wC38+3fKzPyiQXZLn93JRgk4WMo=', 'Ana',     'Torres',    '462 100 0003', 'Nutritionist', 'b1000000-0000-4000-8000-000000000001'),
  ('e1000000-0000-4000-8000-000000000001', 'carlos@vittoria.test',     'PBKDF2-SHA256$100000$Wh88nnstSm+ODBs9X3qcLg==$e1AeIX8R718Hewt8wC38+3fKzPyiQXZLn93JRgk4WMo=', 'Carlos',  'Ramírez',   '462 200 0001', 'Athlete',      'b1000000-0000-4000-8000-000000000001'),
  ('e1000000-0000-4000-8000-000000000002', 'mariana@vittoria.test',    'PBKDF2-SHA256$100000$Wh88nnstSm+ODBs9X3qcLg==$e1AeIX8R718Hewt8wC38+3fKzPyiQXZLn93JRgk4WMo=', 'Mariana', 'López',     '462 200 0002', 'Athlete',      'b1000000-0000-4000-8000-000000000001'),
  ('e1000000-0000-4000-8000-000000000003', 'luis@vittoria.test',       'PBKDF2-SHA256$100000$Wh88nnstSm+ODBs9X3qcLg==$e1AeIX8R718Hewt8wC38+3fKzPyiQXZLn93JRgk4WMo=', 'Luis',    'Hernández', '462 200 0003', 'Athlete',      'b1000000-0000-4000-8000-000000000001'),
  ('e1000000-0000-4000-8000-000000000004', 'sofia@vittoria.test',      'PBKDF2-SHA256$100000$Wh88nnstSm+ODBs9X3qcLg==$e1AeIX8R718Hewt8wC38+3fKzPyiQXZLn93JRgk4WMo=', 'Sofía',   'Martínez',  '462 200 0004', 'Athlete',      'b1000000-0000-4000-8000-000000000001'),
  ('e1000000-0000-4000-8000-000000000005', 'diego@vittoria.test',      'PBKDF2-SHA256$100000$Wh88nnstSm+ODBs9X3qcLg==$e1AeIX8R718Hewt8wC38+3fKzPyiQXZLn93JRgk4WMo=', 'Diego',   'Castillo',  '462 200 0005', 'Athlete',      'b1000000-0000-4000-8000-000000000001'),
  ('e1000000-0000-4000-8000-000000000006', 'valeria@vittoria.test',    'PBKDF2-SHA256$100000$Wh88nnstSm+ODBs9X3qcLg==$e1AeIX8R718Hewt8wC38+3fKzPyiQXZLn93JRgk4WMo=', 'Valeria', 'Núñez',     '462 200 0006', 'Athlete',      'b1000000-0000-4000-8000-000000000001'),
  ('e1000000-0000-4000-8000-000000000007', 'jorge@vittoria.test',      'PBKDF2-SHA256$100000$Wh88nnstSm+ODBs9X3qcLg==$e1AeIX8R718Hewt8wC38+3fKzPyiQXZLn93JRgk4WMo=', 'Jorge',   'Medina',    '462 200 0007', 'Athlete',      'b1000000-0000-4000-8000-000000000001'),
  ('e1000000-0000-4000-8000-000000000008', 'paola@vittoria.test',      'PBKDF2-SHA256$100000$Wh88nnstSm+ODBs9X3qcLg==$e1AeIX8R718Hewt8wC38+3fKzPyiQXZLn93JRgk4WMo=', 'Paola',   'Rivas',     '462 200 0008', 'Athlete',      'b1000000-0000-4000-8000-000000000001');

-- ---------------------------------------------------------------------
-- Perfiles de atleta
-- ---------------------------------------------------------------------
INSERT INTO athletes (id, birth_date, gender, address, emergency_contact_name, emergency_contact_phone, emergency_contact_relation,
                      blood_type, height_cm, level, goal, coach_id, nutritionist_id, check_in_code, joined_on) VALUES
  ('e1000000-0000-4000-8000-000000000001', (current_date - interval '34 years 4 months')::date, 'Male',   'Fracc. Los Fresnos, Irapuato', 'Laura Ramírez',  '462 300 0001', 'Esposa',  'O+',  178.0, 'Intermediate', 'Bajar a 78 kg y aumentar fuerza.',            'c1000000-0000-4000-8000-000000000001', 'd1000000-0000-4000-8000-000000000001', 'VCF-CARLOS-7K2M9Q', current_date - 400),
  ('e1000000-0000-4000-8000-000000000002', (current_date - interval '28 years 2 months')::date, 'Female', 'Col. Centro, Irapuato',        'Rosa López',     '462 300 0002', 'Madre',   'A+',  165.0, 'Advanced',     'Clasificar a competencia regional.',          'c1000000-0000-4000-8000-000000000001', 'd1000000-0000-4000-8000-000000000001', 'VCF-MARIANA-3H8T1Z', current_date - 700),
  ('e1000000-0000-4000-8000-000000000003', (current_date - interval '41 years 7 months')::date, 'Male',   'Col. Las Plazas, Irapuato',    'Elena Hernández','462 300 0003', 'Esposa',  'B+',  172.0, 'Beginner',     'Mejorar salud cardiovascular y bajar de peso.', 'c1000000-0000-4000-8000-000000000002', 'd1000000-0000-4000-8000-000000000001', 'VCF-LUIS-9P4D2X',   current_date - 150),
  ('e1000000-0000-4000-8000-000000000004', (current_date - interval '31 years 1 month')::date,  'Female', 'Fracc. Villas, Irapuato',      'Pedro Martínez', '462 300 0004', 'Hermano', 'O-',  160.0, 'Intermediate', 'Recomposición corporal.',                     'c1000000-0000-4000-8000-000000000002', 'd1000000-0000-4000-8000-000000000001', 'VCF-SOFIA-5N7R3W',  current_date - 320),
  ('e1000000-0000-4000-8000-000000000005', (current_date - interval '25 years 9 months')::date, 'Male',   'Col. Jardines, Irapuato',      'Carmen Castillo','462 300 0005', 'Madre',   'A-',  181.0, 'Competitor',   'Snatch de 110 kg y muscle-ups en serie.',     'c1000000-0000-4000-8000-000000000001', NULL,                                   'VCF-DIEGO-2Q6V8L',  current_date - 900),
  ('e1000000-0000-4000-8000-000000000006', (current_date - interval '22 years 5 months')::date, 'Female', 'Col. Bernardo Cobos, Irapuato', 'Mario Núñez',   '462 300 0006', 'Padre',   'AB+', 158.0, 'Beginner',     'Aprender técnica y ganar condición.',         'c1000000-0000-4000-8000-000000000002', 'd1000000-0000-4000-8000-000000000001', 'VCF-VALERIA-8M1K5J', current_date - 12),
  ('e1000000-0000-4000-8000-000000000007', (current_date - interval '37 years 3 months')::date, 'Male',   'Col. Del Bosque, Irapuato',    'Ana Medina',     '462 300 0007', 'Esposa',  'O+',  175.0, 'Intermediate', 'Mantener constancia.',                        'c1000000-0000-4000-8000-000000000001', NULL,                                   'VCF-JORGE-4T9B6C',  current_date - 260),
  ('e1000000-0000-4000-8000-000000000008', (current_date - interval '33 years 6 months')::date, 'Female', 'Fracc. Los Fresnos, Irapuato', 'Raúl Rivas',     '462 300 0008', 'Esposo',  'B-',  168.0, 'Advanced',     'Primer muscle-up en anillas.',                'c1000000-0000-4000-8000-000000000001', NULL,                                   'VCF-PAOLA-6W2F8N',  current_date - 540);

INSERT INTO athlete_medical_info (athlete_id, injuries, physical_restrictions, allergies, medications, observations, updated_by) VALUES
  ('e1000000-0000-4000-8000-000000000001', 'Esguince de tobillo derecho (2023), recuperado.', 'Ninguna.', 'Ninguna conocida.', 'Ninguno.', 'Buena movilidad general; reforzar core.', 'c1000000-0000-4000-8000-000000000001'),
  ('e1000000-0000-4000-8000-000000000002', 'Tendinitis de hombro izquierdo (controlada).', 'Evitar kipping de alto volumen.', 'Ninguna.', 'Ninguno.', NULL, 'c1000000-0000-4000-8000-000000000001'),
  ('e1000000-0000-4000-8000-000000000003', 'Lumbalgia ocasional.', 'Limitar peso muerto pesado; priorizar técnica.', 'Penicilina.', 'Losartán 50 mg (hipertensión).', 'Monitorear presión arterial antes de entrenar.', 'c1000000-0000-4000-8000-000000000002'),
  ('e1000000-0000-4000-8000-000000000004', NULL, NULL, 'Mariscos.', NULL, NULL, 'c1000000-0000-4000-8000-000000000002'),
  ('e1000000-0000-4000-8000-000000000005', 'Desgarre leve de isquiotibial (2024).', NULL, NULL, NULL, 'Atleta de competencia.', 'c1000000-0000-4000-8000-000000000001'),
  ('e1000000-0000-4000-8000-000000000006', NULL, 'Ninguna.', NULL, NULL, 'Atleta nueva: periodo de adaptación.', 'c1000000-0000-4000-8000-000000000002'),
  ('e1000000-0000-4000-8000-000000000007', 'Condromalacia rotuliana.', 'Box jumps → step ups.', NULL, NULL, NULL, 'c1000000-0000-4000-8000-000000000001'),
  ('e1000000-0000-4000-8000-000000000008', NULL, NULL, 'Lactosa.', NULL, NULL, 'c1000000-0000-4000-8000-000000000001');

-- ---------------------------------------------------------------------
-- Planes de membresía (beneficios del flyer; precios de ejemplo editables)
-- ---------------------------------------------------------------------
INSERT INTO membership_plans (id, name, period, duration_months, price, includes_nutrition, description, benefits, sort_order) VALUES
  ('f1000000-0000-4000-8000-000000000001', 'Plan Mensual CrossFit', 'Monthly', 1, 900.00, false,
   'Entrenamiento de lunes a viernes en clases grupales.',
   ARRAY['Entrenamiento de lunes a viernes','Clases grupales','Acceso a todas las instalaciones','Asesoría técnica en movimientos',
         'Inclusión en dinámicas internas','Charla mensual de nutrición','Área de espera y/o descanso'], 1),
  ('f1000000-0000-4000-8000-000000000002', 'Plan Mensual CrossFit + Nutrición', 'Monthly', 1, 1400.00, true,
   'Todo el plan CrossFit más seguimiento nutricional completo.',
   ARRAY['Entrenamiento de lunes a viernes','Clases grupales','Acceso a todas las instalaciones','Asesoría técnica en movimientos',
         'Inclusión en dinámicas internas','Charla mensual de nutrición','Área de espera y/o descanso','Consulta nutricional mensual',
         'Acceso a playlist para añadir música','Medición antropométrica','Medición somatocarta','Software Nutrimind'], 2),
  ('f1000000-0000-4000-8000-000000000003', 'Plan Trimestral CrossFit', 'Quarterly', 3, 2500.00, false,
   'Tres meses de entrenamiento con precio preferente.',
   ARRAY['Entrenamiento de lunes a viernes','Clases grupales','Acceso a todas las instalaciones','Asesoría técnica en movimientos'], 3),
  ('f1000000-0000-4000-8000-000000000004', 'Plan Anual CrossFit', 'Annual', 12, 9000.00, false,
   'Un año completo: el mejor precio por mes.',
   ARRAY['Entrenamiento de lunes a viernes','Clases grupales','Acceso a todas las instalaciones','Asesoría técnica en movimientos','Inclusión en dinámicas internas'], 4);

-- ---------------------------------------------------------------------
-- Membresías y pagos
--   Historial mensual (6 periodos de 30 días) para atletas al corriente.
-- ---------------------------------------------------------------------
INSERT INTO memberships (athlete_id, plan_id, start_date, end_date, status, price, created_by, created_at)
SELECT a.athlete_id, a.plan_id,
       current_date - (m * 30) - a.offset_days,
       current_date - (m * 30) - a.offset_days + 29,
       CASE WHEN current_date - (m * 30) - a.offset_days + 29 >= current_date THEN 'Active' ELSE 'Expired' END,
       a.price, 'a1000000-0000-4000-8000-000000000001',
       (current_date - (m * 30) - a.offset_days)::timestamp AT TIME ZONE 'UTC'
FROM (VALUES
        ('e1000000-0000-4000-8000-000000000001'::uuid, 'f1000000-0000-4000-8000-000000000002'::uuid, 1400.00, 10),
        ('e1000000-0000-4000-8000-000000000002'::uuid, 'f1000000-0000-4000-8000-000000000002'::uuid, 1400.00,  4),
        ('e1000000-0000-4000-8000-000000000004'::uuid, 'f1000000-0000-4000-8000-000000000002'::uuid, 1400.00, 15),
        ('e1000000-0000-4000-8000-000000000005'::uuid, 'f1000000-0000-4000-8000-000000000001'::uuid,  900.00,  7),
        ('e1000000-0000-4000-8000-000000000008'::uuid, 'f1000000-0000-4000-8000-000000000001'::uuid,  900.00, 26)
     ) AS a(athlete_id, plan_id, price, offset_days)
CROSS JOIN generate_series(0, 5) AS m;

-- Luis: plan trimestral vigente
INSERT INTO memberships (athlete_id, plan_id, start_date, end_date, status, price, created_by) VALUES
  ('e1000000-0000-4000-8000-000000000003', 'f1000000-0000-4000-8000-000000000003', current_date - 70, (current_date - 70 + interval '3 months')::date - 1, 'Active', 2500.00, 'a1000000-0000-4000-8000-000000000001');

-- Jorge: membresía anterior vencida y renovación sin pagar (pago vencido)
INSERT INTO memberships (athlete_id, plan_id, start_date, end_date, status, price, created_by) VALUES
  ('e1000000-0000-4000-8000-000000000007', 'f1000000-0000-4000-8000-000000000001', current_date - 40, current_date - 11, 'Expired',        900.00, 'a1000000-0000-4000-8000-000000000001'),
  ('e1000000-0000-4000-8000-000000000007', 'f1000000-0000-4000-8000-000000000001', current_date - 10, current_date + 19, 'PendingPayment', 900.00, 'a1000000-0000-4000-8000-000000000001');

-- Valeria: atleta nueva con pago pendiente
INSERT INTO memberships (athlete_id, plan_id, start_date, end_date, status, price, created_by) VALUES
  ('e1000000-0000-4000-8000-000000000006', 'f1000000-0000-4000-8000-000000000002', current_date - 2, current_date + 27, 'PendingPayment', 1400.00, 'a1000000-0000-4000-8000-000000000001');

-- Pagos de todas las membresías pagadas (Active / Expired)
INSERT INTO payments (athlete_id, membership_id, amount, method, status, concept, due_date, paid_at, reference, registered_by, created_at)
SELECT ms.athlete_id, ms.id, ms.price,
       (ARRAY['Cash','Transfer','Card'])[1 + abs(hashtext(ms.id::text)) % 3],
       'Paid', 'Membresía ' || p.name, ms.start_date,
       (ms.start_date::timestamp + interval '18 hours') AT TIME ZONE 'UTC',
       NULL, 'a1000000-0000-4000-8000-000000000001',
       (ms.start_date::timestamp + interval '18 hours') AT TIME ZONE 'UTC'
FROM memberships ms
JOIN membership_plans p ON p.id = ms.plan_id
WHERE ms.status IN ('Active','Expired');

-- Pagos pendientes / vencidos
INSERT INTO payments (athlete_id, membership_id, amount, method, status, concept, due_date, registered_by)
SELECT ms.athlete_id, ms.id, ms.price, 'Cash',
       CASE WHEN ms.start_date + 3 < current_date THEN 'Overdue' ELSE 'Pending' END,
       'Membresía ' || p.name, ms.start_date + 3, 'a1000000-0000-4000-8000-000000000001'
FROM memberships ms
JOIN membership_plans p ON p.id = ms.plan_id
WHERE ms.status = 'PendingPayment';

-- ---------------------------------------------------------------------
-- Horarios (flyer): lunes a viernes 7-8, 8-9, 9-10 am y 6-7, 7-8, 8-9 pm
-- ---------------------------------------------------------------------
INSERT INTO class_schedules (branch_id, name, day_of_week, start_time, end_time, capacity, coach_id)
SELECT 'b1000000-0000-4000-8000-000000000001', 'CrossFit', d, h.start_time, h.end_time, h.capacity, h.coach_id
FROM generate_series(1, 5) AS d
CROSS JOIN (VALUES
   (time '07:00', time '08:00', 15, 'c1000000-0000-4000-8000-000000000001'::uuid),
   (time '08:00', time '09:00', 15, 'c1000000-0000-4000-8000-000000000001'::uuid),
   (time '09:00', time '10:00', 12, 'c1000000-0000-4000-8000-000000000001'::uuid),
   (time '18:00', time '19:00', 15, 'c1000000-0000-4000-8000-000000000002'::uuid),
   (time '19:00', time '20:00', 15, 'c1000000-0000-4000-8000-000000000002'::uuid),
   (time '20:00', time '21:00', 10, 'c1000000-0000-4000-8000-000000000002'::uuid)
) AS h(start_time, end_time, capacity, coach_id);

-- Clases concretas de las últimas 2 semanas y las próximas 2 (la API genera el resto bajo demanda)
INSERT INTO class_sessions (schedule_id, branch_id, name, date, start_time, end_time, capacity, coach_id, status)
SELECT s.id, s.branch_id, s.name, d::date, s.start_time, s.end_time, s.capacity, s.coach_id, 'Scheduled'
FROM class_schedules s
CROSS JOIN generate_series((current_date - 14)::timestamp, (current_date + 14)::timestamp, interval '1 day') AS d
WHERE s.is_active AND EXTRACT(DOW FROM d)::int = s.day_of_week
ON CONFLICT (schedule_id, date) DO NOTHING;

-- Reservaciones próximas
INSERT INTO reservations (session_id, athlete_id, status)
SELECT (SELECT id FROM class_sessions WHERE date > current_date AND start_time = r.start_time ORDER BY date LIMIT 1), r.athlete_id, 'Confirmed'
FROM (VALUES
  ('e1000000-0000-4000-8000-000000000001'::uuid, time '19:00'),
  ('e1000000-0000-4000-8000-000000000004'::uuid, time '19:00'),
  ('e1000000-0000-4000-8000-000000000002'::uuid, time '07:00'),
  ('e1000000-0000-4000-8000-000000000005'::uuid, time '07:00'),
  ('e1000000-0000-4000-8000-000000000008'::uuid, time '08:00'),
  ('e1000000-0000-4000-8000-000000000006'::uuid, time '18:00')
) AS r(athlete_id, start_time);

-- ---------------------------------------------------------------------
-- Asistencias (últimos 6 meses, patrones distintos por atleta)
-- ---------------------------------------------------------------------
-- Carlos: ~18 días al mes, clase de 7 pm
INSERT INTO attendances (athlete_id, branch_id, check_in_date, check_in_time, method)
SELECT 'e1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000001', d::date,
       time '18:50' + (EXTRACT(DAY FROM d)::int % 8) * interval '1 minute',
       CASE WHEN EXTRACT(DAY FROM d)::int % 4 = 0 THEN 'Manual' ELSE 'QR' END
FROM generate_series((current_date - 180)::timestamp, (current_date - 1)::timestamp, interval '1 day') AS d
WHERE EXTRACT(ISODOW FROM d) BETWEEN 1 AND 5 AND EXTRACT(DAY FROM d)::int % 6 <> 0;

-- Mariana: casi todos los días hábiles, 7 am (incluye hoy)
INSERT INTO attendances (athlete_id, branch_id, check_in_date, check_in_time, method)
SELECT 'e1000000-0000-4000-8000-000000000002', 'b1000000-0000-4000-8000-000000000001', d::date, time '06:55', 'QR'
FROM generate_series((current_date - 180)::timestamp, current_date::timestamp, interval '1 day') AS d
WHERE EXTRACT(ISODOW FROM d) BETWEEN 1 AND 5 AND EXTRACT(DAY FROM d)::int % 11 <> 0;

-- Luis: dejó de venir hace 20 días (dispara alerta de inasistencia)
INSERT INTO attendances (athlete_id, branch_id, check_in_date, check_in_time, method)
SELECT 'e1000000-0000-4000-8000-000000000003', 'b1000000-0000-4000-8000-000000000001', d::date, time '18:05', 'Manual'
FROM generate_series((current_date - 150)::timestamp, (current_date - 20)::timestamp, interval '1 day') AS d
WHERE EXTRACT(ISODOW FROM d) IN (1, 3, 5);

-- Sofía: lunes, miércoles y viernes, 7 pm
INSERT INTO attendances (athlete_id, branch_id, check_in_date, check_in_time, method)
SELECT 'e1000000-0000-4000-8000-000000000004', 'b1000000-0000-4000-8000-000000000001', d::date, time '18:57', 'QR'
FROM generate_series((current_date - 180)::timestamp, (current_date - 1)::timestamp, interval '1 day') AS d
WHERE EXTRACT(ISODOW FROM d) IN (1, 3, 5);

-- Diego: todos los días hábiles, 7 am (incluye hoy)
INSERT INTO attendances (athlete_id, branch_id, check_in_date, check_in_time, method)
SELECT 'e1000000-0000-4000-8000-000000000005', 'b1000000-0000-4000-8000-000000000001', d::date, time '06:48', 'QR'
FROM generate_series((current_date - 180)::timestamp, current_date::timestamp, interval '1 day') AS d
WHERE EXTRACT(ISODOW FROM d) BETWEEN 1 AND 5;

-- Valeria: nueva, pocos días
INSERT INTO attendances (athlete_id, branch_id, check_in_date, check_in_time, method)
SELECT 'e1000000-0000-4000-8000-000000000006', 'b1000000-0000-4000-8000-000000000001', d::date, time '17:58', 'Manual'
FROM generate_series((current_date - 10)::timestamp, (current_date - 1)::timestamp, interval '1 day') AS d
WHERE EXTRACT(ISODOW FROM d) IN (2, 4);

-- Jorge: martes y jueves hasta hace 10 días
INSERT INTO attendances (athlete_id, branch_id, check_in_date, check_in_time, method)
SELECT 'e1000000-0000-4000-8000-000000000007', 'b1000000-0000-4000-8000-000000000001', d::date, time '19:58', 'QR'
FROM generate_series((current_date - 180)::timestamp, (current_date - 10)::timestamp, interval '1 day') AS d
WHERE EXTRACT(ISODOW FROM d) IN (2, 4);

-- Paola: lunes a jueves, 8 am (incluye hoy si aplica)
INSERT INTO attendances (athlete_id, branch_id, check_in_date, check_in_time, method)
SELECT 'e1000000-0000-4000-8000-000000000008', 'b1000000-0000-4000-8000-000000000001', d::date, time '07:56', 'QR'
FROM generate_series((current_date - 180)::timestamp, current_date::timestamp, interval '1 day') AS d
WHERE EXTRACT(ISODOW FROM d) BETWEEN 1 AND 4;

-- ---------------------------------------------------------------------
-- WODs: 3 semanas atrás + 1 semana adelante. Bloque de fuerza + Metcon diario.
-- ---------------------------------------------------------------------
INSERT INTO wods (date, name, type, description, time_cap_minutes, level, score_type, exercise_id, rep_scheme, branch_id, sort_order, created_by)
SELECT current_date + g, s.name, s.type, s.description, s.cap, 'All', s.score_type,
       (SELECT id FROM exercises WHERE name = s.exercise), s.rep_scheme,
       'b1000000-0000-4000-8000-000000000001', 0, 'c1000000-0000-4000-8000-000000000001'
FROM generate_series(-20, 6) AS g
JOIN (VALUES
  (0, 'Deadlift 5x3',                'Strength',      E'Deadlift 5 series x 3 repeticiones @ 80-85%.\nDescanso 2:00 entre series.\nRegistra tu mejor serie de 3.', 25, 'Load', 'Deadlift', 3),
  (1, 'Snatch Complex',              'Weightlifting', E'EMOM 12:\n1 Snatch + 1 Overhead Squat.\nSube carga cada 3 minutos. Registra el mejor Snatch.', 12, 'Load', 'Snatch', 1),
  (2, 'Strict Press 5RM',            'Strength',      E'Construye hasta un 5RM de Strict Press en 15 minutos.', 15, 'Load', 'Strict Press', 5),
  (3, 'Front Squat 3RM',             'Strength',      E'Construye hasta un 3RM de Front Squat.\nEstricto: codos arriba, sin rebote excesivo.', 18, 'Load', 'Front Squat', 3),
  (4, 'Back Squat 1RM',              'Strength',      E'Encuentra tu 1RM de Back Squat.\nCalentamiento: 5@50%, 3@70%, 2@80%, 1@90% y luego intentos.', 20, 'Load', 'Back Squat', 1),
  (5, 'Clean & Jerk 1RM',            'Weightlifting', E'En 20 minutos establece un 1RM de Clean & Jerk.', 20, 'Load', 'Clean & Jerk', 1),
  (6, 'Mobility Flow',               'Mobility',      E'20 minutos de movilidad guiada:\n- Cadera (90/90, couch stretch)\n- Tobillo (knee to wall)\n- Hombro (PVC pass through)', 20, 'None', NULL, NULL),
  (7, 'Skill: Toes to Bar',          'Gymnastics',    E'EMOM 10: máximo de Toes to Bar sin soltar la barra.\nRegistra tu serie más larga.', 10, 'Reps', 'Toes to Bar', NULL)
) AS s(idx, name, type, description, cap, score_type, exercise, rep_scheme) ON s.idx = (g + 20) % 8;

INSERT INTO wods (date, name, type, description, time_cap_minutes, level, score_type, branch_id, sort_order, created_by)
SELECT current_date + g, m.name, m.type, m.description, m.cap, 'All', m.score_type,
       'b1000000-0000-4000-8000-000000000001', 1, 'c1000000-0000-4000-8000-000000000001'
FROM generate_series(-20, 6) AS g
JOIN (VALUES
  (0, 'Cindy',   'Metcon',    E'AMRAP 20 minutos:\n5 Pull-ups\n10 Push-ups\n15 Air Squats', 20, 'Amrap'),
  (1, 'Helen',   'Metcon',    E'3 rondas por tiempo:\n400 m Run\n21 Kettlebell Swings (24/16 kg)\n12 Pull-ups', 15, 'ForTime'),
  (2, 'Diane',   'Metcon',    E'21-15-9 por tiempo:\nDeadlift (102/70 kg)\nHandstand Push-ups', 10, 'ForTime'),
  (3, 'Remo 5K', 'Endurance', E'5,000 m de remo por tiempo.\nRitmo constante: busca splits parejos.', 30, 'ForTime'),
  (4, 'Grace',   'Metcon',    E'30 Clean & Jerks por tiempo (61/43 kg).', 8, 'ForTime'),
  (5, 'Karen',   'Metcon',    E'150 Wall Balls por tiempo (9/6 kg).', 12, 'ForTime'),
  (6, 'Jackie',  'Metcon',    E'Por tiempo:\n1,000 m Row\n50 Thrusters (20/15 kg)\n30 Pull-ups', 15, 'ForTime'),
  (7, 'Nancy',   'Metcon',    E'5 rondas por tiempo:\n400 m Run\n15 Overhead Squats (43/30 kg)', 20, 'ForTime'),
  (8, 'Isabel',  'Metcon',    E'30 Snatches por tiempo (61/43 kg).', 8, 'ForTime'),
  (9, 'Fran',    'Metcon',    E'21-15-9 por tiempo:\nThrusters (43/30 kg)\nPull-ups', 10, 'ForTime')
) AS m(idx, name, type, description, cap, score_type) ON m.idx = (g + 20) % 10;

-- Resultados de Metcons pasados (factor <1 = más rápido / más rondas)
INSERT INTO wod_results (wod_id, athlete_id, time_seconds, rounds, reps, division, performed_on, registered_by)
SELECT w.id, a.athlete_id,
       CASE WHEN w.score_type = 'ForTime' THEN round(b.base_time * a.factor)::int END,
       CASE WHEN w.score_type = 'Amrap'   THEN greatest(1, round(b.base_rounds / a.factor))::int END,
       CASE WHEN w.score_type = 'Amrap'   THEN abs(hashtext(a.athlete_id::text || w.id::text)) % 15 END,
       CASE WHEN a.factor <= 1.1 THEN 'RX' ELSE 'Scaled' END,
       w.date, a.athlete_id
FROM wods w
JOIN (VALUES ('Cindy', 0, 18), ('Helen', 690, 0), ('Diane', 430, 0), ('Remo 5K', 1260, 0), ('Grace', 250, 0),
             ('Karen', 560, 0), ('Jackie', 620, 0), ('Nancy', 960, 0), ('Isabel', 280, 0), ('Fran', 330, 0)
     ) AS b(name, base_time, base_rounds) ON b.name = w.name
CROSS JOIN (VALUES ('e1000000-0000-4000-8000-000000000001'::uuid, 1.05),
                   ('e1000000-0000-4000-8000-000000000002'::uuid, 0.90),
                   ('e1000000-0000-4000-8000-000000000004'::uuid, 1.25),
                   ('e1000000-0000-4000-8000-000000000005'::uuid, 0.82),
                   ('e1000000-0000-4000-8000-000000000008'::uuid, 0.97)) AS a(athlete_id, factor)
WHERE w.date < current_date AND w.score_type IN ('ForTime','Amrap');

-- Fran de ayer para Carlos: 5:32 (como en la app de referencia)
UPDATE wod_results SET time_seconds = 332, division = 'RX', notes = 'Unbroken los thrusters de 9.'
WHERE athlete_id = 'e1000000-0000-4000-8000-000000000001'
  AND wod_id = (SELECT id FROM wods WHERE name = 'Fran' AND date = current_date - 1);

-- ---------------------------------------------------------------------
-- PRs (historial). Carlos: Deadlift 170, Back Squat 120, Snatch 75 (como la referencia)
-- ---------------------------------------------------------------------
INSERT INTO personal_records (athlete_id, exercise_id, reps, value, previous_value, achieved_on, source)
SELECT p.athlete_id, e.id, p.reps, p.value, p.previous_value, current_date - p.days_ago, p.source
FROM (VALUES
  -- Carlos
  ('e1000000-0000-4000-8000-000000000001'::uuid, 'Deadlift',     1, 150.0, NULL::numeric, 160, 'Log'),
  ('e1000000-0000-4000-8000-000000000001'::uuid, 'Deadlift',     1, 160.0, 150.0,          95, 'Log'),
  ('e1000000-0000-4000-8000-000000000001'::uuid, 'Deadlift',     1, 170.0, 160.0,          22, 'Log'),
  ('e1000000-0000-4000-8000-000000000001'::uuid, 'Back Squat',   1, 110.0, NULL,          150, 'Log'),
  ('e1000000-0000-4000-8000-000000000001'::uuid, 'Back Squat',   1, 115.0, 110.0,          70, 'Log'),
  ('e1000000-0000-4000-8000-000000000001'::uuid, 'Back Squat',   1, 120.0, 115.0,           6, 'WodResult'),
  ('e1000000-0000-4000-8000-000000000001'::uuid, 'Back Squat',   3, 110.0, NULL,           40, 'Log'),
  ('e1000000-0000-4000-8000-000000000001'::uuid, 'Back Squat',   5, 102.5, NULL,           55, 'Log'),
  ('e1000000-0000-4000-8000-000000000001'::uuid, 'Snatch',       1,  65.0, NULL,          130, 'Log'),
  ('e1000000-0000-4000-8000-000000000001'::uuid, 'Snatch',       1,  70.0, 65.0,           60, 'Log'),
  ('e1000000-0000-4000-8000-000000000001'::uuid, 'Snatch',       1,  75.0, 70.0,           10, 'WodResult'),
  ('e1000000-0000-4000-8000-000000000001'::uuid, 'Clean & Jerk', 1,  95.0, NULL,           45, 'Log'),
  ('e1000000-0000-4000-8000-000000000001'::uuid, 'Front Squat',  3,  95.0, NULL,           30, 'Log'),
  ('e1000000-0000-4000-8000-000000000001'::uuid, 'Strict Press', 5,  55.0, NULL,           35, 'Log'),
  ('e1000000-0000-4000-8000-000000000001'::uuid, 'Pull-Ups',  NULL,  15.0, NULL,          120, 'MaxRepTest'),
  ('e1000000-0000-4000-8000-000000000001'::uuid, 'Pull-Ups',  NULL,  18.0, 15.0,           20, 'MaxRepTest'),
  ('e1000000-0000-4000-8000-000000000001'::uuid, 'Push-Ups',  NULL,  42.0, NULL,           20, 'MaxRepTest'),
  -- Mariana
  ('e1000000-0000-4000-8000-000000000002'::uuid, 'Back Squat',   1,  95.0, 90.0,            9, 'WodResult'),
  ('e1000000-0000-4000-8000-000000000002'::uuid, 'Snatch',       1,  62.0, 60.0,            3, 'Log'),
  ('e1000000-0000-4000-8000-000000000002'::uuid, 'Clean & Jerk', 1,  80.0, NULL,           50, 'Log'),
  ('e1000000-0000-4000-8000-000000000002'::uuid, 'Toes to Bar',NULL, 25.0, 20.0,            4, 'WodResult'),
  -- Diego (mejora constante de fuerza)
  ('e1000000-0000-4000-8000-000000000005'::uuid, 'Snatch',       1,  95.0, NULL,           80, 'Log'),
  ('e1000000-0000-4000-8000-000000000005'::uuid, 'Snatch',       1,  98.0, 95.0,           45, 'Log'),
  ('e1000000-0000-4000-8000-000000000005'::uuid, 'Snatch',       1, 101.0, 98.0,           12, 'WodResult'),
  ('e1000000-0000-4000-8000-000000000005'::uuid, 'Clean & Jerk', 1, 125.0, 120.0,          25, 'Log'),
  ('e1000000-0000-4000-8000-000000000005'::uuid, 'Back Squat',   1, 175.0, 170.0,           5, 'WodResult'),
  ('e1000000-0000-4000-8000-000000000005'::uuid, 'Deadlift',     1, 215.0, 210.0,           2, 'Log'),
  ('e1000000-0000-4000-8000-000000000005'::uuid, 'Muscle Ups', NULL, 12.0, 10.0,           15, 'Log'),
  -- Paola, Sofía, Jorge, Luis
  ('e1000000-0000-4000-8000-000000000008'::uuid, 'Deadlift',     1, 125.0, 120.0,           7, 'Log'),
  ('e1000000-0000-4000-8000-000000000008'::uuid, 'Thruster',     1,  60.0, NULL,           33, 'Log'),
  ('e1000000-0000-4000-8000-000000000004'::uuid, 'Back Squat',   1,  70.0, NULL,           64, 'Log'),
  ('e1000000-0000-4000-8000-000000000007'::uuid, 'Bench Press',  1,  95.0, NULL,           90, 'Log'),
  ('e1000000-0000-4000-8000-000000000003'::uuid, 'Deadlift',     5,  80.0, NULL,           60, 'Log')
) AS p(athlete_id, exercise, reps, value, previous_value, days_ago, source)
JOIN exercises e ON e.name = p.exercise;

-- Bitácora de levantamientos coherente con los PRs
INSERT INTO exercise_logs (athlete_id, exercise_id, reps, weight_kg, performed_on, notes, created_by)
SELECT pr.athlete_id, pr.exercise_id,
       CASE WHEN e.unit = 'Kg' THEN pr.reps ELSE pr.value::int END,
       CASE WHEN e.unit = 'Kg' THEN pr.value END,
       pr.achieved_on, '¡Nuevo PR!', pr.athlete_id
FROM personal_records pr JOIN exercises e ON e.id = pr.exercise_id;

-- ---------------------------------------------------------------------
-- Evaluaciones físicas
-- ---------------------------------------------------------------------
-- Harvard: índice = (segundos x 100) / (2 x suma de 3 conteos de pulso)
INSERT INTO harvard_tests (athlete_id, test_date, duration_seconds, heart_rate, heart_rate_second, heart_rate_third, result, classification, registered_by)
SELECT t.athlete_id, current_date - t.days_ago, 300, t.h1, t.h2, t.h3,
       round(30000.0 / (2 * (t.h1 + t.h2 + t.h3)), 1),
       CASE WHEN 30000.0 / (2 * (t.h1 + t.h2 + t.h3)) >= 90 THEN 'Excellent'
            WHEN 30000.0 / (2 * (t.h1 + t.h2 + t.h3)) >= 80 THEN 'Good'
            WHEN 30000.0 / (2 * (t.h1 + t.h2 + t.h3)) >= 65 THEN 'Average'
            WHEN 30000.0 / (2 * (t.h1 + t.h2 + t.h3)) >= 55 THEN 'LowAverage'
            ELSE 'Poor' END,
       'c1000000-0000-4000-8000-000000000001'
FROM (VALUES
  ('e1000000-0000-4000-8000-000000000001'::uuid, 125, 74, 67, 62),
  ('e1000000-0000-4000-8000-000000000001'::uuid,  65, 71, 63, 58),
  ('e1000000-0000-4000-8000-000000000001'::uuid,  20, 68, 60, 55),
  ('e1000000-0000-4000-8000-000000000002'::uuid,  30, 60, 52, 46),
  ('e1000000-0000-4000-8000-000000000005'::uuid,  15, 57, 49, 44),
  ('e1000000-0000-4000-8000-000000000004'::uuid, 100, 78, 70, 66),
  ('e1000000-0000-4000-8000-000000000003'::uuid, 140, 90, 84, 80),
  ('e1000000-0000-4000-8000-000000000008'::uuid,  45, 64, 57, 51)
) AS t(athlete_id, days_ago, h1, h2, h3);

INSERT INTO max_rep_tests (athlete_id, test_date, exercise, reps, duration_seconds, registered_by)
SELECT t.athlete_id, current_date - t.days_ago, t.exercise, t.reps, t.duration, 'c1000000-0000-4000-8000-000000000001'
FROM (VALUES
  ('e1000000-0000-4000-8000-000000000001'::uuid, 120, 'PullUps',  15, NULL::int),
  ('e1000000-0000-4000-8000-000000000001'::uuid,  20, 'PullUps',  18, NULL),
  ('e1000000-0000-4000-8000-000000000001'::uuid,  20, 'PushUps',  42, NULL),
  ('e1000000-0000-4000-8000-000000000001'::uuid,  20, 'SitUps',   48, 120),
  ('e1000000-0000-4000-8000-000000000001'::uuid,  20, 'Burpees',  62, 300),
  ('e1000000-0000-4000-8000-000000000001'::uuid,  20, 'AirSquats',75, 120),
  ('e1000000-0000-4000-8000-000000000001'::uuid,  20, 'Dips',     21, NULL),
  ('e1000000-0000-4000-8000-000000000002'::uuid,  30, 'PullUps',  22, NULL),
  ('e1000000-0000-4000-8000-000000000002'::uuid,  30, 'PushUps',  38, NULL),
  ('e1000000-0000-4000-8000-000000000005'::uuid,  15, 'PullUps',  35, NULL),
  ('e1000000-0000-4000-8000-000000000005'::uuid,  15, 'Burpees',  85, 300),
  ('e1000000-0000-4000-8000-000000000004'::uuid, 100, 'PushUps',  20, NULL),
  ('e1000000-0000-4000-8000-000000000008'::uuid,  45, 'Dips',     18, NULL)
) AS t(athlete_id, days_ago, exercise, reps, duration);

-- ---------------------------------------------------------------------
-- Nutrición: evaluaciones corporales
-- ---------------------------------------------------------------------
-- Carlos: 6 evaluaciones mensuales (86.5 kg -> 82.3 kg, 19.5% -> 16% grasa)
INSERT INTO body_evaluations (athlete_id, evaluation_date, weight_kg, height_cm, bmi, body_fat_pct, muscle_mass_kg, visceral_fat,
                              body_water_pct, bone_mass_kg, basal_metabolism_kcal, neck_cm, chest_cm, waist_cm, abdomen_cm, hip_cm,
                              arm_cm, thigh_cm, calf_cm, observations, nutritionist_id)
SELECT 'e1000000-0000-4000-8000-000000000001', current_date - (5 - v.i) * 30 - 3, v.w, 178.0, round(v.w / (1.78 * 1.78), 2),
       v.f, v.m, v.visc, v.water, 3.4, v.bmr, 39.5, v.chest, v.waist, v.abd, v.hip, v.arm, v.thigh, 38.5, v.obs,
       'd1000000-0000-4000-8000-000000000001'
FROM (VALUES
  (0, 86.5, 19.5, 37.2, 9.0, 55.1, 1865, 104.0, 92.0, 95.0, 101.0, 36.0, 59.0, 'Inicio de plan de déficit moderado.'),
  (1, 85.4, 18.8, 37.4, 8.5, 55.6, 1860, 103.5, 90.5, 93.5, 100.5, 36.2, 58.8, NULL),
  (2, 84.6, 18.0, 37.7, 8.0, 56.0, 1858, 103.0, 89.0, 92.0, 100.0, 36.5, 58.5, 'Buena adherencia.'),
  (3, 83.8, 17.2, 38.0, 8.0, 56.4, 1855, 103.0, 88.0, 90.5, 99.5, 36.8, 58.3, NULL),
  (4, 83.0, 16.6, 38.3, 7.5, 56.9, 1852, 102.5, 87.0, 89.0, 99.0, 37.0, 58.0, 'Aumentar proteína a 2 g/kg.'),
  (5, 82.3, 16.0, 38.6, 7.0, 57.3, 1850, 102.5, 86.0, 88.0, 98.5, 37.3, 57.8, 'Excelente progreso: -4.2 kg y +1.4 kg de músculo.')
) AS v(i, w, f, m, visc, water, bmr, chest, waist, abd, hip, arm, thigh, obs);

-- Resto de atletas
INSERT INTO body_evaluations (athlete_id, evaluation_date, weight_kg, height_cm, bmi, body_fat_pct, muscle_mass_kg, visceral_fat,
                              body_water_pct, bone_mass_kg, basal_metabolism_kcal, waist_cm, hip_cm, observations, nutritionist_id)
SELECT v.athlete_id, current_date - v.days_ago, v.w, v.h, round(v.w / ((v.h / 100) * (v.h / 100)), 2), v.f, v.m, v.visc,
       v.water, v.bone, v.bmr, v.waist, v.hip, v.obs, 'd1000000-0000-4000-8000-000000000001'
FROM (VALUES
  ('e1000000-0000-4000-8000-000000000002'::uuid, 65, 61.0, 165.0, 20.5, 27.1, 4.0, 56.0, 2.6, 1390, 68.0, 94.0, NULL),
  ('e1000000-0000-4000-8000-000000000002'::uuid,  5, 60.6, 165.0, 19.8, 27.5, 4.0, 56.5, 2.6, 1395, 67.0, 93.5, 'Mantener calorías en día de competencia.'),
  -- Sofía: la grasa sube 4 puntos (dispara alerta de IA)
  ('e1000000-0000-4000-8000-000000000004'::uuid, 70, 58.0, 160.0, 23.5, 23.0, 5.0, 52.0, 2.3, 1280, 72.0, 97.0, NULL),
  ('e1000000-0000-4000-8000-000000000004'::uuid,  8, 61.2, 160.0, 27.5, 22.4, 6.0, 49.5, 2.3, 1275, 76.5, 100.0, 'Reporta ansiedad y comidas fuera de plan.'),
  -- Luis: última evaluación hace más de 3 meses (pendiente)
  ('e1000000-0000-4000-8000-000000000003'::uuid, 140, 98.0, 172.0, 31.0, 30.5, 13.0, 48.0, 3.1, 1890, 108.0, 110.0, 'Iniciar plan hipocalórico.'),
  ('e1000000-0000-4000-8000-000000000003'::uuid, 100, 95.4, 172.0, 29.6, 30.9, 12.0, 49.0, 3.1, 1880, 105.0, 108.0, NULL),
  ('e1000000-0000-4000-8000-000000000005'::uuid, 30, 84.0, 181.0, 11.5, 42.5, 4.0, 60.0, 3.6, 2010, 80.0, 96.0, NULL),
  ('e1000000-0000-4000-8000-000000000008'::uuid, 40, 63.5, 168.0, 21.0, 27.8, 4.0, 55.0, 2.7, 1420, 70.0, 96.0, NULL)
) AS v(athlete_id, days_ago, w, h, f, m, visc, water, bone, bmr, waist, hip, obs);

INSERT INTO diet_plans (athlete_id, nutritionist_id, title, description, start_date, is_active) VALUES
  ('e1000000-0000-4000-8000-000000000001', 'd1000000-0000-4000-8000-000000000001', 'Déficit moderado — 2,200 kcal',
   E'Proteína: 2 g/kg (165 g)\nCarbohidratos: 230 g (concentrados pre y post entreno)\nGrasas: 70 g\n5 comidas al día, 3 L de agua.', current_date - 33, true),
  ('e1000000-0000-4000-8000-000000000004', 'd1000000-0000-4000-8000-000000000001', 'Recomposición — 1,750 kcal',
   E'Proteína: 1.8 g/kg\nEvitar mariscos (alergia).\nRegistro de hambre/saciedad diario.', current_date - 60, true),
  ('e1000000-0000-4000-8000-000000000002', 'd1000000-0000-4000-8000-000000000001', 'Rendimiento — 2,300 kcal',
   E'Periodización de carbohidratos según volumen de entrenamiento.', current_date - 65, true);

INSERT INTO nutrition_notes (athlete_id, author_id, note, note_date) VALUES
  ('e1000000-0000-4000-8000-000000000001', 'd1000000-0000-4000-8000-000000000001', 'Muy buena adherencia; se ajusta cena alta en proteína.', current_date - 3),
  ('e1000000-0000-4000-8000-000000000001', 'd1000000-0000-4000-8000-000000000001', 'Agregar creatina 5 g/día.', current_date - 63),
  ('e1000000-0000-4000-8000-000000000004', 'd1000000-0000-4000-8000-000000000001', 'Revisar hábitos de sueño; cita de seguimiento en 2 semanas.', current_date - 8);

-- ---------------------------------------------------------------------
-- Promoción: flyer oficial de Vittoria CrossFit
-- ---------------------------------------------------------------------
INSERT INTO promotions (title, description, image_url, link_url, audience, is_active, sort_order) VALUES
  ('Empieza a entrenar — Vittoria CrossFit',
   'Plan Mensual CrossFit y Plan CrossFit + Nutrición. Horarios matutinos 7-10 am y vespertinos 6-9 pm, de lunes a viernes. Tu mejor versión comienza aquí.',
   '/promos/vittoria-flyer.jpg', 'tel:4623466507', 'All', true, 1);

-- ---------------------------------------------------------------------
-- Notificaciones de bienvenida
-- ---------------------------------------------------------------------
INSERT INTO notifications (user_id, title, body, type, link) VALUES
  ('e1000000-0000-4000-8000-000000000001', '🏆 ¡Nuevo PR!', 'Back Squat 1RM: 120 kg. ¡Sigue así!', 'PR', '/prs'),
  ('e1000000-0000-4000-8000-000000000001', 'Clase confirmada', 'Tu lugar en la clase de 7:00 pm está confirmado.', 'Reservation', '/classes');

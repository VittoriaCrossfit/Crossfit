# Arquitectura

```
 ┌───────────────────────┐     ┌────────────────────────┐
 │ Panel web (Next.js)   │     │ App del atleta (Flutter)│
 │ Admin · Coach ·       │     │ Android / iOS           │
 │ Nutrióloga · Atleta   │     │                         │
 └──────────┬────────────┘     └────────────┬────────────┘
            │  HTTPS + JSON · JWT (Bearer)  │
            └──────────────┬────────────────┘
                           ▼
              ┌──────────────────────────┐        ┌──────────────────────┐
              │ API ASP.NET Core 9       │◄──────►│ PostgreSQL 17        │
              │ Controllers → Services   │        └──────────────────────┘
              │ EF Core · tareas c/6 h   │        ┌──────────────────────┐
              │                          │◄──────►│ Archivos: disco local│
              │                          │        │ o Azure Blob (SAS)   │
              └───┬──────────┬───────┬───┘        └──────────────────────┘
                  │          │       │
       Azure OpenAI   Stripe / Mercado Pago   Firebase Cloud Messaging · SMTP
        (opcional)     (checkout + webhooks)        (opcionales)
```

- **Una sola API** para la web y la app. Todo el acceso pasa por ella; la web y la app no guardan datos propios, salvo la sesión.
- **La base de datos se define en SQL** (`database/schema.sql`). EF Core solo mapea las tablas. Al arrancar sobre una base vacía, la API ejecuta el esquema (y la semilla demo si se pide), que van incrustados en el ensamblado.
- **Zona horaria del box**: `America/Mexico_City` (`App:TimeZone`). "Hoy", las rachas y los vencimientos se calculan con la fecha local del box, no con la UTC del servidor.

## Backend (`backend/src/Vittoria.Api`)

| Carpeta | Contenido |
|---|---|
| `Controllers/` | 21 controladores REST, 136 endpoints (ver [api.md](api.md)) |
| `Services/` | Lógica de negocio: membresías y pagos, clases y lista de espera, PRs y métricas del atleta, notificaciones, correo |
| `Services/Ai/` | `AiService` (análisis y generador de WODs) y `AlertEngine` (alertas inteligentes) |
| `Services/Payments/` | Stripe Checkout y Mercado Pago (REST, sin SDK) con verificación de firma de webhooks |
| `Services/Storage/` | `LocalFileStorage` (URL firmada con HMAC) y `AzureBlobFileStorage` (SAS de solo lectura) |
| `Jobs/DailyJobs.cs` | Cada 6 horas: marca pagos vencidos y membresías expiradas, genera las clases de los próximos 14 días y ejecuta el motor de alertas |
| `Data/` | `AppDbContext` y el arranque de la base (esquema, semilla, primer administrador) |
| `Auth/` | Hash de contraseñas, emisión y rotación de tokens |

### Seguridad

- **Contraseñas**: PBKDF2-SHA256 con 100,000 iteraciones y sal aleatoria. Política: mínimo 8 caracteres, con letras y números.
- **Sesión**: access token JWT de 60 min y refresh token de 14 días, **con rotación**: cada renovación invalida el anterior. Cambiar la contraseña cierra todas las demás sesiones. Si la renovación falla, la web y la app vuelven al login.
- **Recuperación de contraseña**: token de un solo uso con vencimiento, enviado por correo. Sin SMTP, el enlace queda en el log.
- **Límite de intentos**: 10 peticiones por minuto por IP en login, renovación de token y recuperación de contraseña. Al pasarse responde 429, y la web y la app muestran "Demasiados intentos…".
- **Autorización por rol** en cada endpoint. Además, un atleta solo puede leer o modificar sus propios datos: el `athleteId` de la petición se ignora o se valida (`ResolveAthleteId` / `EnsureAthleteAccess`).
- **Archivos privados**: avatares, fotos de progreso y planes de alimentación se sirven solo con URL firmada y temporal. Las imágenes se validan por tipo y tamaño (`Storage:MaxUploadMb`).
- **Auditoría**: las acciones administrativas (usuarios, roles, pagos, membresías, atletas, sucursales…) quedan en `audit_logs`.
- **Webhooks de pago**: Stripe se valida con la firma `Stripe-Signature` y solo se aceptan sesiones con `payment_status = paid`. En Mercado Pago se valida `x-signature` y se consulta el pago en su API antes de marcarlo como pagado.

## Módulos y reglas de negocio

### Atletas
Datos personales, contacto de emergencia, tipo de sangre, estatura, nivel (Principiante, Intermedio, Avanzado, Competidor), objetivo, coach y nutrióloga asignados. La información médica (lesiones, restricciones, alergias, medicamentos, observaciones) va en una tabla aparte. Cada atleta tiene un **código QR personal** que se puede regenerar.

### WODs y resultados
- Tipos: Fuerza, Metcon, Gimnasia, Halterofilia, Resistencia y Movilidad. Puntaje: For Time, AMRAP, Repeticiones, Carga o Sin puntaje. Hay time cap, nivel y un ejercicio ligado opcional.
- Un resultado por atleta y WOD, en división **RX o Scaled**. El leaderboard ordena según el tipo de puntaje: en For Time, quien termina dentro del time cap queda arriba de quien no terminó.
- El atleta solo registra resultados de WODs publicados de hoy o de días anteriores.

### PRs (detección automática)
- Se evalúan al registrar un levantamiento, un resultado de WOD ligado a un ejercicio o una prueba de repeticiones máximas.
- **Fuerza** (kg): récord por número de repeticiones (1RM, 3RM, 5RM…). **Gimnasia** (reps): máximo de repeticiones.
- **1RM estimado** con la fórmula de Epley: `peso × (1 + reps / 30)`.
- Cada PR nuevo guarda el valor anterior y avisa al atleta con una notificación.

### Pruebas físicas
- **Harvard** (escalón de 5 min). Forma larga: `índice = segundos × 100 / (2 × (p1 + p2 + p3))`; forma corta: `segundos × 100 / (5.5 × p1)`. Clasificación: ≥ 90 Excelente · 80–89 Buena · 65–79 Promedio · 55–64 Bajo promedio · < 55 Mala.
- **Repeticiones máximas** (pull-ups, push-ups, sit-ups, burpees, air squats y dips) con historial y comparación con la prueba anterior.

### Nutrición
Evaluaciones con peso, IMC (calculado), % de grasa, masa muscular, grasa visceral, agua, masa ósea, metabolismo basal y medidas (cuello, pecho, cintura, abdomen, cadera, brazo, muslo, pantorrilla). Incluye comparativa entre dos evaluaciones, planes de alimentación (archivo PDF o imagen), observaciones y **fotos de progreso** por ángulo (frente, perfil izquierdo, perfil derecho, espalda).

### Asistencia
- **QR personal** del atleta: lo escanea recepción desde el kiosco web.
- **Auto check-in**: el atleta escanea con la app el **QR de la entrada** de la sucursal (`VCF-CHECKIN:{sucursal}:{secreto}`). El administrador puede rotar el secreto para invalidar los QR impresos.
- Check-in **manual** por el personal.
- Un segundo escaneo del mismo atleta en menos de 60 minutos no se cuenta dos veces; dos clases el mismo día sí se cuentan.
- La asistencia se liga a la clase en curso (desde 30 minutos antes del inicio), con preferencia por la que el atleta reservó.
- La respuesta indica si la membresía está vigente, para que recepción lo vea al momento.
- Indicadores: semana, mes, año, racha de semanas consecutivas, promedio semanal y serie de 12 semanas.

### Clases y reservas
- Los **horarios semanales** generan las clases de cada día. Cada clase tiene cupo, coach y sucursal.
- Si la clase está llena, la reserva entra a **lista de espera**. Cuando alguien cancela, el primero de la lista sube automáticamente y recibe una notificación. Si se cancela la clase, se avisa a todos los reservados.
- Con `App:RequireMembershipToBook = true`, solo reservan los atletas con membresía vigente.

### Membresías y pagos
- Planes mensual, trimestral y anual (precio, beneficios y si incluyen nutrición). Si se renueva mientras la membresía sigue vigente, el periodo nuevo empieza al día siguiente del vencimiento.
- Métodos: **Efectivo, Transferencia, Tarjeta** (registro manual), **Stripe** y **Mercado Pago** (en línea).
- Estados: **Pagado, Pendiente, Vencido, Cancelado**. La membresía queda "Pago pendiente" hasta que su pago se marca como pagado (manualmente o por webhook).
- Desde la web, el administrador puede generar un **enlace de pago** y compartirlo por WhatsApp.

### Dashboards
- **Administrador**: ingresos del mes, pendientes y vencidos, membresías activas o por vencer, asistencia, altas y alertas.
- **Coach**: WOD de hoy, clases y ocupación, asistencia, PRs recientes y atletas que requieren atención.
- **Nutrióloga**: evaluaciones pendientes (cada `App:BodyEvaluationEveryDays` días), cambios recientes y alertas de composición.
- **Atleta**: WOD del día, próxima clase, membresía, asistencia, composición, PRs, Harvard y logros.

### IA
- **Análisis** de rendimiento (PRs, asistencia, frecuencia) y de nutrición (peso, grasa, músculo), con resumen, hallazgos, recomendaciones y nivel de atención. Con Azure OpenAI configurado lo redacta el modelo a partir de las métricas del atleta. Sin él, lo genera un motor de reglas local. El resultado se guarda en `ai_insights` y se reutiliza hasta pedir "Actualizar".
- **Generador de WODs** para coaches: nivel, objetivo, duración y equipo disponible → WOD editable antes de publicarlo.
- **Alertas inteligentes** (cada 6 h o a petición, sin duplicados gracias a una llave única por evento). Los umbrales se configuran en `Alerts:*`:

| Alerta | Regla (valor por defecto) | Para |
|---|---|---|
| Inasistencia | Sin asistir ≥ 14 días (crítica a partir de 28) o membresía activa sin ninguna asistencia | Coach |
| Baja frecuencia | Últimos 30 días < 50 % del promedio de los 60 anteriores | Coach |
| Aumento de grasa | +3 puntos o más entre las dos últimas evaluaciones | Nutrióloga |
| Menos grasa / más músculo | −2 puntos de grasa · +1 kg de músculo | Todos (logro) |
| Cambio de peso | ±5 % entre evaluaciones | Nutrióloga |
| Pérdida de músculo | −1.5 kg | Coach y nutrióloga |
| Progreso de fuerza | ≥ 3 PRs en 60 días o PRs en 3 meses distintos | Todos (logro) |
| Membresía por vencer | ≤ 5 días y sin renovación | Administración |
| Pago vencido | Cada pago en estado Vencido | Administración |

### Notificaciones
Se guardan en la base (campana en la web y lista en la app) y, si Firebase está configurado, también se envían por **push** a los dispositivos registrados. Los tokens que FCM rechaza se descartan solos.

## Panel web (`web/`)

- Next.js App Router y TypeScript estricto. Los datos se piden con SWR (`useApi`) a la API.
- Menú y páginas según el rol. El cliente HTTP (`src/lib/api.ts`) renueva el token antes de que venza y reintenta una vez si la API responde 401.
- Gráficas con recharts y reglas de diseño comunes: una sola serie en amarillo de marca sobre fondo azul marino, nunca doble eje (se usan gráficas pequeñas separadas) y estados siempre con icono y texto, no solo color.
- **Kiosco** (`/kiosk`): pantalla para recepción que escanea con la cámara el QR personal de los atletas.
- Flyer de Vittoria en el login y en las promociones (rotativas, administrables en Configuración → Promociones).

## App móvil (`mobile/`)

Flutter con Provider. Guarda la sesión cifrada (`flutter_secure_storage`), renueva el token igual que la web y tiene pantallas para todo lo del atleta. Detalles en [mobile/README.md](../mobile/README.md).

## Modelo de datos (30 tablas)

| Área | Tablas |
|---|---|
| Usuarios y acceso | `users`, `refresh_tokens`, `password_reset_tokens`, `device_tokens`, `audit_logs` |
| Box | `branches`, `class_schedules`, `class_sessions`, `reservations`, `attendances`, `promotions` |
| Atletas | `athletes`, `athlete_medical_info` |
| Entrenamiento | `exercises`, `wods`, `wod_results`, `exercise_logs`, `personal_records`, `harvard_tests`, `max_rep_tests` |
| Nutrición | `body_evaluations`, `diet_plans`, `nutrition_notes`, `progress_photos` |
| Negocio | `membership_plans`, `memberships`, `payments` |
| IA y avisos | `ai_alerts`, `ai_insights`, `notifications` |

Todas las llaves son UUID (menos `exercises`). Los enums se guardan como texto con `CHECK` y los usuarios se borran de forma lógica (`deleted_at`). Las búsquedas frecuentes tienen índices: fecha de WOD, clase y fecha, atleta y fecha, estado de pago, etc.

# Referencia de la API

> Generado automáticamente a partir de los controladores de `backend/src/Vittoria.Api/Controllers`. Con la API en marcha y `App:EnableSwagger = true`, la documentación interactiva (con los cuerpos de cada petición) está en `/swagger`.

- Autenticación: `Authorization: Bearer <accessToken>` (JWT). El token se renueva con `POST /api/auth/refresh`.
- Errores: formato ProblemDetails con mensaje en español en `detail` (y `errors` para validaciones).
- Enums como texto (`"ForTime"`, `"Paid"`…); fechas `YYYY-MM-DD`; fechas-hora en UTC ISO-8601.
- **Acceso**: "Autenticado" = cualquier usuario con sesión; los atletas solo ven y modifican sus propios datos (el parámetro `athleteId` lo usa el personal).

## `/api/ai` — Módulo de IA: alertas inteligentes, análisis de rendimiento/nutrición y asistente de WODs.

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| GET | `/api/ai/alerts` | Autenticado | Alertas visibles para el rol actual. status: open (por defecto) \| resolved \| all. |
| POST | `/api/ai/alerts/run` | Personal | Ejecuta el motor de alertas en este momento (también corre automáticamente cada 6 horas). |
| POST | `/api/ai/alerts/{id}/read` | Autenticado |  |
| POST | `/api/ai/alerts/read-all` | Autenticado |  |
| POST | `/api/ai/alerts/{id}/resolve` | Personal |  |
| GET | `/api/ai/analysis` | Autenticado | Análisis de rendimiento (PRs, asistencia, frecuencia) o de nutrición (peso, grasa, músculo). |
| POST | `/api/ai/wod-generator` | Admin, Coach |  |
| GET | `/api/ai/status` | Autenticado |  |

## `/api/athletes` — Módulo de atletas: información personal, médica, resumen (tarjeta de perfil) y evolución.

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| GET | `/api/athletes` | Personal | Listado para el personal. status: active (entrenó en los últimos 30 días) \| inactive. |
| GET | `/api/staff` | Personal | Personal del box (coaches, nutriólogas, administradores) para listas desplegables. |
| GET | `/api/athletes/me` | Atleta |  |
| GET | `/api/athletes/{id}` | Autenticado |  |
| PUT | `/api/athletes/{id}` | Autenticado |  |
| GET | `/api/athletes/{id}/medical` | Autenticado |  |
| PUT | `/api/athletes/{id}/medical` | Autenticado |  |
| GET | `/api/athletes/{id}/summary` | Autenticado | Tarjeta de perfil: edad, estatura, peso, % grasa, objetivo, coach, nutrióloga, PRs y estadísticas. |
| GET | `/api/athletes/{id}/evolution` | Autenticado | Evolución mensual: asistencia, entrenamientos, PRs, peso, grasa, músculo y Harvard. |
| POST | `/api/athletes/{id}/check-in-code` | Autenticado |  |
| POST | `/api/athletes/{id}/avatar` | Autenticado |  |

## `/api/attendance` — Módulo de asistencia: check-in por QR (kiosco o auto check-in) y manual, historial e indicadores.

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| POST | `/api/attendance/check-in/qr` | Personal | Kiosco / recepción: el personal escanea el QR personal del atleta. |
| POST | `/api/attendance/check-in/self` | Atleta | Auto check-in: el atleta escanea con la app el QR impreso en la entrada del box. |
| POST | `/api/attendance/check-in/manual` | Personal |  |
| GET | `/api/attendance` | Autenticado |  |
| GET | `/api/attendance/today` | Personal |  |
| GET | `/api/attendance/stats` | Autenticado | Indicadores: asistencia semanal, mensual, anual, racha y serie de 12 semanas. |
| DELETE | `/api/attendance/{id}` | Admin, Coach |  |

## `/api/auth`

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| POST | `/api/auth/login` | Pública |  |
| POST | `/api/auth/refresh` | Pública |  |
| POST | `/api/auth/logout` | Pública |  |
| POST | `/api/auth/forgot-password` | Pública |  |
| POST | `/api/auth/reset-password` | Pública |  |
| POST | `/api/auth/change-password` | Autenticado |  |
| GET | `/api/auth/me` | Autenticado |  |

## `/api/branches` — Gestión de sucursales (Administrador).

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| GET | `/api/branches` | Autenticado |  |
| POST | `/api/branches` | Admin |  |
| PUT | `/api/branches/{id}` | Admin |  |
| POST | `/api/branches/{id}/rotate-qr` | Admin | Genera un secreto nuevo: los QR impresos anteriores dejan de funcionar. |
| DELETE | `/api/branches/{id}` | Admin |  |

## `/api/schedules` — Horarios semanales que generan las clases (Administrador).

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| GET | `/api/schedules` | Autenticado |  |
| POST | `/api/schedules` | Admin |  |
| PUT | `/api/schedules/{id}` | Admin |  |
| DELETE | `/api/schedules/{id}` | Admin |  |

## `/api` — Módulo de clases: calendario, reservaciones, cancelaciones y lista de espera.

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| GET | `/api/classes` | Autenticado |  |
| POST | `/api/classes/{sessionId}/reserve` | Autenticado | Reserva un lugar. Si la clase está llena queda en lista de espera (estado Pendiente). |
| POST | `/api/reservations/{id}/cancel` | Autenticado |  |
| GET | `/api/reservations` | Autenticado |  |
| GET | `/api/classes/{sessionId}/roster` | Personal |  |
| POST | `/api/classes/{sessionId}/cancel` | Admin, Coach |  |

## `/api/dashboard` — Dashboards por rol (Administrador, Coach, Nutrióloga y Atleta).

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| GET | `/api/dashboard/admin` | Admin |  |
| GET | `/api/dashboard/coach` | Admin, Coach |  |
| GET | `/api/dashboard/nutritionist` | Admin, Nutrióloga |  |
| GET | `/api/dashboard/athlete` | Autenticado |  |

## `/api/plans` — Planes de membresía (mensual, trimestral, anual). La lista activa es pública para la página de precios.

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| GET | `/api/plans` | Pública |  |
| POST | `/api/plans` | Admin |  |
| PUT | `/api/plans/{id}` | Admin |  |
| DELETE | `/api/plans/{id}` | Admin |  |

## `/api/memberships` — Membresías de los atletas.

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| GET | `/api/memberships` | Autenticado |  |
| GET | `/api/memberships/current` | Autenticado |  |
| POST | `/api/memberships` | Admin | Alta o renovación de membresía (genera su pago). Si ya tiene una vigente, inicia al terminar la actual. |
| POST | `/api/memberships/{id}/cancel` | Admin |  |

## `/api/notifications` — Notificaciones dentro de la app y registro de dispositivos para push (Firebase Cloud Messaging).

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| GET | `/api/notifications` | Autenticado |  |
| POST | `/api/notifications/{id}/read` | Autenticado |  |
| POST | `/api/notifications/read-all` | Autenticado |  |
| POST | `/api/notifications/broadcast` | Admin | Aviso general del box (p. ej. "Mañana no hay clase de 6 am"). Llega a la app y como push. |
| POST | `/api/notifications/device-tokens` | Autenticado | Registra el token FCM del dispositivo (app Flutter o navegador). |
| DELETE | `/api/notifications/device-tokens` | Autenticado |  |

## `/api/nutrition`

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| GET | `/api/nutrition/evaluations` | Autenticado |  |
| GET | `/api/nutrition/weight-history` | Autenticado | Serie para la gráfica de historial de peso por fecha. |
| GET | `/api/nutrition/evaluations/{id}` | Autenticado |  |
| POST | `/api/nutrition/evaluations` | Admin, Nutrióloga |  |
| PUT | `/api/nutrition/evaluations/{id}` | Admin, Nutrióloga |  |
| DELETE | `/api/nutrition/evaluations/{id}` | Admin, Nutrióloga |  |
| GET | `/api/nutrition/compare` | Autenticado | Comparativo histórico entre dos evaluaciones (por defecto: la primera vs. la más reciente). |
| GET | `/api/nutrition/pending` | Personal | Atletas sin evaluación corporal reciente (dashboard de la nutrióloga). |
| GET | `/api/nutrition/diets` | Autenticado |  |
| POST | `/api/nutrition/diets` | Admin, Nutrióloga |  |
| POST | `/api/nutrition/diets/{id}/toggle` | Admin, Nutrióloga |  |
| DELETE | `/api/nutrition/diets/{id}` | Admin, Nutrióloga |  |
| GET | `/api/nutrition/notes` | Autenticado |  |
| POST | `/api/nutrition/notes` | Admin, Nutrióloga |  |
| DELETE | `/api/nutrition/notes/{id}` | Admin, Nutrióloga |  |

## `/api/payments` — Pagos: efectivo, transferencia y tarjeta (manual) + pago en línea con Stripe o Mercado Pago.

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| GET | `/api/payments` | Autenticado |  |
| GET | `/api/payments/summary` | Admin |  |
| GET | `/api/payments/providers` | Autenticado |  |
| POST | `/api/payments` | Admin | Registro manual de un pago (efectivo, transferencia o tarjeta en terminal). |
| POST | `/api/payments/{id}/mark-paid` | Admin |  |
| POST | `/api/payments/{id}/cancel` | Admin |  |
| POST | `/api/payments/{id}/checkout` | Autenticado | Inicia el cobro en línea de un pago pendiente (Stripe Checkout o Mercado Pago Checkout Pro). |
| POST | `/api/payments/purchase` | Atleta | El atleta compra o renueva su membresía en línea desde la app/web. |

## `/api/webhooks` — Webhooks de los proveedores de pago (sin autenticación JWT; se validan por firma).

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| POST | `/api/webhooks/stripe` | Pública |  |
| POST | `/api/webhooks/mercadopago` | Pública | Notificaciones de Mercado Pago (formato webhook "payment" e IPN "topic=payment"). |

## `/api/photos` — Fotos de progreso (frente, perfil izquierdo, perfil derecho, espalda) agrupadas por fecha.

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| GET | `/api/photos` | Autenticado |  |
| POST | `/api/photos` | Autenticado | Sube (o reemplaza) la foto de un ángulo en una fecha. Atleta (propias), nutrióloga o administración. |
| DELETE | `/api/photos/{id}` | Autenticado |  |

## `/api/promotions`

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| GET | `/api/promotions/active` | Pública | Promociones vigentes. Sin sesión solo se devuelven las públicas (pantalla de login / sitio). |
| GET | `/api/promotions` | Admin |  |
| POST | `/api/promotions` | Admin |  |
| PUT | `/api/promotions/{id}` | Admin |  |
| DELETE | `/api/promotions/{id}` | Admin |  |

## `/api/files` — Sirve los archivos del almacenamiento local mediante URL firmada (equivalente a SAS de Azure).

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| GET | `/api/files/{**key}` | Pública |  |

## `/api/prs` — Récords personales: tabla de PRs con porcentajes, historial y registro de levantamientos.

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| GET | `/api/prs` | Autenticado | PR vigente por ejercicio (1RM, rep-maxes, 1RM estimado y máximo de repeticiones). |
| GET | `/api/prs/history` | Autenticado |  |
| GET | `/api/prs/recent` | Personal | Últimos PRs del box (dashboard del coach / pizarra). |
| POST | `/api/prs/log` | Autenticado | Registra un levantamiento o serie de repeticiones; detecta PR automáticamente. |
| GET | `/api/prs/logs` | Autenticado |  |
| DELETE | `/api/prs/{id}` | Autenticado | Elimina un PR (p. ej. capturado por error). El atleta solo puede borrar los propios registrados manualmente. |

## `/api/tests` — Pruebas físicas: test de Harvard y repeticiones máximas, con historial completo.

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| GET | `/api/tests/harvard` | Autenticado |  |
| POST | `/api/tests/harvard/preview` | Admin, Coach | Calcula el índice sin guardar (vista previa en el formulario). |
| POST | `/api/tests/harvard` | Admin, Coach |  |
| PUT | `/api/tests/harvard/{id}` | Admin, Coach |  |
| DELETE | `/api/tests/harvard/{id}` | Admin, Coach |  |
| GET | `/api/tests/max-reps` | Autenticado |  |
| GET | `/api/tests/max-reps/summary` | Autenticado |  |
| POST | `/api/tests/max-reps` | Admin, Coach |  |
| DELETE | `/api/tests/max-reps/{id}` | Admin, Coach |  |
| GET | `/api/tests/pending` | Admin, Coach | Atletas activos sin evaluación física reciente (dashboard del coach). |

## `/api/users` — Administración de usuarios y roles (solo Administrador).

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| GET | `/api/users` | Admin |  |
| GET | `/api/users/{id}` | Admin |  |
| POST | `/api/users` | Admin |  |
| PUT | `/api/users/{id}` | Admin |  |
| PUT | `/api/users/{id}/role` | Admin |  |
| PUT | `/api/users/{id}/password` | Admin |  |
| DELETE | `/api/users/{id}` | Admin | Borrado lógico: se conserva el historial (pagos, resultados) y se libera el correo. |
| GET | `/api/audit` | Admin |  |

## `/api` — Módulos de WODs y de resultados (leaderboard tipo pizarra + historial).

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| GET | `/api/exercises` | Autenticado |  |
| GET | `/api/wods` | Autenticado |  |
| GET | `/api/wods/today` | Autenticado | WOD del día. |
| GET | `/api/wods/{id}` | Autenticado |  |
| POST | `/api/wods` | Admin, Coach |  |
| PUT | `/api/wods/{id}` | Admin, Coach |  |
| POST | `/api/wods/{id}/copy` | Admin, Coach | Programa una copia del WOD en otra fecha. |
| DELETE | `/api/wods/{id}` | Admin, Coach |  |
| GET | `/api/wods/{id}/results` | Autenticado | Leaderboard del WOD (RX primero, luego Scaled). |
| POST | `/api/wods/{id}/results` | Autenticado |  |
| DELETE | `/api/results/{id}` | Autenticado |  |
| GET | `/api/results` | Autenticado | Historial completo de resultados del atleta. |

Total: 136 endpoints, más GET /health (público).

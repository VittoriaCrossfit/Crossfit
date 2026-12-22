# Migración a Firebase

Objetivo: que el sistema corra en Firebase (casi gratis para un box de ~100 usuarios) sin cambiar la web ni la app del celular.

## Cómo queda

| Pieza | Antes | En Firebase |
|---|---|---|
| Web (Next.js) | Contenedor propio | **Firebase App Hosting** (se publica sola al subir a GitHub) |
| API | ASP.NET Core (`backend/`) | **Rutas de Next.js** en `web/src/app/api/[...path]` → `web/src/server` (TypeScript) |
| Base de datos | PostgreSQL | **Cloud Firestore** (una colección por tabla) |
| Fotos y archivos | Disco / PostgreSQL / Azure Blob | **Cloud Storage for Firebase** (privado, se sirve con URL firmada) |
| Notificaciones push | FCM con archivo de credenciales | **FCM** con las credenciales del propio proyecto |
| Tareas automáticas | Servicio en segundo plano cada 6 h | Pendiente: Cloud Scheduler o disparo al primer uso del día |

La API conserva **las mismas rutas, cuerpos y respuestas** que la .NET (incluido el formato de errores `title/detail/errors` y los JWT con los mismos claims). Por eso la web y la app Flutter no cambian. Mientras dure la migración:

- **VPS/Render** siguen usando la API .NET: si la web se compila con `API_PROXY_TARGET`, Next reenvía `/api/*` a esa API (el reenvío gana sobre las rutas dinámicas). Probado.
- **Firebase**: sin `API_PROXY_TARGET`, `/api/*` lo atiende `web/src/server/router.ts`.
- **Desarrollo mixto**: con `LEGACY_API_URL=http://127.0.0.1:5080`, lo que todavía no existe en Firebase se reenvía a la API .NET.

Firestore y Storage quedan cerrados a clientes (`firebase/*.rules`): solo el servidor, con el SDK de administrador, lee y escribe. No hay que configurar secretos: la clave de sesiones se genera sola y se guarda en `config/jwt`.

## Avance

| Módulo (controlador .NET) | Rutas | Estado |
|---|---|---|
| Setup + health | 3 | ✅ Migrado |
| Auth | 7 | ✅ Migrado |
| Users | 8 | Pendiente |
| Branches | 9 | Pendiente |
| Athletes | 11 | Pendiente |
| Memberships | 8 | Pendiente |
| Payments + webhooks | 10 | Pendiente |
| Classes | 6 | Pendiente |
| Attendance | 7 | Pendiente |
| Wods | 12 | Pendiente |
| Prs | 6 | Pendiente |
| Tests | 10 | Pendiente |
| Nutrition | 15 | Pendiente |
| Photos | 3 | Pendiente |
| Promotions + files | 6 | Pendiente |
| Notifications | 6 | Pendiente |
| Dashboard | 4 | Pendiente |
| Ai | 8 | Pendiente |
| Tareas automáticas (DailyJobs) | — | Pendiente |
| Catálogo base de ejercicios (17) | — | Pendiente |

Base común lista: errores y validación (`core/errors.ts`, `core/validate.ts`), contraseñas PBKDF2 compatibles con la .NET y JWT (`core/security.ts`), sesiones y refresh tokens (`core/tokens.ts`), correo, push, notificaciones y bitácora (`core/messaging.ts`), URLs firmadas de archivos (`core/files.ts`).

## Convenciones de datos (Firestore)

- Id del documento = UUID (mismo valor en el campo `id`).
- Fechas con hora: texto ISO UTC. Fechas sin hora: `yyyy-MM-dd`. Horas: `HH:mm:ss`. Enums: su nombre en texto.
- Campos vacíos: `null` explícito (para poder filtrar con `== null`).
- Correo único: colección `userEmails/{correo}` → `{ userId }`, creada en la misma transacción que el usuario.
- Se evitan los índices compuestos: consultas por igualdad y el resto del filtrado/orden en memoria (los volúmenes de un box son chicos).

## Probar en la computadora

Requiere los emuladores de Firebase (Java 17 y `firebase-tools`):

```bash
firebase emulators:start --only firestore,storage --project demo-vittoria
```

En otra terminal, desde `web/`:

```bash
FIRESTORE_EMULATOR_HOST=127.0.0.1:8085 FIREBASE_STORAGE_EMULATOR_HOST=127.0.0.1:9199 GCLOUD_PROJECT=demo-vittoria NEXT_PUBLIC_API_URL=/ npm run dev
npm run test:server
```

## Publicar (cuando todo esté migrado)

1. Crear el proyecto en <https://console.firebase.google.com> y pasarlo al plan **Blaze** (pide tarjeta; con el uso de un box queda dentro de lo gratis). Poner una **alerta de presupuesto**.
2. **Firestore Database → Crear base de datos** en modo producción, región `us-central1` (o la más cercana).
3. **Storage → Comenzar**, región `us-central1` (la que tiene cuota gratis).
4. **App Hosting → Comenzar**: conectar GitHub, repositorio `Crossfit`, rama `main`, directorio raíz `web`.
5. Abrir la dirección que da App Hosting, ir a `/setup` y usar el código de **Firestore → config → setup**.

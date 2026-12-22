# Vittoria CrossFit · Sistema de gestión

Sistema completo para administrar el box **Vittoria CrossFit**: atletas, WODs y resultados, PRs, pruebas físicas, nutrición, asistencia por QR, clases con reservación y lista de espera, membresías y pagos (manuales y en línea), dashboards por rol, alertas inteligentes y asistente de WODs con IA.

| Parte | Tecnología | Carpeta |
|---|---|---|
| API | ASP.NET Core 9 (C#), EF Core + Npgsql, JWT con refresh tokens | [`backend/`](backend) |
| Base de datos | PostgreSQL 17 (esquema SQL + datos demo) | [`database/`](database) |
| Panel web (todos los roles) | Next.js 15 + React 19 + TypeScript + Tailwind | [`web/`](web) |
| App móvil (atletas) | Flutter 3.27+ (Android e iOS) | [`mobile/`](mobile) |
| Archivos | Disco local (URL firmada) o Azure Blob Storage (SAS) | — |
| IA | Azure OpenAI (si no se configura, motor de reglas local) | — |
| Pagos en línea | Stripe Checkout y Mercado Pago (Checkout Pro) con webhooks | — |
| Push | Firebase Cloud Messaging | — |

Documentación: [arquitectura](docs/arquitectura.md) · [despliegue en producción](docs/despliegue.md) · [guía por rol](docs/manual.md) · [referencia de la API](docs/api.md) · [app móvil](mobile/README.md)

---

## Roles

| Rol | Qué puede hacer |
|---|---|
| **Administrador** | Todo: usuarios y roles, atletas, membresías y planes, pagos, ingresos, sucursales (QR de entrada), horarios, promociones/flyer, auditoría, estadísticas |
| **Coach** | WODs (con asistente de IA), resultados y leaderboard, pruebas físicas (Harvard y repeticiones máximas), PRs, perfiles y evolución de atletas, asistencia y clases |
| **Nutrióloga** | Evaluaciones de composición corporal y medidas, comparativas, planes de alimentación (archivos), observaciones, fotos de progreso, análisis de nutrición |
| **Atleta** | WOD del día, registrar resultados, PRs, asistencia (QR), reservas, evolución, nutrición, membresía y pagos en línea — en la web y en la app móvil |

## Inicio rápido con Docker (recomendado)

Requisitos: Docker Desktop.

```bash
copy .env.example .env        # en Linux/Mac: cp .env.example .env
# edita .env: cambia JWT_KEY por una cadena aleatoria de 64 caracteres y POSTGRES_PASSWORD
# para ver el sistema con datos demo en tu computadora, pon también SEED_DEMO_DATA=true
docker compose up --build
```

- Panel web: <http://localhost:3000>
- API y Swagger: <http://localhost:5080/swagger>
- Salud de la API: <http://localhost:5080/health>

Al iniciar por primera vez la API crea el esquema vacío, sin usuarios ficticios.

### Primer uso: crear el administrador

1. Busca en el registro de la API (en Docker: `docker compose logs api`) la línea `PRIMER USO: ... codigo: ABCD-EFGH`.
2. Abre la web en `/setup` (el login también muestra el aviso **Primer uso**), escribe ese código, tus datos y tu contraseña.
3. Ya como administrador, en **Usuarios y roles** das de alta a coaches, nutrióloga y atletas.

El código solo existe mientras no hay ningún administrador y cambia cada vez que la API arranca. Otra opción es definir `ADMIN_EMAIL` / `ADMIN_PASSWORD` para que la API cree el administrador al arrancar.

### Datos demo (opcional, solo para probar)

Con `SEED_DEMO_DATA=true` en una base vacía, la API carga datos de ejemplo (fechas relativas al día de hoy, así el demo siempre está "vivo"). Por defecto viene en `false`, para que el servidor real nunca arranque con las cuentas demo, cuya contraseña es pública. El login no muestra estas cuentas: se escriben a mano.

Contraseña de todas: **`Vittoria2026!`**

| Rol | Correo |
|---|---|
| Administrador | `admin@vittoria.test` |
| Coach | `coach@vittoria.test`, `daniela@vittoria.test` |
| Nutrióloga | `nutriologa@vittoria.test` |
| Atletas | `carlos@`, `mariana@`, `luis@`, `sofia@`, `diego@`, `valeria@`, `jorge@`, `paola@vittoria.test` |

## Desarrollo sin Docker

1. **PostgreSQL 17** en `localhost:5432` con usuario `postgres` / contraseña `postgres` y una base `vittoria` vacía (la API crea las tablas). También puedes cargarlas a mano: `psql -d vittoria -f database/schema.sql` y `psql -d vittoria -f database/seed.sql`.
2. **API** (.NET 9 SDK):
   ```bash
   cd backend
   dotnet run --project src/Vittoria.Api      # http://localhost:5080/swagger
   dotnet test                                # pruebas unitarias
   ```
   `appsettings.Development.json` ya trae una cadena de conexión local y una clave JWT de desarrollo. Para cargar los datos demo en una base vacía usa la variable `Database__SeedDemoData=true`.
3. **Web** (Node.js 20+):
   ```bash
   cd web
   copy .env.example .env.local
   npm install
   npm run dev                                # http://localhost:3000
   ```
4. **App móvil**: ver [mobile/README.md](mobile/README.md).

Sin SMTP configurado, los enlaces de "olvidé mi contraseña" se escriben en el log de la API (y en desarrollo también se devuelven en la respuesta).

## Configuración (variables de entorno)

Todas se pueden poner en `.env` (Docker) o como variables `Seccion__Clave` de ASP.NET Core.

| Variable (.env) | Para qué | Obligatoria |
|---|---|---|
| `JWT_KEY` | Firma de los tokens (≥ 32 caracteres, aleatoria) | Sí |
| `POSTGRES_PASSWORD` | Contraseña de PostgreSQL | Sí |
| `WEB_URL`, `API_URL` | URLs públicas (CORS, enlaces de correo, regreso del checkout) | En producción |
| `SEED_DEMO_DATA` | Cargar datos demo en una base vacía; déjala en `false` en el sistema real | — |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Primer administrador si no existe ninguno (si no, se crea en `/setup`) | — |
| `STORAGE_PROVIDER` + `AZURE_STORAGE_CONNECTION_STRING` | `Local` o `Azure` (Blob Storage) | — |
| `AZURE_OPENAI_ENDPOINT`, `AZURE_OPENAI_API_KEY`, `AZURE_OPENAI_DEPLOYMENT` | IA. Vacío = motor de reglas local | — |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Pagos con tarjeta (Stripe Checkout) | — |
| `MERCADOPAGO_ACCESS_TOKEN`, `MERCADOPAGO_WEBHOOK_SECRET` | Pagos con Mercado Pago | — |
| `SMTP_HOST`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` | Correo de recuperación de contraseña | Recomendado |
| `FIREBASE_CREDENTIALS_PATH` | JSON de cuenta de servicio para push (FCM) | — |

Cada integración es opcional: si falta su configuración, el sistema sigue funcionando y la opción correspondiente se oculta o usa su alternativa (pago en recepción, motor de reglas, notificaciones solo dentro de la app).

## Estructura

```
backend/
  src/Vittoria.Api/        API: Controllers, Services (IA, pagos, almacenamiento, mensajería), Data, Domain, Jobs
  tests/Vittoria.Api.Tests pruebas unitarias (xUnit)
database/
  schema.sql               esquema PostgreSQL (30 tablas, índices y restricciones)
  seed.sql                 datos demo con fechas relativas
web/                       panel web Next.js (login, dashboards y módulos por rol, kiosco de check-in)
mobile/                    app Flutter del atleta
docs/                      arquitectura, despliegue, guía por rol y referencia de la API
docker-compose.yml         PostgreSQL + API + Web
Dockerfile                 web + API en un solo contenedor (VPS y Render)
deploy/start.sh            arranque de ese contenedor
deploy/vps/                instalador para VPS: compose con PostgreSQL y HTTPS (Caddy), respaldos y actualización
render.yaml                Blueprint del plan gratis de Render
```

## Publicar en internet

- **Recomendado para el gimnasio:** [docs/despliegue-vps.md](docs/despliegue-vps.md). Un VPS de 2 a 4 GB (unos 12 a 24 USD al mes), instalado con un solo comando, con HTTPS y respaldo diario.
- **Para probar sin pagar:** [docs/despliegue-gratis.md](docs/despliegue-gratis.md). Render + Neon, con límites: se duerme, es lento y guarda poco.
- **Azure** (Container Apps y PostgreSQL administrado): [docs/despliegue.md](docs/despliegue.md).

## Estado de verificación

Esto se probó en la máquina donde se desarrolló:

- `database/schema.sql` y `database/seed.sql` cargan sin errores en **PostgreSQL 17.12**. La contraseña demo coincide con el hash PBKDF2 de la semilla, y los datos demo incluyen WOD de hoy, clases de la semana, membresía activa, PRs, evaluaciones, Harvard, asistencias, flyer y QR de la sucursal.
- **Backend** compilado con .NET SDK 9.0: `dotnet build` sin errores ni advertencias y `dotnet test` con 179 de 179 pruebas aprobadas. La API arrancó contra PostgreSQL 17 y cargó los datos demo sola.
- **Prueba de humo de la API**: inicio de sesión con los 4 roles y llamada a cada endpoint GET de [docs/api.md](docs/api.md): 216 llamadas, 0 errores.
- **Web** compilada con Node.js 22: `tsc --noEmit` y `next build` sin errores, y recorrida en el navegador con los 4 roles (ver [demo/vittoria-demo.mp4](demo/vittoria-demo.mp4)), 0 errores de JavaScript. Al compilar se corrigieron: un tipo de Recharts en `charts.tsx`, un import de cliente usado desde el servidor en `brand.tsx`, los plurales ("1 pago"), el panel de cuentas demo que aparecía en producción, la pizarra del WOD estirada y la lista de reservaciones en celular.
- **App móvil**: compilada con Flutter 3.50 (APK de Android), `flutter analyze` sin errores ni advertencias y `flutter test` aprobado. Se instaló y abrió en un teléfono Android real. iOS no se ha compilado (requiere una Mac).
- **Despliegue gratis** (`Dockerfile` de la raíz + `render.yaml`): la API se probó con la cadena de conexión en formato URL y con los archivos guardados en la base, incluso después de reiniciarla. La imagen Docker **no se compiló** en esta máquina (no hay Docker); la primera compilación real es la de Render.
- Las rutas y los cuerpos que usan la web y la app se cotejaron contra los controladores y DTO del backend.

Antes de producción compila la app y vuelve a correr todo en tu máquina:

```bash
cd backend && dotnet build && dotnet test
cd web && npm install && npm run typecheck && npm run build
cd mobile && flutter pub get && flutter analyze && flutter test
```

Si la app marca un error, lo más probable es un ajuste menor de versión de paquetes.

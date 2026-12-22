# Instalar en un VPS (recomendado para el gimnasio)

Un servidor propio, prendido siempre, a nombre del gimnasio. Aguanta a todos los atletas y al personal.

**Qué se necesita**

| Pieza | Ejemplo | Costo aproximado |
|---|---|---|
| VPS con Ubuntu 24.04, 2 GB de memoria como mínimo (4 GB recomendado) | DigitalOcean, Vultr, Linode, Hostinger, Hetzner | En DigitalOcean (dic 2026): 12 USD al mes con 2 GB, 24 USD con 4 GB |
| Dominio (opcional, recomendado) | `vittoriacrossfit.com` en Cloudflare, Namecheap o GoDaddy | 10 a 20 USD al año |

Las cuentas, el pago y las contraseñas son del gimnasio. Quien instala solo necesita entrar al servidor.

## 1. Crear el servidor

En el proveedor elegido:

1. Crea un servidor (en DigitalOcean se llama *Droplet*) con **Ubuntu 24.04**, mínimo **2 GB** de memoria.
2. Región: la más cercana a México (por ejemplo, Estados Unidos).
3. Acceso: contraseña de root o llave SSH, la que ofrezca el proveedor. Guárdala bien.
4. Anota la **IP pública** del servidor.

## 2. Dominio (opcional)

En el panel del dominio crea un registro **A**: nombre `@` (o `app` para usar `app.tudominio.com`), valor = la IP del servidor. Si el dominio está en Cloudflare, déjalo en gris (*DNS only*) al menos la primera vez, para que el certificado HTTPS se genere sin problema.

Sin dominio también funciona: la dirección será `https://<ip-con-guiones>.sslip.io` (por ejemplo `https://203-0-113-10.sslip.io`), con HTTPS incluido.

## 3. Instalar

Entra al servidor desde la consola web del proveedor o con `ssh root@<IP>` y corre:

```bash
curl -fsSL https://raw.githubusercontent.com/VittoriaCrossfit/Crossfit/main/deploy/vps/instalar.sh -o instalar.sh
bash instalar.sh tudominio.com
```

(Sin dominio: `bash instalar.sh` a secas.)

El script instala Docker, activa el firewall (solo SSH, HTTP y HTTPS), descarga el sistema, genera contraseñas aleatorias en `/opt/vittoria/deploy/vps/.env`, programa el respaldo diario y arranca todo. La primera vez tarda de 10 a 20 minutos. Al final muestra la dirección y el **código de primer uso**.

## 4. Primer uso

Abre `https://<tu-dirección>/setup`, escribe el código y crea la cuenta del administrador.

Si el código no salió en pantalla o ya cambió (cambia en cada arranque mientras no haya administrador):

```bash
cd /opt/vittoria/deploy/vps && docker compose logs app | grep "PRIMER USO" | tail -1
```

## 5. App móvil

Compila la APK con la dirección fija:

```bash
flutter build apk --release --split-per-abi --dart-define=API_URL=https://<tu-dirección>
```

## Mantenimiento

| Tarea | Comando (en el servidor) |
|---|---|
| Instalar la última versión de GitHub (hace respaldo antes) | `bash /opt/vittoria/deploy/vps/actualizar.sh` |
| Respaldo manual | `bash /opt/vittoria/deploy/vps/respaldar.sh` |
| Ver si todo está prendido | `cd /opt/vittoria/deploy/vps && docker compose ps` |
| Ver registros | `cd /opt/vittoria/deploy/vps && docker compose logs -f app` |
| Reiniciar | `cd /opt/vittoria/deploy/vps && docker compose restart` |

**Respaldos:** cada día a las 3:00 a.m. se guarda la base completa (incluye fotos y archivos) en `/opt/vittoria/respaldos`, con los últimos 14 días. Esos respaldos viven en el mismo servidor: actívale también al servidor los **respaldos del proveedor** (en DigitalOcean, *Backups*, cerca de 20 % extra) o copia de vez en cuando un archivo de esa carpeta a otro lugar.

**Restaurar un respaldo** (reemplaza los datos actuales):

```bash
cd /opt/vittoria/deploy/vps
docker compose stop app
docker compose exec -T db psql -U vittoria -d postgres -c "DROP DATABASE vittoria WITH (FORCE)" -c "CREATE DATABASE vittoria OWNER vittoria"
gunzip -c /opt/vittoria/respaldos/<archivo>.sql.gz | docker compose exec -T db psql -U vittoria -d vittoria
docker compose start app
```

## Opcionales

Se agregan en `/opt/vittoria/deploy/vps/.env` y se aplican con `docker compose up -d`:

| Variable | Para qué |
|---|---|
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` | Correos de "olvidé mi contraseña" (por ejemplo con Brevo, Resend o el correo del dominio) |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Pagos con tarjeta. Webhook: `https://<tu-dirección>/api/webhooks/stripe` |
| `MERCADOPAGO_ACCESS_TOKEN`, `MERCADOPAGO_WEBHOOK_SECRET` | Pagos con Mercado Pago. Webhook: `https://<tu-dirección>/api/webhooks/mercadopago` |
| `AZURE_OPENAI_ENDPOINT`, `AZURE_OPENAI_API_KEY`, `AZURE_OPENAI_DEPLOYMENT` | IA para rutinas y planes; sin esto usa el motor de reglas local |

## ¿Cuánto aguanta?

Con 2 GB de memoria: el gimnasio completo (cientos de atletas registrados y decenas usándolo a la vez en la hora pico). Con 4 GB hay margen de sobra para crecer. Si un día se queda corto, en el panel del proveedor se cambia a un plan más grande (*Resize*) sin reinstalar.

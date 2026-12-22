# Despliegue en producción (Azure)

Guía para publicar el sistema con dominio propio y HTTPS. En los ejemplos se usa `vittoria.mx`: cámbialo por el tuyo.

| Pieza | Servicio de Azure | Dirección final |
|---|---|---|
| API | Azure Container Apps (contenedor `backend/Dockerfile`) | `https://api.vittoria.mx` |
| Panel web | Azure Container Apps (contenedor `web/Dockerfile`) | `https://app.vittoria.mx` |
| Base de datos | Azure Database for PostgreSQL – Flexible Server 17 | privada |
| Archivos (avatares, fotos, dietas, promociones) | Storage Account, contenedor Blob privado | URLs SAS temporales |
| IA | Azure OpenAI (`gpt-4o-mini`) | — |
| Imágenes de contenedor | Azure Container Registry | — |

> **Antes de empezar**, compila y prueba todo en una máquina con los SDK (ver "Estado de verificación" en el [README](../README.md)). Las imágenes Docker compilan el código, y un error de compilación detiene el despliegue.

Necesitas la [CLI de Azure](https://learn.microsoft.com/cli/azure/install-azure-cli) con sesión iniciada (`az login`) y la extensión de Container Apps (`az extension add --name containerapp`). Los comandos están en sintaxis bash. En PowerShell, cambia `\` al final de línea por `` ` `` y las variables `$VAR` por `$env:VAR`.

## 1. Grupo de recursos y registro de contenedores

```bash
az group create -n vittoria-rg -l southcentralus
az acr create -g vittoria-rg -n vittoriaacr --sku Basic --admin-enabled true
```

Elige la región más cercana que tenga todos los servicios (Container Apps, PostgreSQL Flexible y Azure OpenAI con el modelo que vayas a usar).

## 2. PostgreSQL

```bash
az postgres flexible-server create -g vittoria-rg -n vittoria-db \
  --version 17 --tier Burstable --sku-name Standard_B1ms --storage-size 32 \
  --admin-user vittoriaadmin --admin-password '<CONTRASEÑA-FUERTE>' \
  --public-access 0.0.0.0 --backup-retention 14
az postgres flexible-server db create -g vittoria-rg -s vittoria-db -d vittoria
```

- `--public-access 0.0.0.0` solo permite conexiones desde servicios de Azure. Para administrar la base desde tu computadora, agrega tu IP: `az postgres flexible-server firewall-rule create -g vittoria-rg -n vittoria-db -r mi-ip --start-ip-address <TU-IP>`.
- Cadena de conexión para la API:
  `Host=vittoria-db.postgres.database.azure.com;Port=5432;Database=vittoria;Username=vittoriaadmin;Password=<CONTRASEÑA>;SSL Mode=Require`
- No hace falta ejecutar `schema.sql`: en el primer arranque la API crea las tablas y el primer administrador. Con `Database__SeedDemoData=false` **no** carga datos demo.
- Respaldos automáticos: 14 días con restauración a un punto en el tiempo (`az postgres flexible-server restore`). Para algo extra, programa un `pg_dump` semanal a Blob Storage.

## 3. Almacenamiento de archivos

```bash
az storage account create -g vittoria-rg -n vittoriafiles --sku Standard_LRS --kind StorageV2 \
  --allow-blob-public-access false --min-tls-version TLS1_2
az storage account show-connection-string -g vittoria-rg -n vittoriafiles -o tsv
```

- La API crea sola el contenedor `vittoria` (privado) al arrancar.
- Los archivos se sirven con URLs SAS de lectura de 12 horas. Para firmarlas, la cadena de conexión **debe incluir la clave de la cuenta** (`AccountKey=…`), que es la que devuelve el comando anterior.
- Recomendado: activa la eliminación temporal de blobs (Storage Account → Protección de datos) para recuperar fotos borradas por error.

## 4. Azure OpenAI (opcional)

1. Crea un recurso **Azure OpenAI** en el grupo `vittoria-rg`.
2. En Azure AI Foundry, despliega el modelo `gpt-4o-mini` con el nombre de implementación `gpt-4o-mini`.
3. Copia el endpoint (`https://<recurso>.openai.azure.com`) y una de las claves.

Sin esto, el análisis y el generador de WODs usan el motor de reglas local y la app sigue funcionando.

## 5. Construir las imágenes

Desde la raíz del proyecto. La API se construye desde la raíz porque incrusta `database/schema.sql`.

```bash
az acr build -r vittoriaacr -t vittoria-api:1.0 -f backend/Dockerfile .
az acr build -r vittoriaacr -t vittoria-web:1.0 --build-arg NEXT_PUBLIC_API_URL=https://api.vittoria.mx web
```

`NEXT_PUBLIC_API_URL` queda fija en la imagen de la web durante la compilación. Si cambias el dominio de la API, vuelve a construirla.

## 6. Contenedores

```bash
az containerapp env create -g vittoria-rg -n vittoria-env -l southcentralus
```

### API

```bash
az containerapp create -g vittoria-rg -n vittoria-api --environment vittoria-env \
  --image vittoriaacr.azurecr.io/vittoria-api:1.0 --registry-server vittoriaacr.azurecr.io \
  --target-port 8080 --ingress external --min-replicas 1 --max-replicas 1 \
  --secrets jwt-key='<64-CARACTERES-ALEATORIOS>' db='<CADENA-POSTGRES>' blob='<CADENA-STORAGE>' \
            admin-pass='<CONTRASEÑA-ADMIN-INICIAL>' openai-key='<CLAVE>' \
            stripe-key='<sk_live_…>' stripe-whsec='<whsec_…>' mp-token='<APP_USR-…>' mp-secret='<SECRETO>' \
            smtp-pass='<CONTRASEÑA-SMTP>' \
  --env-vars \
    Jwt__Key=secretref:jwt-key \
    ConnectionStrings__Default=secretref:db \
    Database__SeedDemoData=false \
    App__WebUrl=https://app.vittoria.mx \
    App__PublicApiUrl=https://api.vittoria.mx \
    App__CorsOrigins__0=https://app.vittoria.mx \
    App__EnableSwagger=false \
    BootstrapAdmin__Email=admin@vittoria.mx \
    BootstrapAdmin__Password=secretref:admin-pass \
    Storage__Provider=Azure \
    Storage__AzureConnectionString=secretref:blob \
    AzureOpenAI__Endpoint=https://<recurso>.openai.azure.com \
    AzureOpenAI__ApiKey=secretref:openai-key \
    AzureOpenAI__Deployment=gpt-4o-mini \
    Payments__Stripe__SecretKey=secretref:stripe-key \
    Payments__Stripe__WebhookSecret=secretref:stripe-whsec \
    Payments__MercadoPago__AccessToken=secretref:mp-token \
    Payments__MercadoPago__WebhookSecret=secretref:mp-secret \
    Smtp__Host=<servidor-smtp> Smtp__Port=587 Smtp__User=<usuario> Smtp__Password=secretref:smtp-pass \
    Smtp__From=no-reply@vittoria.mx
```

- Omite las variables de los servicios que no uses: Stripe, Mercado Pago, OpenAI o SMTP.
- `BootstrapAdmin__*` es opcional. Sin esas variables, la API escribe en sus logs (`az containerapp logs show -g vittoria-rg -n vittoria-api`) la línea `PRIMER USO: ... codigo: ABCD-EFGH`; abre `https://app.vittoria.mx/setup`, escribe ese código y crea ahí el administrador con tu propia contraseña.
- **Una sola réplica, siempre encendida** (`--min-replicas 1 --max-replicas 1`). Las tareas automáticas corren dentro de la API: pagos vencidos, membresías, generación de clases y alertas. Si la API se apaga por inactividad, no corren. Una réplica es suficiente para un box.
- Revisa que responda: `https://<url-de-la-app>/health` debe devolver `{"status":"ok"}`.
- Opcional: agrega una sonda de salud (*health probe*) con la ruta `/health` en el puerto 8080.

### Web

```bash
az containerapp create -g vittoria-rg -n vittoria-web --environment vittoria-env \
  --image vittoriaacr.azurecr.io/vittoria-web:1.0 --registry-server vittoriaacr.azurecr.io \
  --target-port 3000 --ingress external --min-replicas 1 --max-replicas 2
```

### Actualizar una versión

```bash
az acr build -r vittoriaacr -t vittoria-api:1.1 -f backend/Dockerfile .
az containerapp update -g vittoria-rg -n vittoria-api --image vittoriaacr.azurecr.io/vittoria-api:1.1
```

Los cambios de esquema futuros se aplican con un script SQL antes de actualizar la API: la API solo crea el esquema cuando la base está vacía.

## 7. Dominio y HTTPS

En el portal: Container App → **Dominios personalizados** → Agregar dominio, con certificado administrado gratuito.

1. Crea en tu DNS los registros que pide el asistente: `CNAME` hacia la URL de la app y `TXT asuid.<subdominio>` para validar.
2. Repite para `api.vittoria.mx` (vittoria-api) y `app.vittoria.mx` (vittoria-web).
3. Verifica que `App__WebUrl`, `App__PublicApiUrl` y `App__CorsOrigins__0` coincidan **exactamente** con esos dominios, con `https` y sin `/` final. Si no coinciden, el navegador bloqueará las peticiones (CORS) y los enlaces de correo y pago apuntarán mal.

## 8. Pagos en línea

### Stripe

1. Dashboard de Stripe → Desarrolladores → Webhooks → **Agregar endpoint**: `https://api.vittoria.mx/api/webhooks/stripe`.
2. Eventos: `checkout.session.completed` y `checkout.session.async_payment_succeeded`.
3. Copia el *signing secret* (`whsec_…`) en `Payments__Stripe__WebhookSecret`. **Sin él, la API rechaza los webhooks de Stripe** y los pagos no se marcan solos como pagados.
4. Prueba primero con llaves `sk_test_…` y la tarjeta de prueba `4242 4242 4242 4242`.

### Mercado Pago

1. En "Tus integraciones" crea una aplicación de Checkout Pro y copia el *Access Token* de producción en `Payments__MercadoPago__AccessToken`.
2. La API manda en cada cobro la URL de notificación `https://api.vittoria.mx/api/webhooks/mercadopago`. Por eso `App__PublicApiUrl` debe ser pública y con HTTPS.
3. En Webhooks, configura esa misma URL con el evento **Pagos** y copia la clave secreta en `Payments__MercadoPago__WebhookSecret`.
   - Con la clave, la API valida la firma `x-signature` de cada aviso.
   - Sin ella, igual consulta el pago en la API de Mercado Pago antes de darlo por pagado, pero no valida la firma.
4. Usa cuentas de prueba de Mercado Pago antes de cobrar de verdad.

Al terminar un pago, el atleta vuelve a `https://app.vittoria.mx/payments`. La app móvil recarga la membresía y los pagos al volver del navegador.

## 9. Correo (recuperación de contraseña)

Sirve cualquier servidor SMTP con TLS en el puerto 587: Azure Communication Services Email, SendGrid, Google Workspace, Microsoft 365, etc. Si no configuras SMTP, los enlaces de recuperación solo quedan en el log de la API.

## 10. Notificaciones push (Firebase)

1. En la consola de Firebase, crea un proyecto y registra las apps Android/iOS (`flutterfire configure`, ver [mobile/README.md](../mobile/README.md)).
2. Configuración del proyecto → Cuentas de servicio → **Generar nueva clave privada**. Se descarga un JSON.
3. La API lee ese JSON de un archivo:
   1. Guárdalo como secreto de la Container App (`firebase-json`).
   2. Móntalo como volumen de secretos (Container App → Volúmenes → tipo *Secret*, ruta `/mnt/secrets`).
   3. Define `Firebase__CredentialsPath=/mnt/secrets/firebase-json`.

Si el archivo no existe, las notificaciones siguen apareciendo dentro de la web y la app, pero no llegan como push.

## 11. App móvil

Compila apuntando a la API de producción:

```bash
flutter build appbundle --release --dart-define=API_URL=https://api.vittoria.mx
flutter build ipa --release --dart-define=API_URL=https://api.vittoria.mx
```

Firma, permisos y publicación en las tiendas: ver [mobile/README.md](../mobile/README.md).

## 12. Lista de verificación antes de abrir al público

- [ ] `Jwt__Key` aleatoria de 64 caracteres, distinta de la de desarrollo, y guardada solo como secreto.
- [ ] `Database__SeedDemoData=false` y `App__EnableSwagger=false`.
- [ ] Iniciar sesión con el administrador inicial, **cambiar su contraseña** y crear las cuentas reales del personal.
- [ ] Configuración → Sucursales: revisar dirección y teléfono, imprimir el **QR de entrada** y pegarlo en la recepción.
- [ ] Configuración → Horarios: cargar las clases de la semana.
- [ ] Membresías → Planes: ajustar precios (mensual, trimestral y anual).
- [ ] Hacer un pago de prueba con Stripe y con Mercado Pago y ver que la membresía se active sola.
- [ ] Probar "Olvidé mi contraseña" con un correo real.
- [ ] Revisar `/health` y los registros (Container App → Supervisión → Secuencia de registro).
- [ ] Confirmar la retención de respaldos de PostgreSQL y probar una restauración en una base de prueba.

## Alternativa económica: una máquina virtual con Docker

Si prefieres un solo servidor, el `docker-compose.yml` del repositorio funciona tal cual en una VM Linux (por ejemplo, Azure B2s).

1. Instala Docker.
2. Copia `.env` con los valores de producción: `SEED_DEMO_DATA=false`, `WEB_URL` y `API_URL` con tus dominios.
3. Pon delante un proxy inverso con HTTPS automático, por ejemplo Caddy:

```
app.vittoria.mx {
    reverse_proxy localhost:3000
}
api.vittoria.mx {
    reverse_proxy localhost:5080
}
```

En este esquema la base de datos vive en un contenedor. Programa tú los respaldos (`docker compose exec db pg_dump -U postgres vittoria > respaldo.sql`, copiado fuera del servidor) y no expongas el puerto 5432 a internet: quita `ports` del servicio `db` en producción.

# Vittoria CrossFit en UN solo contenedor: web (Next.js) + API (ASP.NET Core).
# La web escucha en $PORT y reenvía /api/* a la API, que solo escucha dentro del contenedor.
# Lo usan el VPS (deploy/vps/docker-compose.yml) y el plan gratis de Render (render.yaml).
#   docker build -t vittoria .
# El docker-compose.yml de la raíz (desarrollo) usa backend/Dockerfile y web/Dockerfile por separado.

FROM node:22-bookworm-slim AS web
WORKDIR /web
COPY web/package.json web/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY web/ ./
# El navegador llama a /api en el mismo sitio y Next lo reenvía a la API local.
ENV NEXT_PUBLIC_API_URL=/ \
    API_PROXY_TARGET=http://127.0.0.1:5080 \
    NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM mcr.microsoft.com/dotnet/sdk:9.0 AS api
WORKDIR /src
COPY backend/src/Vittoria.Api/Vittoria.Api.csproj backend/src/Vittoria.Api/
RUN dotnet restore backend/src/Vittoria.Api/Vittoria.Api.csproj
COPY database/ database/
COPY backend/ backend/
RUN dotnet publish backend/src/Vittoria.Api/Vittoria.Api.csproj -c Release -o /out --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:9.0 AS runtime
# Node (mismo Debian bookworm que la imagen de .NET) para correr la web.
COPY --from=web /usr/local/bin/node /usr/local/bin/node
WORKDIR /app
COPY --from=api /out ./api
COPY --from=web --chown=app:app /web/.next/standalone ./web
COPY --from=web --chown=app:app /web/.next/static ./web/.next/static
COPY --from=web /web/public ./web/public
COPY deploy/start.sh ./start.sh
RUN chmod +x ./start.sh && mkdir -p ./api/App_Data && chown -R app:app ./api/App_Data
USER app
# Memoria acotada para caber en 512 MB (plan gratis; el VPS la amplía en su compose).
# Archivos subidos en la base de datos: así entran en el respaldo y no dependen del disco del contenedor.
ENV ASPNETCORE_ENVIRONMENT=Production \
    App__EnableSwagger=false \
    DOTNET_gcServer=0 \
    DOTNET_GCHeapHardLimit=0xC000000 \
    NODE_ENV=production \
    NODE_OPTIONS=--max-old-space-size=160 \
    NEXT_TELEMETRY_DISABLED=1 \
    Storage__Provider=Database \
    Database__SeedDemoData=false \
    PORT=10000
EXPOSE 10000
CMD ["./start.sh"]

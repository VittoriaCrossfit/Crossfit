# API Vittoria CrossFit (ASP.NET Core 9)
# Se construye desde la RAÍZ del repositorio porque el esquema SQL (database/) se incrusta en el ensamblado:
#   docker build -f backend/Dockerfile -t vittoria-api .

FROM mcr.microsoft.com/dotnet/sdk:9.0 AS build
WORKDIR /src
COPY backend/src/Vittoria.Api/Vittoria.Api.csproj backend/src/Vittoria.Api/
RUN dotnet restore backend/src/Vittoria.Api/Vittoria.Api.csproj
COPY database/ database/
COPY backend/ backend/
RUN dotnet publish backend/src/Vittoria.Api/Vittoria.Api.csproj -c Release -o /app/publish --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:9.0 AS runtime
WORKDIR /app
COPY --from=build /app/publish .
# Carpeta para archivos subidos cuando Storage:Provider = Local (montar como volumen).
RUN mkdir -p /app/App_Data/uploads && chown -R app:app /app/App_Data
USER app
ENV ASPNETCORE_URLS=http://+:8080 \
    ASPNETCORE_ENVIRONMENT=Production
EXPOSE 8080
ENTRYPOINT ["dotnet", "Vittoria.Api.dll"]

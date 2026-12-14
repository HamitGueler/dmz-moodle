# Container für Azure Container Apps (README, Abschnitt 7). Bauen aus dem Ordner backend/:
#   docker build -t dmz-moodle-api .
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY Directory.Build.props .editorconfig ./
COPY DmzMoodle.Domain/DmzMoodle.Domain.csproj DmzMoodle.Domain/
COPY DmzMoodle.Api/DmzMoodle.Api.csproj DmzMoodle.Api/
RUN dotnet restore DmzMoodle.Api/DmzMoodle.Api.csproj
COPY DmzMoodle.Domain/ DmzMoodle.Domain/
COPY DmzMoodle.Api/ DmzMoodle.Api/
RUN dotnet publish DmzMoodle.Api/DmzMoodle.Api.csproj -c Release -o /app --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:10.0
WORKDIR /app
COPY --from=build /app .
ENV ASPNETCORE_HTTP_PORTS=8080
EXPOSE 8080
# Läuft ohne Root-Rechte (Benutzer aus dem offiziellen Image).
USER $APP_UID
ENTRYPOINT ["dotnet", "DmzMoodle.Api.dll"]

FROM node:22.19.0-alpine AS frontend
WORKDIR /build/client
COPY client/package*.json ./
RUN npm ci --ignore-scripts
COPY client/ ./
RUN npm run build

FROM mcr.microsoft.com/dotnet/sdk:10.0.405 AS backend
WORKDIR /src
COPY global.json ./
COPY server/Rosterquill/Rosterquill.csproj server/Rosterquill/
RUN dotnet restore server/Rosterquill/Rosterquill.csproj
COPY server/ server/
COPY --from=frontend /build/server/Rosterquill/wwwroot/workspace/ server/Rosterquill/wwwroot/workspace/
RUN dotnet publish server/Rosterquill/Rosterquill.csproj --no-restore -c Release -o /app

FROM mcr.microsoft.com/dotnet/aspnet:10.0.14
WORKDIR /app
COPY --from=backend /app .
USER root
RUN mkdir -p /data/keys && chown -R app:app /data
USER app
ENV ASPNETCORE_URLS=http://+:8080 Security__KeyDirectory=/data/keys
EXPOSE 8080
ENTRYPOINT ["dotnet", "Rosterquill.dll"]

# syntax=docker/dockerfile:1.7
# HomeLabUI backend (Spring Boot). Build from the backend/ directory:
#   docker build -t homelabui-backend backend

# ---- Build: compile and package the jar ----
FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /src
# Dependencies first, so they stay cached while only the sources change.
COPY pom.xml .
RUN --mount=type=cache,target=/root/.m2 mvn -B -q dependency:go-offline
COPY src ./src
RUN --mount=type=cache,target=/root/.m2 mvn -B -q -DskipTests package \
    && cp target/*.jar /src/app.jar \
    # Split the jar into layers: dependencies change far less often than the application code.
    && java -Djarmode=tools -jar /src/app.jar extract --layers --launcher --destination /src/extracted

# ---- Run: only a JRE and the application ----
FROM eclipse-temurin:21-jre-noble
LABEL org.opencontainers.image.title="HomeLabUI backend" \
      org.opencontainers.image.description="API of HomeLabUI, a dashboard for home labs" \
      org.opencontainers.image.source="https://github.com/P-Michalski/HomeLabUI" \
      org.opencontainers.image.licenses="AGPL-3.0"

# curl only serves the health check below.
RUN apt-get update \
    && apt-get install -y --no-install-recommends curl \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --system --gid 10001 homelabui \
    && useradd --system --uid 10001 --gid homelabui --home-dir /app --shell /usr/sbin/nologin homelabui

WORKDIR /app
COPY --from=build --chown=homelabui:homelabui /src/extracted/dependencies/ ./
COPY --from=build --chown=homelabui:homelabui /src/extracted/spring-boot-loader/ ./
COPY --from=build --chown=homelabui:homelabui /src/extracted/snapshot-dependencies/ ./
COPY --from=build --chown=homelabui:homelabui /src/extracted/application/ ./

USER homelabui
EXPOSE 8080

# Container-friendly JVM defaults: use up to 75% of the memory limit, nothing else needed.
ENV JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=75 -XX:+ExitOnOutOfMemoryError -Djava.security.egd=file:/dev/./urandom" \
    SPRING_DOCKER_COMPOSE_ENABLED=false \
    TZ=UTC

HEALTHCHECK --interval=30s --timeout=5s --start-period=90s --retries=5 \
    CMD curl -fsS http://127.0.0.1:8080/actuator/health || exit 1

ENTRYPOINT ["java", "org.springframework.boot.loader.launch.JarLauncher"]

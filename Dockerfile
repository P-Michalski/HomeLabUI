# HomeLabUI as one image: the Angular app, the Spring Boot API with the agent programs it hands out to hosts, and
# Caddy, which serves the app over HTTPS and forwards /api to the API inside the same container.
#   docker build -t homelabui .
#
# Build stages run on the build machine's own platform: the agent is cross-compiled, the jar and the web bundle are
# the same everywhere, so a multi-platform image compiles nothing under emulation.

# The agent for 64-bit Intel/AMD and ARM hosts; one static program each, tested first.
FROM --platform=$BUILDPLATFORM golang:1.23-alpine AS agent
WORKDIR /src
COPY agent/ .
ARG AGENT_VERSION=dev
RUN go vet ./... && go test ./... \
 && for arch in amd64 arm64; do \
      CGO_ENABLED=0 GOOS=linux GOARCH=$arch go build -trimpath -ldflags "-s -w -X main.version=$AGENT_VERSION" \
        -o /out/homelabui-agent-linux-$arch . ; \
    done \
 && echo "$AGENT_VERSION" > /out/VERSION

# The web app.
FROM --platform=$BUILDPLATFORM node:22-alpine AS web
WORKDIR /src
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ .
RUN npx ng build --configuration production

# The API. Dependencies first, so a change in the code does not download them again.
FROM --platform=$BUILDPLATFORM maven:3.10.0-eclipse-temurin-27 AS backend
WORKDIR /src
COPY backend/pom.xml .
RUN mvn -B -q dependency:go-offline
COPY backend/src ./src
RUN mvn -B -q -DskipTests package && cp target/backend-*.jar /app.jar

# Caddy for the platform of the image (a static program).
FROM caddy:2-alpine AS caddy

FROM eclipse-temurin:21-jre
# The release this image is (1.2.3), shown in the app and compared with the newest release.
ARG APP_VERSION=dev
ENV APP_VERSION=$APP_VERSION

# The official image gives Caddy the right to listen on ports 80 and 443 without root (a file capability, which
# COPY keeps), so it runs as the unprivileged user like the API.
COPY --from=caddy /usr/bin/caddy /usr/bin/caddy
RUN groupadd --system homelabui && useradd --system --gid homelabui --home /app homelabui \
 && mkdir -p /data /config /etc/caddy \
 && chown homelabui:homelabui /data /config /etc/caddy

WORKDIR /app
COPY --from=backend /app.jar app.jar
COPY --from=agent /out/ /app/agent/
COPY --from=web /src/dist/frontend/browser /srv
COPY docker/Caddyfile /etc/caddy/Caddyfile
COPY --chmod=755 docker/entrypoint.sh /usr/local/bin/homelabui-entrypoint

# The API listens only inside the container; people and agents reach it through Caddy. Agents get the root
# certificate of Caddy's own authority from AGENT_CA, to trust HomeLabUI's certificate. The Java heap leaves room in
# the container's memory limit for threads, native memory and Caddy.
ENV XDG_CONFIG_HOME=/config \
    XDG_DATA_HOME=/data \
    SERVER_ADDRESS=127.0.0.1 \
    SERVER_PORT=8080 \
    AGENT_CA=/data/caddy/pki/authorities/local/root.crt \
    JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=65 -XX:+ExitOnOutOfMemoryError"

# Certificates (keep them, or browsers see a new authority) and Caddy's own settings.
VOLUME ["/data", "/config"]
EXPOSE 80 443
# Healthy only when Caddy answers and Spring Boot says so (database reachable, migrations done).
HEALTHCHECK --interval=30s --timeout=5s --start-period=120s --retries=3 \
  CMD bash -c 'exec 3<>/dev/tcp/127.0.0.1/8081 && printf "GET /healthz HTTP/1.0\r\n\r\n" >&3 && grep -q "^ok" <&3 \
            && exec 4<>/dev/tcp/127.0.0.1/8080 && printf "GET /actuator/health HTTP/1.0\r\nHost: localhost\r\n\r\n" >&4 && grep -q "\"UP\"" <&4' || exit 1
ENTRYPOINT ["homelabui-entrypoint"]

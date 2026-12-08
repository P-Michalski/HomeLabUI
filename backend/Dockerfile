# The backend, with the agent programs it hands out to hosts. Build from the repository root:
#   docker build -f backend/Dockerfile .

# The agent for 64-bit Intel/AMD and ARM hosts; one static program each, tested first.
# Build stages run on the build machine's own platform: the agent is cross-compiled and the jar runs anywhere,
# so a multi-platform image does not compile under emulation.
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

FROM --platform=$BUILDPLATFORM maven:3.10.0-eclipse-temurin-27 AS build
WORKDIR /src
# Dependencies first, so a change in the code does not download them again.
COPY backend/pom.xml .
RUN mvn -B -q dependency:go-offline
COPY backend/src ./src
RUN mvn -B -q -DskipTests package && cp target/backend-*.jar /app.jar

FROM eclipse-temurin:21-jre
# The release this image is (1.2.3), shown in the app and compared with the newest release.
ARG APP_VERSION=dev
ENV APP_VERSION=$APP_VERSION
RUN groupadd --system homelabui && useradd --system --gid homelabui --home /app homelabui
WORKDIR /app
COPY --from=build /app.jar app.jar
COPY --from=agent /out/ /app/agent/
USER homelabui
EXPOSE 8080
# Leave room in the container's memory limit for threads and native memory.
ENV JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=70 -XX:+ExitOnOutOfMemoryError"
# Healthy only when Spring Boot says so (database reachable, migrations done), not merely when the port is open.
HEALTHCHECK --interval=30s --timeout=5s --start-period=120s --retries=3 \
  CMD bash -c 'exec 3<>/dev/tcp/127.0.0.1/8080 && printf "GET /actuator/health HTTP/1.0\r\nHost: localhost\r\n\r\n" >&3 && grep -q "\"UP\"" <&3' || exit 1
ENTRYPOINT ["java", "-jar", "/app/app.jar"]

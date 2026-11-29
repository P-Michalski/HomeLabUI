# The backend: built with Maven, run on a Java runtime without the build tools.
FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /src
# Dependencies first, so a change in the code does not download them again.
COPY pom.xml .
RUN mvn -B -q dependency:go-offline
COPY src ./src
RUN mvn -B -q -DskipTests package && cp target/backend-*.jar /app.jar

FROM eclipse-temurin:21-jre
RUN groupadd --system homelabui && useradd --system --gid homelabui --home /app homelabui
WORKDIR /app
COPY --from=build /app.jar app.jar
USER homelabui
EXPOSE 8080
# Leave room in the container's memory limit for threads and native memory.
ENV JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=70 -XX:+ExitOnOutOfMemoryError"
HEALTHCHECK --interval=30s --timeout=5s --start-period=120s --retries=3 \
  CMD bash -c '</dev/tcp/127.0.0.1/8080' || exit 1
ENTRYPOINT ["java", "-jar", "/app/app.jar"]

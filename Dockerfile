# =========================
# BUILD STAGE
# =========================

FROM eclipse-temurin:17-jdk-jammy AS builder

WORKDIR /build

COPY gradlew .
COPY gradle gradle
COPY build.gradle.kts .
COPY settings.gradle.kts .

RUN chmod +x gradlew

COPY src src

RUN ./gradlew clean bootJar --no-daemon


# =========================
# RUNTIME STAGE
# =========================

FROM eclipse-temurin:17-jre-jammy

WORKDIR /app

RUN mkdir -p /app/data

COPY --from=builder /build/build/libs/*.jar app.jar

EXPOSE 8080

ENV JAVA_OPTS="-XX:+UseSerialGC -Xms128m -Xmx512m"

ENTRYPOINT ["sh", "-c", "java $JAVA_OPTS -jar app.jar"]
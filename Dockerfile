# =========================
# BUILD STAGE
# =========================

FROM gradle:8.14.5-jdk17-jammy AS builder

WORKDIR /build

COPY build.gradle.kts settings.gradle.kts checkstyle.xml ./
RUN gradle dependencies --no-daemon

COPY src src

RUN gradle clean bootJar --no-daemon


# =========================
# RUNTIME STAGE
# =========================

FROM eclipse-temurin:17-jre-jammy

RUN apt-get update \
    && apt-get install -y --no-install-recommends tesseract-ocr tesseract-ocr-eng \
    && rm -rf /var/lib/apt/lists/*

RUN groupadd -g 10001 appgroup && useradd -u 10001 -g appgroup -m -s /bin/sh appuser

WORKDIR /app

RUN mkdir -p /app/data && chown -R appuser:appgroup /app

COPY --from=builder /build/build/libs/*.jar app.jar

USER appuser

EXPOSE 8080

ENV JAVA_OPTS="-XX:+UseSerialGC -Xms128m -Xmx512m"

ENTRYPOINT ["sh", "-c", "java $JAVA_OPTS -jar app.jar"]

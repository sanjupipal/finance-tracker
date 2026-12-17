# Worker Service Dockerfile

# Build stage
FROM gradle:8.14.5-jdk17-jammy AS builder

WORKDIR /build

COPY build.gradle.kts settings.gradle.kts checkstyle.xml ./
RUN gradle dependencies --no-daemon

COPY src src

# Build worker JAR
RUN gradle clean bootJar --no-daemon

# Runtime stage
FROM eclipse-temurin:17-jre-jammy

# Install Tesseract OCR
RUN apt-get update && apt-get install -y --no-install-recommends tesseract-ocr tesseract-ocr-eng \
    && rm -rf /var/lib/apt/lists/*

# Create non-root user
RUN groupadd -g 10001 appgroup && useradd -u 10001 -g appgroup -m -s /bin/sh appuser

WORKDIR /app

# Copy JAR from builder
COPY --from=builder /build/build/libs/*.jar app.jar

# Set up non-root user
RUN groupadd -g 10001 appgroup && useradd -u 10001 -g appgroup -m -s /bin/sh appuser

USER appuser

# Expose port for health checks (optional)
EXPOSE 8080

# Health check for worker (simple HTTP endpoint)
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD wget -q -O /dev/null http://localhost:8080/health || exit 1

# Entry point
ENV JAVA_OPTS="-XX:+UseSerialGC -Xms128m -Xmx512m"
ENTRYPOINT ["sh", "-c", "java $JAVA_OPTS -jar app.jar"]
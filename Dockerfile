# Frontend stage: builds the React bundle. The packages are installed before the source is copied in,
# so Docker reuses them until package.json or package-lock.json changes.
FROM node:22-slim AS frontend
WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm install --no-audit --no-fund

COPY tsconfig.json webpack.config.js ./
COPY src/main/js ./src/main/js
RUN npx webpack

# Build stage: packages the jar around the finished bundle, so Maven's own Node, npm and webpack steps are skipped.
FROM maven:3.9-eclipse-temurin-17 AS build
WORKDIR /app

COPY pom.xml .
RUN mvn -B dependency:go-offline

COPY src/main ./src/main
COPY --from=frontend /app/src/main/resources/static/built ./src/main/resources/static/built
RUN mvn -B -DskipTests -Dskip.installnodenpm -Dskip.npm -Dskip.webpack package

# Run stage: just a JRE and the jar, with the database embedded (H2, stored in /data).
FROM eclipse-temurin:17-jre
WORKDIR /app
RUN useradd --system expensetracker && mkdir /data && chown expensetracker /data
COPY --from=build /app/target/expensetracker-0.0.1-SNAPSHOT.jar app.jar
USER expensetracker

# Never "dev": that profile sets ddl-auto=create and loads sample data, which wipes the database.
ENV SPRING_PROFILES_ACTIVE=prod,embedded
ENV EXPENSE_DATA_DIR=/data
# Keeps the database outside the container, so it survives rebuilds even when no volume is named.
VOLUME /data
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "app.jar"]

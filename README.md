# QueueDesk monorepo scaffold

QueueDesk is a single-origin Angular and Spring Boot scaffold for local-LAN on-premises use. This step contains no queue business logic.

## Technology

- Angular 21.2, standalone components, strict TypeScript
- Tailwind CSS 4.2
- Java 21
- Spring Boot 4.1.4
- Maven Wrapper
- PostgreSQL 16
- Docker Compose

## Repository layout

- `frontend/` Angular SPA and browser tests
- `backend/` Spring Boot API and Maven tests
- `db/init/` plain PostgreSQL initialization SQL
- `compose.yaml` packaged application and database services

## Local prerequisites

- Node.js 24 and npm 11
- JDK 21
- Docker Desktop or Docker Engine with Compose

## Development

1. Copy environment placeholders:

    ```sh
    cp .env.example .env
    ```

2. Start PostgreSQL:

    ```sh
    docker compose up -d postgres
    ```

3. Start the backend:

    ```sh
    DB_URL=jdbc:postgresql://localhost:5432/queuedesk DB_USERNAME=queuedesk DB_PASSWORD=change-me-local ./backend/mvnw -f backend/pom.xml spring-boot:run
    ```

4. Start Angular with the `/api` proxy:

    ```sh
    cd frontend && npm ci && npm start
    ```

## Verification

```sh
cd frontend
npm test -- --watch=false
npm run build
cd ../backend
./mvnw test
./mvnw verify
cd ..
docker compose config
```

## Packaged deployment

```sh
docker compose up --build -d
docker compose ps
docker compose logs --tail=100
```

Open `http://localhost:8080` on the host. From another LAN browser, use the host's reserved local IP, for example `http://192.168.1.50:8080`, if the LAN firewall permits the port.

Stop containers without deleting data:

```sh
docker compose down
```

A reset that removes the named volume is destructive and is not a normal restart:

```sh
docker compose down -v
```

## Database initialization

The official PostgreSQL image runs `db/init/*.sql` only for a fresh named volume. Ordinary restarts retain `queuedesk-postgres`. Existing databases must receive changed SQL explicitly; there is no migration framework or automatic Hibernate schema mutation.

## Health contract

`GET /api/health` returns HTTP 200 with `{"status":"UP","database":"UP"}` when a lightweight PostgreSQL query succeeds. It returns HTTP 503 with `{"status":"DOWN","database":"DOWN"}` if the database is unavailable. No credentials or database details are returned.

## Offline runtime

Runtime assets are bundled locally in the application image. First-time dependency and image acquisition requires internet; cache the resulting images and build artifacts before an offline LAN installation.

## MVP configuration

The application uses `Asia/Colombo` for the business date and resets the public ticket sequence at local midnight. A new database seeds Counter 1 and Counter 2 exactly once.

Before deployment, set:

- `ADMIN_PASSWORD_HASH` to a BCrypt hash, not a plaintext password
- `OPERATOR_SECRET` to a deployment-specific shared operator secret
- `POSTGRES_PASSWORD` and matching `DB_PASSWORD` to deployment-safe credentials
- `RECEIPT_SECONDS` to adjust kiosk receipt timeout (default 60)

The current development Compose defaults are not secure production credentials. Use HTTPS for real operator/admin traffic and phone-data protection. HTTP is intended only for trusted-LAN development.

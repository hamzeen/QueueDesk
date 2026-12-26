# QueueDesk

QueueDesk is a queue management app for local networks. Spring Boot serves the Angular UI and the API on the same port.

## Technology

- Angular 21.2, standalone components, strict TypeScript
- Tailwind CSS 4.2
- Java 21
- Spring Boot 4.1.4
- Maven Wrapper
- PostgreSQL 16
- Docker Compose

## Running the app

### First start after cloning

Install Node.js 24, npm 11, JDK 21 and Docker with Compose. Start Docker, then run these commands one at a time from the repository root.

```sh
cp -n .env.example .env
# For staff access, set ADMIN_PASSWORD_HASH and OPERATOR_SECRET in .env now.

npm --prefix frontend run build:fresh
cp -R frontend/dist/frontend/browser/. backend/src/main/resources/static/
./backend/mvnw -f backend/pom.xml -DskipTests package
docker compose up -d --build
```

- **Backend and Angular UI** — [http://localhost:8080](http://localhost:8080)
- **Database** (Docker network only) — `jdbc:postgresql://postgres:5432/queuedesk`
- **LAN** — use the host’s IP, e.g. `http://192.168.1.50:8080`

Spring Boot serves Angular from the JAR’s `static/` folder.

### Restart

```sh
docker compose up -d
```

For a clean rebuild, repeat the first-start steps from `npm --prefix frontend run build:fresh`. For a routine rebuild with dependencies installed, use `npm --prefix frontend run build` instead, then continue from the copy step.

View logs with `docker compose logs --tail=100`. Stop with `docker compose down` to keep the data.

### Local frontend development — Angular live reload

Keep Spring Boot running on port 8080. In a second terminal, start Angular from the repository root.

```sh
npm --prefix frontend start
```

Open [http://localhost:4200/display/1](http://localhost:4200/display/1). Edit any frontend source file and save it. Angular reloads the page automatically.

*The Angular dev server forwards `/api` requests to Spring Boot on port 8080.*

## Repository layout

- `frontend/` Angular SPA and browser tests
- `backend/` Spring Boot API and Maven tests
- `db/init/` plain PostgreSQL initialization SQL
- `compose.yaml` packaged application and database services

## Database initialization

**Reset only:** `docker compose down -v` deletes the database volume and all queue data.

The official PostgreSQL image runs `db/init/*.sql` only for a fresh named volume. Ordinary restarts retain `queuedesk-postgres`. Existing databases must receive changed SQL explicitly; there is no migration framework or automatic Hibernate schema mutation.

## Health contract

`GET /api/health` returns HTTP 200 with `{"status":"UP","database":"UP"}` when a lightweight PostgreSQL query succeeds. It returns HTTP 503 with `{"status":"DOWN","database":"DOWN"}` if the database is unavailable. No credentials or database details are returned.

## Verification (optional)

```sh
npm --prefix frontend test -- --watch=false
npm --prefix frontend run build
./backend/mvnw -f backend/pom.xml verify
docker compose config --quiet
```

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

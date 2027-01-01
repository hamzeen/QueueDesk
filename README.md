# QueueDesk

QueueDesk is a queue management app for local networks. Spring Boot serves the Angular UI and the API on the same port.

## Screens

### Admin Dashboard

![Admin Dashboard](./screens/admin.jpg)

### Counter Operator

![Counter Operator](./screens/counter-admin.jpg)

### Counter Display

![Counter Display](./screens/counter-display.jpg)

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

_The Angular dev server forwards `/api` requests to Spring Boot on port 8080._

## Repository layout

- `frontend/` Angular SPA and browser tests
- `backend/` Spring Boot API and Maven tests
- `db/init/` plain PostgreSQL initialization SQL
- `compose.yaml` packaged application and database services

## Database initialization

**Reset only:** `docker compose down -v` deletes the database volume and all queue data.

The official PostgreSQL image runs `db/init/*.sql` only for a fresh named volume. Ordinary restarts retain `queuedesk-postgres`. Existing databases must receive changed SQL explicitly; there is no migration framework or automatic Hibernate schema mutation.

### Upgrading existing queues

Back up the database and pause the application before upgrading. Apply `db/init/004-queue-categories.sql` to the existing PostgreSQL database and then `db/init/005-retire-counters.sql` before starting the updated application. With Compose, run the following from the repository root.

```sh
docker compose exec -T postgres sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < db/init/004-queue-categories.sql
docker compose exec -T postgres sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < db/init/005-retire-counters.sql
```

The transaction assigns existing tickets and counters to General. It takes exclusive table locks while adding columns and validating foreign keys. Allow time for index creation and validation on larger ticket histories. If the migration fails, PostgreSQL rolls the transaction back. To roll back after enabling multiple services, restore the pre-upgrade backup together with the matching application version.

For a database already running 004, apply just 005. It adds a nullable retirement timestamp and replaces the global counter name index with a unique index for non-retired counters. Schedule a quiet period for the table lock and index build. Deleted counters disappear from operations, but ticket history still references the original ID. Reusing a name creates a new counter with a different URL. After names have been reused, restoring the matching pre-upgrade database and build together is the safe rollback.

The admin **Actions → Delete counter** command (`DELETE /api/admin/counters/{id}`) requires confirmation. The server rejects a busy counter, the final configured counter (open or closed), and the last counter assigned to a service with outstanding or reinstatable tickets. Queue changes reach connected browsers through `/api/queue/events`.

## UI Verification

```js
cd frontend
npm run verify:ui
```

## Health contract

`GET /api/health` returns HTTP 200 with `{"status":"UP","database":"UP"}` when a lightweight PostgreSQL query succeeds. It returns HTTP 503 with `{"status":"DOWN","database":"DOWN"}` if the database is unavailable. No credentials or database details are returned.

## Verification (optional)

```sh
npm --prefix frontend test -- --watch=false
npm --prefix frontend run build
./backend/mvnw -f backend/pom.xml verify
docker compose config --quiet
```

The category integration tests use a disposable PostgreSQL 16 instance. Set `QUEUE_TEST_URL` to its JDBC URL (for example, `jdbc:postgresql://127.0.0.1:55432/postgres`) before running Maven verification. The tests use the local test instance's `postgres` role with trust authentication on loopback, create a unique schema per test and remove it afterward. They are skipped when this variable is absent.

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

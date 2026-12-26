# QueueDesk — Specification 01: Project Scaffold

**Status:** Ready for implementation review  
**Delivery strategy:** Two-step AI-native SDLC  
**Scope of this document:** Step 1 — establish the technical foundation. No queue business logic.

## 1. Objective

Create a clean, runnable monorepo for a single-queue, multi-counter management system intended for offline, on-premises deployment over a local area network (LAN).

The scaffold must establish the application structure, local development workflow, database initialization, frontend-to-backend connectivity, and deployment packaging. It must be easy for the AI-native SDLC harness to extend in Step 2 without redesigning the foundation.

A successful scaffold is not a functional queue management system yet.

## 2. Scope and constraints

### In scope

- Monorepo with dedicated `frontend/`, `backend/`, and `db/` directories.
- Angular frontend with standalone components, strict TypeScript, Signals where appropriate, and Tailwind CSS.
- Spring Boot backend using Java 21 as the proposed baseline, REST endpoints, and PostgreSQL connectivity.
- PostgreSQL initialization through plain SQL DDL.
- Docker Compose configuration and persistent database storage.
- A minimal, accessible, responsive application shell and placeholder routes.
- A working frontend-to-backend connectivity check and database health check.
- Basic automated tests and documented commands.
- Offline runtime: no externally hosted assets, telemetry, services or runtime internet dependencies.

### Out of scope for Step 1

- Ticket issuance, validation, lifecycle, queue ordering and concurrency logic.
- Counter configuration and service operations.
- Reinstatement and no-show cancellation.
- Customer-facing display behaviour and live queue snapshots.
- Admin password validation, login/session management and authorization implementation.
- Full UI designs or implementation of the operational screens.
- Ticket, counter, queue and customer schemas pending Step 2's domain specification.
- Real-time queue event publishing and subscriptions.
- User registration, identity management, account tables, password database tables.
- Flyway, Liquibase, and other database migration tools.
- SMS, OTP, thermal printing, data cleanup and retention jobs.
- Multiple independent queues, public central display, cloud hosting, microservices, Redis and message brokers.

## 3. Architecture

### Runtime topology

```
 LAN clients: browsers on kiosk / staff / display / admin devices
                            |
                       HTTP(S)
                            |
         Central host: one deployment / Docker Compose
                +------------------------+
                | Angular static assets  |
                | Spring Boot API        |
                +------------------------+
                            |
                         JDBC
                            |
                +------------------------+
                | PostgreSQL             |
                | Persistent data volume |
                +------------------------+
```

The backend is the authoritative source for operational state. Clients must never connect directly to PostgreSQL.

The frontend and API should be available through a single origin in packaged deployment. For development, configure the Angular development proxy for relative `/api` requests to avoid unnecessary CORS configuration.

A dedicated physical server is not required; the central host can be an existing counter workstation. Each counter can use two monitors and two browser windows connected to the same centrally hosted application.

### Architecture decisions

| ID | Decision |
|---|---|
| ARCH-01 | Modular monolith: one Angular SPA and one Spring Boot application. |
| ARCH-02 | One PostgreSQL instance; a persistent named volume for containerized deployment. |
| ARCH-03 | REST for client commands and initial retrieval; SSE for backend-to-client queue snapshots in Step 2. |
| ARCH-04 | On-premises deployment, browser clients over LAN, no cloud requirement. |
| ARCH-05 | Backend owns validation, transactions, authorization and time calculations in Step 2. |
| ARCH-06 | Full operational snapshots, excluding personal information from public clients; no polling for routine queue updates in Step 2. |
| ARCH-07 | No migration framework: source-controlled SQL scripts managed directly. |
| ARCH-08 | Prefer the simplest maintainable implementation; no unnecessary abstractions/frameworks. |

## 4. Monorepo layout

The following is the intended structure. The harness may adjust generated framework-specific filenames without altering module boundaries.

```text
queuedesk/
├── README.md
├── .gitignore
├── .env.example
├── compose.yaml
├── specs/
│   └── 01-scaffold.md
├── frontend/
│   ├── package.json
│   ├── package-lock.json
│   ├── angular.json
│   ├── tsconfig.json
│   ├── proxy.conf.json
│   ├── Dockerfile
│   └── src/
│       ├── app/
│       │   ├── app.config.ts
│       │   ├── app.routes.ts
│       │   ├── core/
│       │   │   └── api/
│       │   ├── shared/
│       │   └── features/
│       │       ├── kiosk/
│       │       ├── counter/
│       │       ├── display/
│       │       └── admin/
│       ├── styles.css
│       └── main.ts
├── backend/
│   ├── pom.xml
│   ├── mvnw
│   ├── mvnw.cmd
│   ├── .mvn/
│   ├── Dockerfile
│   └── src/
│       ├── main/
│       │   ├── java/…/queuedesk/
│       │   │   ├── QueueDeskApplication.java
│       │   │   └── health/
│       │   └── resources/
│       │       └── application.yaml
│       └── test/
└── db/
    ├── README.md
    └── init/
        └── 001-schema.sql
```

- Root contains orchestration, environment examples and project documentation.
- `frontend/` is independently buildable and testable using npm.
- `backend/` is independently buildable and testable using Maven Wrapper.
- `db/` owns SQL DDL, initialization instructions, and any necessary PostgreSQL configuration.
- Add `db/conf/` only when database configuration files are actually needed.
- Keep any existing harness files and skills intact. Do not replace or redesign the harness.
- Do not add a monorepo management framework solely for managing three directories.

## 5. Frontend scaffold requirements

| ID | Requirement |
|---|---|
| FE-01 | Bootstrap an Angular application with standalone APIs and strict TypeScript. |
| FE-02 | Configure Tailwind CSS and establish a small set of reusable design tokens. |
| FE-03 | Configure lazy-loaded feature routes for the four planned screens. |
| FE-04 | Provide a typed API service for the health endpoint using Angular HttpClient. |
| FE-05 | Use relative API URLs. No hardcoded production IP address. |
| FE-06 | Display a loading, connected or unavailable state for the initial health request. Do not continuously poll. |
| FE-07 | Provide page landmarks, meaningful document titles, keyboard access, visible focus and responsive layouts. |
| FE-08 | Configure a production build with bundled/local assets only. Avoid remote fonts, scripts and icons at runtime. |

### Route map

| Route | Planned screen |
|---|---|
| `/` | Redirect to `/kiosk`. |
| `/kiosk` | Ticket kiosk. |
| `/counter/:id` | Staff-facing counter terminal. |
| `/display/:id` | Read-only customer-facing counter display. |
| `/admin` | Administration, protected in Step 2. |
| Unmatched URL | Accessible not-found page. |

For Step 1, each route may show a clearly labelled placeholder only; the counter routes must display the supplied route ID. Do not create fake ticket records or suggest that queue operations are functional. Ensure direct navigation and browser refresh work in packaged deployment.

The unprotected admin placeholder must contain no sensitive data or functional administrative operations; actual admin APIs must not be exposed until backend authorization is implemented.

### UI foundations

- Product working name: QueueDesk.
- Clean blue-and-white interface for kiosk, staff and administration; high-contrast dark navy customer display.
- Consistent spacing, typography, controls and status design.
- Readable text and ticket numbers, accessible contrast, targets suitable for touch.
- Use system fonts or bundled local fonts; no CDN dependency.
- Test at mobile (320–375px), tablet and desktop widths. No clipped content or unintended horizontal overflow.
- A permanent navigation bar on customer-facing kiosk or counter display is not required; those screens are intended to operate independently. Navigation links may be used only as scaffold/development affordances.

## 6. Backend scaffold requirements

| ID | Requirement |
|---|---|
| BE-01 | Create a Spring Boot Java application using Maven Wrapper. Use a stable Angular-compatible HTTP/API architecture; choose mutually compatible supported versions and record them in README. |
| BE-02 | Include Spring Web, PostgreSQL JDBC, JDBC/Data JPA support as needed for connectivity, and test dependencies. |
| BE-03 | Externalize database connection settings and port through environment variables. |
| BE-04 | Provide an application/database health endpoint. |
| BE-05 | Use a minimal feature-oriented package structure. Do not add empty layers or domain services solely for anticipated requirements. |
| BE-06 | Never log database credentials, secrets or raw personal information. |
| BE-07 | Provide a documented extension point for REST, transactional commands and SSE, without implementing queue business logic or introducing a message broker. |

### Proposed scaffold API contract

```http
GET /api/health
```

Healthy application and reachable database:

```json
{
  "status": "UP",
  "database": "UP"
}
```

Status: HTTP 200.

Database unavailable:

```json
{
  "status": "DOWN",
  "database": "DOWN"
}
```

Status: HTTP 503. Do not expose stack traces, connection strings, credentials or internal database details.

The endpoint should perform a lightweight real database connectivity check (e.g. a simple query). The frontend must treat network or unexpected server errors as unavailable. No queue API, placeholder SSE stream or false operational functionality is required.

## 7. Database requirements

| ID | Requirement |
|---|---|
| DB-01 | PostgreSQL runs centrally, with persistent storage. |
| DB-02 | Plain source-controlled SQL DDL under `db/init/`. |
| DB-03 | Initialize database schema using the official image's initialization script directory or documented manual SQL execution. |
| DB-04 | Do not install Flyway, Liquibase or any migration tool. |
| DB-05 | Do not let Hibernate automatically create, update or destroy the schema. Set DDL automation to none (and consider validation once Step 2 entities exist). |
| DB-06 | Stage 1 creates only an application schema (e.g. `queuedesk`). Do not create business tables ahead of Step 2. |
| DB-07 | Store credentials in deployment configuration, not committed source code. |

Example initial SQL:

```sql
CREATE SCHEMA IF NOT EXISTS queuedesk;
```

The database name, user and password should be configurable. Configure the backend schema/search path explicitly when introducing business tables.

### Plain SQL operational workflow

- Mount `db/init/` read-only into `/docker-entrypoint-initdb.d/`.
- Initialization scripts execute when the persistent data directory is first created, not every time an existing container restarts.
- Step 2 will extend the SQL DDL with actual tables, constraints and indexes.
- For an existing development database, document how to apply changed SQL explicitly; never silently delete a volume to apply DDL.
- Version-controlled SQL changes and explicit manual application are sufficient for the MVP. Do not automate migrations through a new framework.
- Database reset commands must be labelled destructive and never be the default restart operation.

## 8. Local development and deployment

### Developer experience

Provide documented commands to:

1. Install frontend dependencies (`npm ci` after a lockfile exists).
2. Start the database using Compose.
3. Run backend development server using Maven Wrapper.
4. Start the Angular development server with API proxy.
5. Execute frontend and backend tests.
6. Build and run the complete application through Docker Compose.

### Packaged deployment

- `compose.yaml` defines the application and database services (and a separate frontend container if needed by the chosen packaging approach).
- Serve the Angular production build and API through a single LAN origin. A reverse proxy or Spring Boot static hosting are acceptable; favor the simpler selected approach.
- Use a named PostgreSQL volume across ordinary container restarts.
- Configure a database health check and application startup sequencing. Support transient database unavailability gracefully.
- Publish only the application port for production LAN access. Avoid exposing PostgreSQL on the LAN.
- Use `.env.example` for safe placeholders and document how to create real local configuration.
- Document how to access the deployment from a second browser/device on the LAN using the host's reserved local IP and configured port.

Example expected workflow (choose and document exact service names):

```sh
docker compose up --build -d
docker compose ps
docker compose logs
docker compose down
```

### Offline requirement

The built application must work with no internet connection, provided the local server and LAN remain available. A first-time build or dependency/image download may require internet access; do not confuse this with offline runtime. Document how to build and cache required images/artifacts before installing at an offline site. The production packaging must not pull or fetch dependencies during ordinary runtime.

## 9. Acceptance criteria

| ID | Scenario | Given / When / Then |
|---|---|---|
| AC-01 | Repository structure | Given a checkout, when inspected, then frontend, backend and db are separate modules at the root. |
| AC-02 | Frontend build | Given installed dependencies, when the production build is executed, then it succeeds with strict TypeScript settings and no unresolved imports. |
| AC-03 | Backend build | Given the configured JDK, when Maven verification is executed, then the application builds and tests pass. |
| AC-04 | Database bootstrap | Given a fresh database volume, when Compose starts PostgreSQL, then the initialization SQL creates the application schema. |
| AC-05 | Real connectivity | Given the application and PostgreSQL are running, when GET /api/health is requested, then it returns HTTP 200 and UP for both statuses. |
| AC-06 | Failure feedback | Given PostgreSQL is unreachable while the application remains running, when health is requested, then the backend returns HTTP 503 without sensitive details and frontend indicates unavailable. |
| AC-07 | Direct navigation | Given the application, when each of the four routes is opened or refreshed directly, then the matching labelled placeholder loads. |
| AC-08 | Responsive shell | Given narrow and wide viewports, when the placeholders render, then content is readable, keyboard reachable and does not overflow horizontally. |
| AC-09 | No migrations | Given the dependency manifests and configuration, when reviewed, then there is no Flyway or Liquibase and no automatic Hibernate schema mutation. |
| AC-10 | Persistence | Given an initialized database, when containers are stopped and restarted normally, then the named volume and schema remain present. |
| AC-11 | Offline runtime | Given images and artifacts have been built locally, when internet access is removed but LAN remains available, then the app loads, routes work and health reaches the database without external calls. |
| AC-12 | LAN access | Given the application is running and LAN/firewall permits its port, when another client connects to the host address, then it loads the same app. |
| AC-13 | Documentation | Given a new developer, when following README, then scaffold startup, test, build, DB initialization and shutdown are reproducible. |
| AC-14 | Scope | Given the completed scaffold, when reviewing changes, then no ticket logic, authentication tables, SMS integrations, cleanup jobs or unrelated features have been introduced. |

## 10. Verification gates for the AI-native SDLC harness

Apply the existing `aidlc-feature` workflow and its scope-control and verification gates. Do not bypass approval steps.

### Gate 1 — Requirements and implementation plan

- Confirm the scope and proposed technical defaults against this specification.
- Identify exact versions, commands, files to create and any conflicts with an existing repository.
- Confirm packaging approach and prerequisites.
- Obtain required approval before editing.

### Gate 2 — Implementation

- Establish monorepo and module manifests.
- Configure plain SQL, environment variables and Compose.
- Implement the health contract and its tests.
- Establish Angular routes, UI foundations and health service with tests.
- Document startup and verification.
- Use the harness TDD workflow where applicable. Write failing tests first for new observable behaviours.

### Gate 3 — Verification

Run the actual project commands, not just describe them:

- Frontend lint, test and production build (configure the lint command if needed).
- Maven test/verify.
- Compose configuration validation.
- Fresh database bootstrap and health check.
- Route navigation and responsive checks, including direct refresh.
- Ordinary restart and persistence check.
- Offline-runtime/LAN smoke test where the environment permits.

If Docker, a second LAN client or browser tooling is unavailable in the execution environment, report the exact unverified criteria and commands for the operator. Do not mark them passed by inference.

### Gate 4 — Completion

- Map every acceptance criterion to evidence or an explicit verification gap.
- Report files created, commands executed, failures, assumptions and outstanding decisions.
- Do not claim the scaffold is complete until required checks pass or the user explicitly accepts remaining gaps.
- Stop at the scaffold boundary and wait for approval before beginning Step 2.
- Preserve manual approval of scope expansion and document unrelated technical debt separately.

## 11. Step 2 handoff (not authorization to implement)

The next specification will fully define:

- Single shared FIFO queue and dynamically configured counters.
- Ticket kiosk mobile-number collection, duplicate prevention, manual verification and ticket receipt.
- WAITING, CALLED, SERVING, COMPLETED and CANCELLED states.
- No-show cancellation, today's reinstatable tickets and 30-minute eligibility.
- Admin counter management, counter closed behaviour and secret-based access without registration or password storage in the database.
- Customer-facing per-counter displays and full-state SSE synchronization.
- Transactional correctness, API authorization, restart recovery and UI acceptance criteria.

The full Step 2 business rules will be written and reviewed separately. Do not infer or implement them from this summary.

### Decisions reserved for Step 2

- Confirm reinstatement ordering (prototype placed reinstated tickets at the front).
- Confirm daily reset and treatment of unfinished tickets at end of day.
- Confirm operator access-control mechanism and protection of customer phone numbers.
- Confirm phone normalization, assisted-ticket exceptions and kiosk inactivity timeout.
- Define role-specific SSE payloads and authentication, exact transition conflicts, database constraints, API contracts and tests.

Three-day historical retention with an 11 PM cleanup job and SMS ticket delivery remain post-MVP. No OTP or printer integration is required.

## 12. Proposed technical defaults requiring review

- Java 21, a stable Spring Boot version compatible with it, and a stable Angular version appropriate for the selected environment.
- npm and Maven Wrapper; Docker Compose for local deployment.
- PostgreSQL schema named `queuedesk`.
- Health API shape and placeholder route handling as above.
- Single-origin packaging, with selection of backend static hosting or a minimal reverse proxy during planning.

These are scaffold implementation proposals, not newly agreed business rules.

### Suggested harness invocation

Copy this document to `specs/01-scaffold.md`, then instruct the harness:

> Use the aidlc-feature skill to implement specs/01-scaffold.md. First analyze requirements, present a bounded implementation plan, identify assumptions and request approval according to the harness workflow. Implement only Step 1, verify each acceptance criterion with evidence, and stop before domain/business logic.


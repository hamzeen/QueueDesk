# QueueDesk — Specification 02: Business Logic & Functional UI

**Version:** 1.0 — implementation review  
**Prerequisite:** Specification 01 scaffold implemented and verified.  
**Target:** Fully functional, offline-first MVP for one shared service queue and a configurable number of counters.

## 1. Instructions for the implementation harness

Use the existing `aidlc-feature` skill, TDD skill, defect-resolution workflow, agents, instructions and approval gates. Read `specs/01-scaffold.md`, the repository instructions and the current code before proposing changes.

1. Verify the scaffold baseline; do not assume it passed just because files exist.
2. Analyze this specification, identify conflicting assumptions, and present an implementation plan for approval.
3. Review the explicit proposed decisions in section 3 with the product owner before implementing affected behaviour. Do not silently convert these into agreed requirements.
4. Implement only this MVP scope. Divide work into small independently testable vertical slices, preserving the existing architecture and module boundaries.
5. Apply TDD where appropriate, especially to state transitions, concurrency, authorization, eligibility and UI states. Test failures must be investigated, not removed to obtain green builds.
6. Validate each acceptance criterion with actual evidence, report any gaps, and stop for review. Do not introduce post-MVP capabilities or redefine the harness.

The specification is the source of truth for behaviour; the harness may choose specific implementation details consistent with it. A clean UI without real persistence and synchronization does not constitute completion.

## 2. Agreed product scope

QueueDesk suits a small post office or similar service location with 2–3 service counters initially, expandable without redeployment. Customers obtain a number at a self-service ticket kiosk, then wait for their number to appear on a counter's customer-facing screen.

- One shared queue. All enabled counters draw from it; no separate queues by service type.
- Four responsive screens: kiosk, staff terminal, customer-facing counter display, admin.
- No central public display. Each counter has its own display, under staff control through server-side operations.
- One LAN-hosted web app, centralized backend and PostgreSQL database. No internet connection required at runtime.
- REST commands and full operational state snapshots via Server-Sent Events (SSE), without continuous queue-state polling.
- Customers identify themselves by mobile number; no personal account or registration.
- No physical ticket printing. Customers photograph or write down their number and press Done.
- Admin manages counters and reinstatable tickets using a shared secret, not a user table or stored admin password in the database.
- All core functionality must work end to end; no fake data, mock operational controls or placeholder screens in the completed MVP.

### Explicitly out of scope

- SMS gateway, automated phone calls, OTP, electronic ticket delivery.
- Thermal printers, QR codes and printer drivers.
- Three-day historical retention and the nightly 11 PM deletion job. These are future enhancements; retain ticket history for this MVP.
- Multi-queue or multi-location management, central public display.
- User registration, individual users, role management UI, password reset, external IAM, authentication tables.
- Flyway, Liquibase, external migration framework, cloud services, Redis, message brokers, WebSockets, analytics dashboards, unrelated UI functionality.

## 3. Product decisions to confirm during planning

The following defaults are proposed to close gaps in the agreed requirements. Obtain explicit approval before implementing them; they are not all previously confirmed by the product owner.

| ID | Decision | Proposed MVP default |
|---|---|---|
| D-01 | Reinstatement queue position | Put eligible reinstated tickets ahead of ordinary waiting tickets without interrupting someone already called or being served. Among multiple reinstatements, preserve order of reinstatement (first restored, first served). This is consistent with the prototype's front-of-queue approach, while removing ambiguity. |
| D-02 | Business day and unfinished tickets | Use the server's configured local timezone (initially Asia/Colombo); a new business day resets ticket numbering to A001. At day rollover, atomically cancel unfinished previous-day tickets with reason DAY_CLOSED, release counters, and begin a new day. These administrative cancellations are not reinstatable. Do not silently mark unfinished tickets completed. Confirm whether midnight or an explicit closing time is preferred. |
| D-03 | Staff terminal authorization | Use a shared operator secret configured on the backend, with an operator session (or admin session) to protect staff operations/phone access; no individual accounts. An alternative trusted workstation mechanism must be explicitly approved and protect staff APIs, not just the route. |
| D-04 | Phone number normalization | Sri Lankan mobile numbers accepted as 07XXXXXXXX, +947XXXXXXXX or 947XXXXXXXX, allowing whitespace/hyphens; normalize to a single canonical +947XXXXXXXX form. Validate syntactic format only; mobile ownership is not automatically verified. |
| D-05 | Customers without a phone | Do not add an unapproved kiosk bypass of the duplicate rule. Confirm if an assisted ticket exception is required; defer unless explicitly approved. |
| D-06 | Kiosk receipt timeout | Default 60 seconds, configurable; Done is always available. Timer resets receipt UI only, never the ticket. |
| D-07 | Initial counters | Seed 2 enabled counters on a new installation, only once. Admin can add more and disable or reopen any idle counter. Existing counters must not be overwritten on restart. |
| D-08 | Active duplicate response | Display the existing ticket number for WAITING/CALLED; for SERVING, clearly indicate the existing ticket is currently being served, without issuing another. Show no mobile number beyond the customer's own input and no other private ticket data. |
| D-09 | No enabled counters | Prevent new ticket issuance and show a friendly message that service is currently unavailable; existing active tickets are not deleted. Admin may reopen counters. This is distinct from an empty queue with enabled counters. |
| D-10 | Display recall feedback | A recall re-announces the same ticket using a visible brief call indicator driven by server-side call revision. No sound required. |
| D-11 | Session timeout | Configurable inactivity expiry for admin/operator sessions; propose 30 minutes for admin, a full working shift for operator. HTTPS deployment or documented trusted-LAN testing limitation; real shared-secret use must protect credentials in transit. |

If D-02 is approved, versioning and daily counters must remain persistent and day rollover must be enforced on startup and before commands, not solely by an in-memory timer. If the product owner chooses a different policy, update the acceptance tests accordingly.

## 4. Business rules

### BR-01 — Queue and identifiers

- All counters consume from the same waiting queue.
- Regular tickets are processed FIFO, in order of successful server-side issuance, not browser timing.
- Ticket numbers are sequential within the local business day: A001, A002, etc. Support more than 999 tickets without truncation or reuse.
- Store a stable unique internal ticket ID independently of its public number. Public ticket number uniqueness is scoped to business date.
- Queue position is independent of ticket number because cancelled tickets may be reinstated.
- A counter can hold at most one active assigned ticket; one ticket cannot be assigned to multiple counters.
- A ticket belongs to the waiting queue only in WAITING status. CALLED and SERVING are assigned; terminal statuses are not waiting.

### BR-02 — Ticket issuance and duplicate prevention

The kiosk requires a mobile number before requesting a ticket. Validate server-side as well as client-side, normalize before comparing, and never trust a client-generated ticket number.

| Existing state for normalized phone | Backend result | Kiosk behaviour |
|---|---|---|
| No active/recent recoverable ticket | Create new WAITING ticket | Show newly assigned number |
| WAITING | No new ticket | Show existing number and waiting message |
| CALLED | No new ticket | Show existing number and called message |
| SERVING | No new ticket | Show existing number/currently being served message (D-08) |
| COMPLETED | Permit fresh ticket if no other active/recoverable ticket | Show new number |
| CANCELLED today, less than 30 minutes since no-show cancellation | No new ticket | Show previous number, remaining window and instruction to speak to staff |
| CANCELLED outside eligibility window | Permit new ticket if no active ticket | Show new number; preserve old record |

- Active statuses are WAITING, CALLED and SERVING. Only one active ticket per normalized mobile number.
- Active duplicate takes precedence over cancellation lookup.
- Exactly one ticket is created per successful issuance. Disable submit while pending and enforce duplicate protection transactionally in the backend.
- Repeated submissions, a lost response, parallel requests, double click or retry must not create two active tickets or consume another number for a duplicate.
- After a cancelled ticket's eligibility expires, issuing a fresh one preserves the historical cancellation in the database. Do not permanently delete it. This supersedes the earlier proposal to delete cancelled tickets.
- Customer confirms their ticket by photographing or writing down its number. Done clears local input and returns the kiosk to the welcome screen; never changes server-side ticket status.
- Do not send SMS or perform a phone call through the application.

### BR-03 — Ticket lifecycle

```mermaid
stateDiagram-v2
    [*] --> WAITING: issue
    WAITING --> CALLED: call next
    CALLED --> CALLED: recall
    CALLED --> SERVING: start service
    SERVING --> COMPLETED: complete service
    CALLED --> CANCELLED: cancel / no-show
    CANCELLED --> WAITING: admin reinstates within eligibility window
    COMPLETED --> [*]
```

Proposed day rollover (D-02) transitions unfinished previous-day tickets to CANCELLED with a distinct DAY_CLOSED reason, not a no-show.

| Command | Required precondition | Result |
|---|---|---|
| Issue | Valid number and no duplicate/recoverable cancellation; service available per D-09 | New WAITING ticket, queue tail |
| Call next | Counter enabled and idle; queue not empty | First waiting ticket becomes CALLED, assigned to counter |
| Recall | Same ticket is currently CALLED at enabled counter | Same state and assignment; update last-called timestamp/revision; do not reset original called timestamp |
| Start service | Same ticket is CALLED at enabled counter | SERVING with start timestamp |
| Complete | Same ticket is SERVING at enabled counter | COMPLETED with completion timestamp; release counter |
| Cancel — No-show | Same ticket is CALLED at enabled counter | CANCELLED, cancellation timestamp/reason, release counter |
| Reinstate | Admin and eligible no-show ticket | WAITING, retain original ID/number/phone, clear active assignment, queue position from D-01 |

Invalid transitions are rejected without database changes. Do not silently skip, complete or advance a different ticket.

### BR-04 — Staff operation and verification

- Staff terminal displays current assigned ticket, full registered mobile number for that ticket, current service status and upcoming shared waiting queue numbers.
- Staff can manually dial the registered number if abuse is suspected and observe whether the person possesses the phone. Verification is discretionary, not a mandatory phone call or OTP step.
- Staff can choose Start service once the customer is present.
- Recall re-announces the same CALLED ticket; no new ticket number.
- Use Cancel — No-show only when the CALLED customer is absent. Do not cancel SERVING through the no-show operation.
- Completing service does not implicitly assign a new customer. Next call is a separate explicit action (a combined action is not in MVP scope).
- Terminal shows an idle state and Call next when no ticket is assigned; no queue available means the action is disabled.
- No unauthorized staff operations. Prevent stale or repeated commands from acting on a replacement ticket (expected internal ticket ID/version on commands).

### BR-05 — No-show cancellation and recovery

- CANCELLED differs from COMPLETED. Never count cancelled tickets as successful completed services.
- Persist cancellation timestamp, reason (NO_SHOW), and original counter reference. A cancelled ticket is not assigned to an active counter.
- Admin list is named **Reinstatable tickets**; it is not the complete cancellation history.
- Eligibility is derived, not a separate state: current status CANCELLED, reason NO_SHOW, issued on the current business date, cancelled less than 30 minutes ago, no other active ticket for the same phone.
- Compute using central server time. At exactly 30 minutes, the ticket is no longer eligible.
- Users with an eligible cancelled number requesting another ticket at the kiosk are directed to staff instead.
- Admin can reinstate an eligible ticket only, preserving original ticket ID, visible number, phone and issue date; record reinstatement time and preserve cancellation history. Use D-01 for queue position.
- Remove reinstated or expired tickets immediately from the actionable UI. Use a local countdown relative to server timestamps; backend revalidates live eligibility on every reinstatement attempt.
- No deletion of expired cancelled records, no automatic reinsertion, no scheduled cleanup for MVP.
- If a ticket is reinstated, called and cancelled again, the new cancellation timestamp starts a fresh 30-minute grace window. Retain prior lifecycle events for audit as a proposed small event history (section 6).
- Reinstatement and new issuance for the same number must be concurrency-safe, including when the time window expires during a request.

### BR-06 — Counter management

- Counters are persisted with immutable IDs, editable names, enabled flag and derived operational state.
- No hardcoded maximum of three. Add counters at runtime; corresponding /counter/:id and /display/:id routes must work without restart or redeployment.
- Admin may add, rename, enable and disable counters. Names must be nonblank and distinguishable; validate length and uniqueness policy during planning.
- Only idle counters without a CALLED/SERVING ticket may be disabled. UI disables the action for busy counters; backend must enforce it independently.
- Disabled counters cannot call or serve customers. Their staff terminal has no operational controls, and customer display shows exactly **Counter Closed**.
- Re-enable makes the counter available. Disabling does not delete counter IDs, history or queue data.
- Counter operational state derives from enabled + current assignment: CLOSED, AVAILABLE, CALLED or SERVING. Do not maintain contradictory redundant status fields.
- Persist configuration changes and publish snapshots after commit.

### BR-07 — Customer-facing display

- Each counter has its own read-only, independently routable screen; no central public display.
- Display shows counter name/number, current ticket prominently and appropriate cue: Please proceed (CALLED), Now serving (SERVING), or Counter available idle state.
- Show the first three upcoming waiting numbers in actual queue order (or fewer if fewer waiting), with total number waiting. All open displays show the same upcoming shared queue numbers.
- Current ticket belongs only to that counter. Never assign upcoming tickets to a particular counter visually.
- When disabled show Counter Closed prominently, hide waiting/current ticket details until reopened.
- Never expose phone numbers, private ticket IDs, admin controls or operational action buttons.
- Recall and call events update the display cue. Display can run full screen on a second monitor.

## 5. Architecture and repository

Continue the Step 1 monorepo. Do not replace Angular, Spring Boot, PostgreSQL, Maven, plain SQL, or Compose. Retain scaffold health endpoint, local dev proxy, tests, offline packaging and existing convention choices.

```text
queuedesk/
  frontend/       Angular + Tailwind, standalone/strict, feature routes
  backend/        Spring Boot + Java, Maven Wrapper
  db/             SQL DDL/config, no migration tool
    init/
      001-schema.sql
      002-tables.sql
      003-initial-data.sql   (only if approved initial-counter seeding is needed)
  specs/
    01-scaffold.md
    02-business-logic.md
  compose.yaml
  .env.example
  README.md
  .github/        existing harness
  AGENTS.md
```

### Deployment topology

```mermaid
flowchart TB
    K[Ticket kiosk browser] -->|REST + SSE| APP
    S1[Counter 1 staff browser] -->|REST + SSE| APP
    D1[Counter 1 customer display] -->|Read-only SSE| APP
    S2[Counter N staff browser] -->|REST + SSE| APP
    D2[Counter N customer display] -->|Read-only SSE| APP
    A[Admin browser] -->|Authenticated REST + SSE| APP
    APP[Central LAN host: Angular static app + Spring Boot API] -->|Transactional JDBC| DB[(PostgreSQL)]
```

- Serve Angular and REST/SSE through one LAN origin. One counter workstation may use two monitors and separate browser windows.
- Preserve relative /api URLs, direct route refresh, persistent PostgreSQL volume and application health check.
- Internet is needed only for initial builds/dependency retrieval where applicable, not normal operation.
- No direct client database connections or external services. Use Java/Spring MVC or the existing backend stack; do not switch architecture solely for SSE.

## 6. Domain model and SQL persistence

The following is a logical schema proposal to implement with plain PostgreSQL DDL. The harness may refine SQL names/types but must enforce all invariants.

| Entity/table | Essential fields |
|---|---|
| Queue control | Singleton ID, current business date, last-issued sequence, state version, next monotonic queue-order sequence |
| Counter | ID, name, enabled, created/updated timestamps |
| Ticket | Internal ID, business date, numeric sequence, public ticket number derived from sequence or consistently stored, canonical mobile number, status, queue priority/order, active counter ID (nullable), created/first-called/last-called/service-start/completed/cancelled/reinstated timestamps, cancel reason, revision |
| Ticket lifecycle event (small proposed audit table) | Event ID, ticket ID, event type, counter reference where relevant, event time; no duplicate personal data |

- A dedicated queue control row is sufficient for one queue; no multi-queue schema or queue-selection UI needed.
- Use time-zone-aware timestamps and an explicit business date derived on server; inject a clock in tests. Persist call/recall timestamps and revision to support visible repeat call cues.
- Primary keys and foreign keys enforce identity and valid counter references.
- Unique business-date/sequence; enforce one active normalized phone and one CALLED/SERVING ticket per counter via suitable partial unique indexes. Keep waiting/terminal active-counter ID null; preserve historical counter association in lifecycle events or a dedicated history reference.
- Check valid status/reason, required active assignment and other transition-dependent fields; add indexes for waiting order and today's cancelled ticket lookup.
- Preserve immutable ticket number and issuance time after reinstatement. Use queue order/priority independently of numeric ticket number. Avoid ordering based only on wall-clock timestamps.
- No ticket-number reuse within a day, even if a historical ticket were deleted later. Sequence allocation is transactionally advanced only when creating a new ticket.
- Persist queue revision and counter changes; ordinary process restart cannot lose active queue/counter state or restart the ticket sequence.
- No authentication tables and no stored admin or operator secrets in SQL.

### Concurrency and transaction boundaries

At this scale, prefer a simple single-writer transaction strategy: serialize mutations using a locked singleton queue-control row (e.g. SELECT ... FOR UPDATE). Use one consistent lock ordering and a transaction for validation, state mutation, audit event and revision update. Database constraints provide additional defense.

- Under simultaneous calls, two enabled idle counters must receive distinct FIFO tickets.
- Concurrent issuance for the same normalized mobile creates at most one active ticket, and a duplicate response does not advance the number.
- Concurrent cancel/reinstate/issue and enable/disable/call requests are resolved transactionally with deterministic validation.
- Include expected ticket ID on counter commands that act on an assigned ticket. A repeated completion/cancellation must never affect a new ticket already assigned.
- A repeated call-next from the same counter cannot assign a second ticket while busy. Client disables in-flight controls; backend is authoritative.
- Validate the 30-minute rule and business day inside the transaction, using the server clock at validation after acquiring locks.
- On rollback, publish no new state and do not report success.
- On commit, publish the latest consistent snapshot with persistent monotonic revision; serialize publication or discard older snapshots to prevent out-of-order state. Handle process restart by rebuilding snapshots from the database.
- A lost response is recovered by fetching/reconnecting to current state, not by blindly retrying mutating commands.

### SQL initialization

Extend `db/init/` rather than adding Flyway/Liquibase or automatic schema mutation. Version SQL files and document explicit application to an already initialized persistent volume; Docker initialization scripts are not replayed on normal restart. Preserve existing data and never delete the volume automatically. A destructive development reset may only be documented as an explicit opt-in. Confirm new schema and required constraints through integration tests.

## 7. Backend API contract

Use typed request/response DTOs, server-side validation and appropriate HTTP status codes. Endpoint naming below is proposed and should be finalized during implementation planning; equivalent REST contracts are acceptable when documented and tested.

| Method/path | Access | Purpose |
|---|---|---|
| GET /api/health | Public | Existing health check; no sensitive details |
| GET /api/queue/state | Public | Current sanitized operational snapshot |
| GET /api/queue/events | Public | SSE sanitized full-state snapshots |
| POST /api/tickets | Public kiosk | Issue or resolve active/recent ticket; input mobile |
| POST /api/auth/admin/login | Public | Validate admin secret, establish session |
| POST /api/auth/operator/login | Public (D-03) | Validate operator secret, establish session |
| GET /api/auth/session | Session-aware | Current session role, no secret |
| POST /api/auth/logout | Authenticated | End session |
| GET /api/counters/:id/current | Operator/admin | Private assigned ticket detail incl. mobile |
| POST /api/counters/:id/call-next | Operator/admin | Assign first WAITING ticket |
| POST /api/counters/:id/recall | Operator/admin | Recall expected CALLED ticket |
| POST /api/counters/:id/start | Operator/admin | Start expected CALLED ticket |
| POST /api/counters/:id/complete | Operator/admin | Complete expected SERVING ticket |
| POST /api/counters/:id/cancel | Operator/admin | Cancel expected CALLED ticket (NO_SHOW) |
| GET /api/admin/state | Admin | Admin-only counters, counts, reinstatable tickets |
| GET /api/admin/events | Admin | Admin-only updates if using separate stream |
| POST /api/admin/counters | Admin | Add counter |
| PATCH /api/admin/counters/:id | Admin | Rename and/or enable/disable; atomic validation |
| POST /api/admin/tickets/:id/reinstate | Admin | Reinstate eligible cancellation |

Staff private detail can be fetched on relevant snapshot revision changes, or pushed through a protected staff stream. Do not use continuous polling for ordinary updates. Admin may fetch private detail on sanitized revision changes rather than requiring an additional SSE stream; choose one simple mechanism. Responses and private state must be protected, no phone in any public event.

### Request/response examples

```json
{ "mobile": "0771234567" }
```

New ticket (201):

```json
{
  "outcome": "ISSUED",
  "ticketNumber": "A030",
  "status": "WAITING",
  "businessDate": "2026-12-23"
}
```

Existing active ticket (200, no new ticket):

```json
{
  "outcome": "EXISTING_ACTIVE",
  "ticketNumber": "A024",
  "status": "WAITING",
  "businessDate": "2026-12-23"
}
```

Recent cancellation (200, no new ticket):

```json
{
  "outcome": "REINSTATEMENT_REQUIRED",
  "ticketNumber": "A028",
  "status": "CANCELLED",
  "reinstatableUntil": "2026-12-23T14:30:00Z",
  "serverTime": "2026-12-23T14:12:00Z"
}
```

The kiosk must never reveal other customers' phone numbers or private history. Treat a supplied phone as an identifier, not authentication; limit abuse of public ticket queries. Avoid arbitrary public phone lookup endpoints.

Counter command body includes expected internal ticket ID (and optionally expected ticket revision) for actions against a current ticket.

### Error semantics

- 400 for malformed mobile, name or input.
- 401 unauthenticated, 403 insufficient permission.
- 404 unknown counter/ticket; no forbidden resource details.
- 409 valid request conflicts with current state (BUSY_COUNTER, COUNTER_CLOSED, QUEUE_EMPTY, STALE_TICKET, INVALID_TRANSITION, REINSTATEMENT_EXPIRED, ACTIVE_TICKET_EXISTS, SERVICE_UNAVAILABLE as appropriate; use 503 for server/database unavailability).
- 429 for rate-limited authentication/public abuse.
- Machine-readable error code and safe user-facing message. No database errors/stack traces or secrets.
- Duplicate active and recoverable-cancelled outcomes are expected kiosk flows, not system errors.
- Every business error is recoverable in UI; avoid silently swallowing errors.

## 8. SSE synchronization

### Core contract

Full-state snapshots represent the current operational queue, not all historical records. All clients subscribe to the server and replace their relevant state when a newer snapshot arrives. REST is used for commands and optional initial retrieval, not repeated queue polling.

Public example:

```text
id: 42
event: queue-state
data: {"version":42,"businessDate":"2026-12-23","serverTime":"2026-12-23T14:12:00Z","waiting":[{"ticketNumber":"A024"},{"ticketNumber":"A025"},{"ticketNumber":"A026"}],"counters":[{"id":1,"name":"Counter 1","enabled":true,"status":"CALLED","currentTicket":"A023","callRevision":1},{"id":2,"name":"Counter 2","enabled":true,"status":"SERVING","currentTicket":"A022","callRevision":1},{"id":3,"name":"Counter 3","enabled":false,"status":"CLOSED","currentTicket":null,"callRevision":0}]}
```

Use actual correctly serialized single-line SSE data, content type text/event-stream. Optional aggregate counts may be included when needed. Public snapshot excludes all phones, private ticket IDs, cancellation history and auth/session information.

- Send latest snapshot immediately on SSE connection/reconnection; support first load even with no active tickets.
- Broadcast after committed issue, call, recall, start, complete, cancel, reinstate, counter add/rename/enable/disable, and approved day rollover.
- Increment revision for every committed operational mutation, including recall. No revision increment for blocked/duplicate issuance or failed writes.
- Build a transactionally consistent snapshot from the database; do not broadcast intermediate states or stale overwrites. Revision is monotonic across restart and business days.
- Use EventSource in Angular, with a shared singleton queue state service backed by Signals. Components derive their relevant display from state.
- Clients ignore older or equal revisions for state changes. On a fresh connection after app/server restart, accept authoritative state; do not rely on event replay to reconstruct state.
- Heartbeat periodically (e.g. every 15 seconds) to detect dead connections; choose an observable heartbeat event for client stale detection and a clear timeout default (e.g. 45 seconds). Heartbeats must not trigger unnecessary UI state updates or private fetches.
- Handle reconnect automatically with bounded backoff/native reconnect behavior; clean up server subscribers on disconnect and client subscriptions on teardown. No unbounded emitter leaks or repeated streams per page.
- Ensure proxy/HTTP configuration does not buffer streaming responses; no accidental compression or idle timeout preventing live updates.
- On disconnection/stale heartbeat, visibly label state as disconnected/reconnecting. Staff/admin/kiosk disable mutating actions until a fresh authoritative state is received. Public display should mark cached data as stale or replace active guidance with a reconnecting message rather than mislead.
- When updated state is received after a reconnect, restore controls based on current status, not a cached local action.
- Private admin eligibility may change with time without a database mutation; calculate expiry locally from server time, remove expired records immediately, validate at backend and refresh authorized data on reconnect. No routine polling or scheduled deletion.
- Verify with at least two independently connected browser sessions and server restart. A transaction commit followed by a broadcast failure must not permanently strand stale clients; design a bounded recovery or reconnect strategy without introducing a polling loop or broker.

## 9. Authentication, privacy and secure configuration

- Admin protected by one deployment-configured shared secret. Store a hash in environment/config (proposed ADMIN_PASSWORD_HASH, BCrypt); no auth tables, registration or database-stored admin passwords. Do not hardcode secrets in frontend or Git.
- Use Spring Security to enforce every protected endpoint, including protected streams. Angular guards improve navigation but are not enforcement.
- Staff authorization from D-03 must protect counter commands and registered phone reads; do not expose phone numbers on public LAN endpoints simply because routes are hidden.
- Server-managed authenticated sessions with appropriate cookie security, expiry, logout and CSRF protections for unsafe methods. Protect against brute force, do not use credentials in URL parameters, avoid storing secrets in client local storage.
- Configure TLS/HTTPS for real deployment involving passwords and phone data; if local HTTP is used during development, clearly document it as a development/trusted test configuration, not a secure production deployment.
- At kiosk, clear phone input and receipt on Done/timeout. Full phone is visible only to authorized staff/admin as necessary for verification. Public displays and public state have zero mobile numbers.
- Do not include personal fields in logs, exception responses, browser analytics, public SSE, or sample data committed to source. Use synthetic fixtures in tests.
- Provide clear kiosk notice that number is used for queue verification. No SMS permission or consent prompts for nonexistent functionality.
- Retain records in this MVP as agreed; automated 3-day deletion explicitly deferred. Document retained personal data and operator responsibilities; do not claim a privacy-law compliance certification.
- PostgreSQL stays internal to the deployment network. Existing .env.example retains placeholders only; actual .env ignored. Document secret setup and hash-generation method without printing real secrets.

## 10. UI specification — four functional screens

Use the same visual language as the agreed QueueDesk prototypes: restrained blue-and-white staff/kiosk/admin surfaces, prominent navy-blue ticket numbers, clear labels, high contrast, and a dark navy customer-facing display. No decorative illustration or filler text. On small screens stack panels vertically, maintain touch-friendly controls and readable information. Do not add a common navigation menu to the deployed public/kiosk screens; route selection in the original prototype was for review only.

### UI-01: Ticket kiosk — /kiosk

Purpose: customer self-service ticket issuance without printer.

Desktop/tablet: centered card (roughly 460–520px max width), large ticket icon, Welcome title, concise instruction, mobile input, prominent full-width Get a ticket button. At bottom: Customers waiting and Open counters. Stack naturally on mobile.

```text
┌──────────────────────────────────────┐
│              QueueDesk               │
│                Welcome               │
│      Get a queue number to be served │
│                                      │
│  Mobile number                       │
│  [ 07X XXX XXXX                    ] │
│  Used for verification at counter.   │
│  [          Get a ticket           ] │
│                                      │
│   5 customers waiting   2 open       │
└──────────────────────────────────────┘
```

States:
- Welcome: phone required, accessible label, local format hint, inline error, large submit.
- Submitting: button disabled, progress state; no duplicate server issuance.
- Issued: Your ticket number, very large A030, text "Take a photo or write down your ticket number.", reminder to watch counter displays, Done.
- Existing active: show original ticket and appropriate status, no new ticket; Done.
- Reinstatement required: "Recently cancelled ticket", original number, remaining time and "Please speak to a staff member to reinstate your ticket.", Done. Do not offer reinstate or issue-new action until expired. If server expiry occurs while receipt is shown, update message accurately and return to welcome via Done.
- Invalid input: actionable inline validation, no request for locally malformed values; still validate backend.
- No counters available (D-09): explain service unavailable; no submit.
- Disconnected/backend failure: explain retry/reconnect, preserve appropriate input until reset, no false success.
- Done/timeout (D-06): restore welcome, clear input; existing issued ticket remains active.

### UI-02: Staff terminal — /counter/:id

Purpose: serve customers at one bound counter. One route per counter, no need for a permanent counter selector. The route's counter name comes from backend, not URL-derived display naming.

Desktop: heading counter name, status; two panels side-by-side. Current ticket area left (dominant), shared waiting queue right. At small width put current ticket and controls first, waiting list immediately below. Staff session login state if required by D-03.

```text
Counter 1                                     [Called]
┌──────────────────────────┬────────────────────────┐
│ Current customer         │ Waiting queue    5     │
│                          │                        │
│          A023            │ A024  Next             │
│ Waiting for arrival      │ A025                   │
│                          │ A026                   │
│ Registered mobile        │ A027                   │
│ 077 000 0023             │ A029                   │
│                          │                        │
│ [     Start service    ] │ Shared queue · FIFO    │
│ [Recall] [Cancel—No-show]│                        │
└──────────────────────────┴────────────────────────┘
```

The waiting list is actual ordered data, not hardcoded numbers. If waiting time displayed, calculate from server timestamps and clearly distinguish reinstatement wait when applicable.

| Counter state | Visible controls/content |
|---|---|
| AVAILABLE | Idle current area, Call next customer (disabled if empty), waiting queue |
| CALLED | Large ticket, arrival cue, registered mobile, Start service, Recall, Cancel — No-show |
| SERVING | Large ticket, registered mobile, Complete service; no no-show cancellation |
| CLOSED | Counter Closed, ask administrator to reopen; no operational controls |
| Unknown ID | Counter not found, no operational controls |
| Disconnected | Connection warning, stale data clearly indicated, all mutations disabled |

Use a clear confirmation for destructive/no-show action if agreed during UI implementation; avoid modal clutter for common next/start/complete actions. In-flight buttons disabled; error messages inline, status and new queue update driven by authoritative response/SSE. The display itself never receives staff phone data.

### UI-03: Customer-facing counter display — /display/:id

Purpose: inform customers from a distance; optimized for full-screen second monitor.

```text
┌────────────────────────────────────────────┐
│                 COUNTER 1                  │
│ ────────────────────────────────────────── │
│                Please proceed              │
│                                            │
│                    A023                    │
│                                            │
│ ────────────────────────────────────────── │
│             Next in shared queue           │
│             A024    A025    A026            │
│               5 customers waiting          │
└────────────────────────────────────────────┘
```

- Dark navy (#102E54 suggestion) background, white/very light text, huge ticket numbers, responsive typography. Avoid unnecessary chrome, nav, status badges and dense tables.
- Current ticket is largest element; next three queue numbers readable but visually secondary. Use wrapping or appropriate typography on narrow screens, not horizontal scroll.
- CALLED: "Please proceed" with ticket. SERVING: "Now serving". AVAILABLE: "Counter available", no phantom ticket, next queue list.
- Disabled: counter heading plus **Counter Closed** centered, no current/waiting ticket guidance.
- Unknown counter: clear unavailable message. Disconnect: reconnecting/stale message prominent; do not silently display wrong current number as live.
- No controls, login form, personal information or staff navigation; the counter display is a read-only route. Admin/operator sessions are not needed for public SSE.
- A recall must produce visible re-announcement even if ticket number unchanged (D-10); respect accessibility/reduced motion and avoid flashing.

### UI-04: Admin — /admin

Purpose: configure counters and recover recent no-shows.

Password-only admin entry screen; centered form, password input, Sign in, inline validation. Protected dashboard after successful backend session. No sign-up, email, username or password reset. Logout available.

```text
Queue administration                        [Sign out]
Today · General service

[ Waiting: 5 ] [ At counters: 2 ] [ Completed: 20 ]

┌─────────────────────────────┬─────────────────────────┐
│ Manage counters     [+ Add] │ Reinstatable tickets    │
│ Counter 1  Called A023      │ Cancelled within 30 min │
│ [Rename] [Disable disabled] │                         │
│ Counter 2  Serving A022     │ A021    Counter 2       │
│ [Rename] [Disable disabled] │ 23 min remaining        │
│ Counter 3  Closed           │ [Reinstate]             │
│ [Rename] [Enable]           │                         │
│                             │ A028    Counter 1       │
│                             │ 11 min remaining        │
│                             │ [Reinstate]             │
└─────────────────────────────┴─────────────────────────┘
```

- Summary counts from server for current business day: waiting, at counters (CALLED + SERVING), completed. Cancels excluded from completed.
- Manage counters: list name, current status/current public ticket when assigned; Add counter, rename, enable/disable. Use compact form/modal for add/rename with validation. For confirmed admin deletion and retention rules see REQ-06 in [Queue categories](03-queue-categories.md). Busy counter disable unavailable with reason.
- Reinstatable list: only eligible no-show cancellations from today, latest cancellation first or consistent documented order. Show original ticket, original counter, time since cancellation and time remaining. Authorized admin may view registered mobile if needed for verification, preferably masked in list with explicit reveal on detail. Reinstate action available only until backend eligibility expires.
- Successfully reinstated ticket disappears from list and joins waiting queue; show concise success message. Expired tickets vanish without deletion. If none, show "No tickets eligible for reinstatement."
- Password error, session expiry, unauthorized, conflict, empty state, disconnect and loading states must be handled. Do not leak secrets in error UI. Counter and ticket controls remain functional on phone/tablet/desktop.
- No customer history, settings maze, retention job or advanced reporting in MVP.

### Shared presentation and accessibility requirements

- Product name QueueDesk; system font or bundled font, no remote runtime assets. Blue accent such as #1851A0, neutral surfaces, red no-show action and text labels, status cues not colour-only.
- Body around 16px, essential labels at least 14px, touch targets approximately 44px, kiosk and display ticket numbers substantially larger (responsive).
- Use semantic HTML, meaningful route titles/headings, labels, keyboard navigation, visible focus, accessible contrast, safe text escaping and screen-reader announcements for key changes (avoid announcing every heartbeat).
- Support 320–375px mobile, tablet and typical desktop/full-screen displays; no unintended horizontal overflow, cropped controls or obscured error states.
- Use the Angular feature folders and Signals state service established in Step 1. No hardcoded operational mock data after implementation; derive from backend.
- State components should render correctly through first load, empty queue, reconnect, closed counter, authentication failure and errors.

## 11. Implementation slices and test approach

Plan small vertical slices, each with explicit acceptance tests and approval per harness:

1. Domain DDL, queue control, persistence, transactional service/state transitions; tests for clock boundaries and concurrency.
2. Ticket kiosk issue/duplicate/recovery flow and frontend route.
3. Authorized staff commands and per-counter display, end-to-end ticket lifecycle.
4. Snapshot SSE integration, reconnection, stale handling and synchronized display updates. Can deliver earlier with slices 2–3 to enable live verification.
5. Admin secret, counter management and reinstatement; complete permissions and privacy enforcement across all APIs.
6. UI polish, deployment/offline/persistence verification and documentation.

Security protection is required before exposing any private staff/admin operations, even if developed in later slices. Exact ordering may be adjusted during planning; do not leave unprotected private endpoints in an installed MVP.

Testing:
- Backend unit tests using injected clock and service states, controller/API tests for contracts and permission checks.
- Real PostgreSQL integration tests for schema, constraints, transactions, sequence allocation, races and restart; mocks alone are insufficient. Use an isolated test database, not real customer data; reuse existing tooling or Docker Compose.
- Angular unit/component tests for state derivation, controls, validation, error/empty/disconnect states.
- End-to-end browser workflow across kiosk, staff, multiple displays and admin; verify read-only public exposure.
- Retain all Step 1 tests, lint/build and health checks. Use synthetic phone data.

## 12. Acceptance criteria — required evidence

| ID | Scenario | Expected outcome |
|---|---|---|
| AC-01 | Valid kiosk issue | Valid normalized mobile creates exactly one WAITING ticket, next number, appears in queue; receipt shows actual persisted number. |
| AC-02 | Invalid mobile | Invalid input rejected by frontend and backend; no row/sequence increment. |
| AC-03 | Duplicate active | WAITING/CALLED/SERVING requests create no new ticket, return existing status/number. Normalized variants match. |
| AC-04 | Concurrent duplicate issue | Parallel requests for identical number yield one active ticket, one number; no duplicate assignment. |
| AC-05 | Kiosk reset | Done or approved inactivity timeout resets UI only; ticket stays waiting/active; no leak of prior phone data. |
| AC-06 | Sequential FIFO | Multiple distinct issued tickets receive increasing numbers and ordinary FIFO order. More than 999 supported. |
| AC-07 | Call next | Enabled idle counter receives first WAITING ticket; assignment CALLED; ticket disappears from shared waiting list. |
| AC-08 | Concurrent calls | Parallel enabled counters obtain distinct first two waiting tickets; invariant one assignment per counter. |
| AC-09 | Empty/busy/closed call | Cannot call when empty, already assigned, or disabled; no state mutation. |
| AC-10 | Recall | Same CALLED ticket re-announced, timestamp/revision updated; no new number or queue position. |
| AC-11 | Start/complete | CALLED -> SERVING -> COMPLETED; counter released, completed count increments only once. |
| AC-12 | Invalid/stale transitions | Start/complete/cancel/recall on wrong state or old ticket ID rejected; retry cannot affect newly assigned ticket. |
| AC-13 | No-show | CALLED -> CANCELLED (NO_SHOW); timestamp and original counter preserved, counter released, completed count unchanged. |
| AC-14 | Recent cancellation at kiosk | Same phone less than 30 min after today's no-show receives reinstatement instruction, no new number. |
| AC-15 | Expiry boundary | Just before 30 min eligible; at exactly 30 min and after ineligible; server authoritative; no deletion. |
| AC-16 | Reinstatable list | Only today's eligible no-shows displayed; expires in UI without polling; prior days/terminal states excluded. |
| AC-17 | Admin reinstatement | Original ID/number/phone preserved, state WAITING, cancellation history retained; order per approved D-01; list updates. |
| AC-18 | Concurrent issue/reinstate | At eligibility boundary or parallel calls no more than one active ticket; expired request rejected; no incorrect queue position. |
| AC-19 | Expired/completed reissue | New ticket allowed with next sequence; prior history retained; no historical deletion. |
| AC-20 | Add/rename counter | Data persisted, routes usable immediately, names updated on all relevant clients without redeploy. |
| AC-21 | Disable/enable | Busy disable denied; idle disable updates staff/display to Counter Closed; disabled calls rejected; re-enable makes available. |
| AC-22 | Role guard | Unauthenticated/underprivileged clients cannot execute staff/admin APIs despite direct requests; admin login/logout works without account tables. |
| AC-23 | Personal data | Phone accessible only to authenticated staff/admin as necessary; never appears in public SSE, display, logs, unauthenticated details. |
| AC-24 | SSE initial state | New display receives current complete sanitized snapshot and renders correct counter/queue. |
| AC-25 | SSE after changes | Two+ independent clients show state changes without manual refresh or queue polling across all committed commands. |
| AC-26 | Snapshot versions | No state regression on out-of-order events; no event on failed writes; recall updates even with same ticket; version survives restart. |
| AC-27 | Reconnect | Interrupt network/server, stale warning and controls disabled; reconnect obtains latest snapshot and resumes correct state without replay dependence. |
| AC-28 | Persistence | Restart application/database normally; counters, queue, active tickets, history and sequence remain consistent. |
| AC-29 | New business day | Number resets to A001 per approved business date policy; prior day cannot be reinstated; unfinished tickets handled per D-02, no old active collision. |
| AC-30 | Public display | Only bound counter current ticket + shared next three in actual order; proper closed/available/called/serving cues; no operation controls. |
| AC-31 | Responsive UI | All four routes readable at mobile/tablet/desktop, accessible keyboard/touch and status/error states. |
| AC-32 | Connection/empty states | Safe feedback, disabled invalid/in-flight controls, no fake success; no active counter issuance per approved D-09. |
| AC-33 | Auth sessions and abuse | Rate-limited login, expiry/logout, authorization and CSRF tests; no raw secret in source/DB/public responses. |
| AC-34 | Offline deployment | Built LAN app with internet unavailable operates through issue, call, complete, cancel, reinstate, counter management and SSE. |
| AC-35 | Plain DDL | Fresh install and documented existing-volume SQL update work without Flyway/Liquibase; no destructive default reset. |
| AC-36 | Scope and regressions | Scaffold health/build/test/lint still pass; no SMS, OTP, print, retention job, extra queues or unnecessary services. |
| AC-37 | Full workflow | Kiosk issues ticket, staff calls it, customer display updates, no-show cancels, admin reinstates, next counter calls, serves/completes; counts and multiple displays reflect actual DB. |
| AC-38 | Repeated cancellation | Reinstated ticket can be called and cancelled again; new grace period, prior history maintained. |
| AC-39 | Real database recovery | Database unavailable returns safe errors, no incorrect issue/commit, clients recover on restored connection. |
| AC-40 | Existing install | Existing initialized PostgreSQL volume receives explicit SQL steps; counters not reseeded/overwritten on restart. |

## 13. Completion and handoff

Definition of done: four working responsive routes, all agreed rules implemented, real database and SSE behavior demonstrated, deployment reproducible offline. No mock state stands in for required business operations.

- Run actual frontend lint/test/build, Maven verify, Compose validation and real database tests.
- Provide an acceptance matrix: PASS/FAIL/NOT VERIFIED, command or observed evidence for every criterion. Never mark a blocked test passed by inference.
- Demonstrate multiple counters and independent customer display windows.
- Document deployment secrets without values, database initialization/update, timezone, selected D-01–D-11 decisions, LAN URLs, backup/restore guidance, limitations and test steps.
- Do not claim zero defects merely because tests pass; address observed failures and report remaining verification risks.
- Stop for user review before future work.

### Future backlog (do not implement)

- Optional SMS delivery of the queue number; customers can show the received message. No OTP planned unless later needed. Core queue must stay operational when SMS unavailable.
- Retain current day and previous three calendar days (confirm exact interpretation before implementation); daily 11 PM local-time cleanup of older ticket records and associated personal data, without deleting configuration. Deferred entirely for MVP.
- Possible thermal printing, multi-queue, advanced analytics and stronger authentication only if separately specified.

### Harness invocation

> Use the aidlc-feature skill to implement specs/02-business-logic.md on top of the verified Step 1 scaffold. First review the current code, identify assumptions and present a bounded implementation plan, including explicit review of D-01 through D-11. Wait for approval before editing. Follow the existing TDD, defect-resolution, scope-control and verification gates. Implement only the agreed MVP, preserve plain SQL and offline deployment, and prove each acceptance criterion with evidence. Stop for review after completion.

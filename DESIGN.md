# QueueDesk design specification

Template version: 1.0
Project: QueueDesk
UI design skill version: 1.0

This document defines QueueDesk's visual identity and
project-specific design conventions. The
[UI design skill](.github/skills/ui-design/SKILL.md)
defines reusable accessibility and engineering requirements.

Where existing visual conventions conflict with the
requirements of the UI design skill, the skill takes
precedence. Treat existing non-compliant values as
migration candidates, not approved design standards.

## 1. Visual identity and design principles

QueueDesk helps visitors take a ticket and find their counter. Staff call tickets and manage the queue. Give each audience a different reading order.

- **Kiosk** — lead with one task, then replace the form with the ticket number and instructions.
- **Public display** — make the current ticket legible from a distance. Keep the counter name, call instruction and upcoming numbers visually subordinate.
- **Counter** — put the current ticket and action first, with the waiting list alongside on wide screens.
- **Administration** — use compact, aligned counts and rows so staff can compare counters and scan exceptions.

Use the QueueDesk wordmark, blue rounded square mark, navy canvas and simple outline icons. Reserve saturated colors for actions, numbers and feedback. Keep instructions direct and pair status colors with words. External brand references are TBD.

## 2. Semantic color palette

[Global styles](frontend/src/styles.css) define two brand properties, `--queuedesk-blue` (#174ea6) and `--queuedesk-navy` (#102a43). The [shell](frontend/src/app/app-shell.css) and feature styles define the working palette below. These role names describe existing CSS values. The application uses fixed screen palettes with a light sign-in card on navy.

| Role                          | Navy screens                                                      | Light sign-in card          |
| ----------------------------- | ----------------------------------------------------------------- | --------------------------- |
| Canvas                        | #102e54                                                           | #102e54                     |
| Surface                       | #173458 counter, #183a67 kiosk                                    | #ffffff                     |
| Text / supporting text        | #eef5ff / #b9c8da on kiosk                                        | #17253b / #52647e           |
| Primary action / foreground   | #4a61d4 / #ffffff for kiosk and Add counter, #5b7cfa counter fill | #1851a0 / #ffffff           |
| Kiosk field / border          | #1b3f70 / #829aba at rest, #74a5ff border on focus                | —                           |
| Kiosk mobile placeholder      | #b9c8da on #1b3f70                                                | —                           |
| Secondary action / foreground | #1a3e67 / #eef5ff in admin                                        | TBD                         |
| Divider                       | #385675 in header                                                 | TBD                         |
| Focus                         | #a4c8ff on shell                                                  | #1851a0 on credential field |
| Success / foreground          | #173458 / #9ce6c1 in admin                                        | TBD                         |
| Waiting / foreground          | #59400f / #ffd166 at counter                                      | TBD                         |
| Error text                    | #ffb4ab in admin                                                  | #b42318 for invalid border  |

Use mint for connected or ready, amber for waiting, and pale red for errors. The counter uses a purple serving badge (#4b2d78 with #f1ebb9 text). Admin uses blue for the serving count. Keep status labels visible in both contexts.

## 3. Typography

Use the system sans-serif stack in global styles, including Apple system and Segoe UI fallbacks. Sizes below are in rem unless marked otherwise. Inherited values follow the global Tailwind base.

| Role                    | Size / line height                  | Weight    |
| ----------------------- | ----------------------------------- | --------- |
| Public ticket           | clamp(5rem, 18vw, 12rem) / 0.9      | 800       |
| Counter ticket          | clamp(4.25rem, 10vw, 7.5rem) / 0.95 | 800       |
| Kiosk welcome           | clamp(2.25rem, 8vw, 3.25rem) / 1.05 | inherited |
| Sign-in title           | 1.65 / 1.2                          | 700       |
| Counter section heading | 1.15 / inherited                    | inherited |
| Body                    | 1 / 1.5                             | 400       |
| Form label              | 1 / inherited                       | 600–700   |
| Admin summary label     | 0.9 / inherited                     | 400       |

Use tabular numerals for admin totals. Keep the wordmark tight (−0.025em) and uppercase display headings widely spaced (0.08em). Preserve text resizing.

## 4. Layout, spacing and elevation

- Center single tasks in a viewport-height layout. Cap sign-in at 400px, kiosk at 520px and counter workspaces at 1180px. Let the public display fill the screen.
- Use fluid shell padding of `clamp(1rem, 3vw, 2.5rem)`. Common gaps are 0.5, 0.75, 1, 1.25 and 1.5rem. A formal base unit is TBD.
- Use 1px blue-gray dividers between rows. Round controls by 0.45–0.55rem, counter panels by 0.65rem and kiosk cards by 0.9rem. Use pill shapes for badges and kiosk fields.
- Use borders to separate staff panels. Reserve soft dark shadows for sign-in, kiosk and dialogs. Use inline stroke SVGs with rounded ends and small icon tiles for the brand, security and ticket symbols.

## 5. Responsive design

Start new layouts at 320 CSS px. Preserve these transitions as space increases.

| Width or mode      | Behavior                                                                                                                                    |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Up to 350px        | Stack navigation icons above their labels.                                                                                                  |
| Up to 560px        | Use a compact header and 0.75rem shell padding. Show two admin totals per row and stack ticket actions.                                     |
| Through 700px      | Reflow the admin counter table into multi-line rows with assignment and actions accessible. Retain column headers for assistive technology. |
| 761px and wider    | Use the viewport-height staff shell and two counter columns with a larger current-ticket panel.                                             |
| Above 900px        | Place the admin sidebar beside the main section. Show four totals per row above 560px.                                                      |
| Dedicated hardware | Reduce kiosk spacing at heights up to 700px. Center the public call and reserve its space for available-state guidance.                     |

## 6. Component conventions

Use Angular standalone components, native controls, feature CSS and Tailwind’s global base. Follow [route definitions](frontend/src/app/app.routes.ts) and the active `*-shell.html` templates. Compose labelled fields and status badges into forms, tables and panels. Reuse [sign-in](frontend/src/app/shared/sign-in) and the [account menu](frontend/src/app/shared/account-menu) across staff screens.

- Use full-width primary actions at kiosk and counter. Place secondary counter actions side by side where space permits. Use pale red text and border for destructive actions. Target 44px minimum height in admin, 48px at counter and 54px on kiosk.
- Keep labels above inputs, help and validation near the field, and focus visible around the whole credential control. Give icon buttons action-specific accessible names.
- Use the [counter list](frontend/src/app/features/admin/counter-list.html) for assignment, switches and row menus. Use the native counter editor dialog with a dim backdrop and a maximum width of 26rem.
- Show connection progress before live data arrives. Explain disabled requests during reconnection. Distinguish empty, closed and ready states with text. Announce receipt and display changes politely and surface urgent failures as alerts.

### Atomic Design composition

Map QueueDesk components to the following levels:

- Atoms: buttons, inputs, labels, icons and badges.
- Molecules: labelled fields, status indicators,
  summary metrics and ticket information.
- Organisms: counter panels, ticket forms,
  navigation headers and counter lists.
- Templates: kiosk, counter, administration
  and public display layouts.
- Pages: routed views composed from these elements.

Reuse existing components before introducing new ones.
Extract components when reuse, complexity or independent
testing justifies it. Avoid unnecessary abstraction.

Do not restructure existing components solely to match
Atomic Design naming or directory conventions.

## 7. Project verification

From `frontend/`, run the focused spec with `npm test -- --watch=false --include=<spec-path>`, then `npm run lint`, `npm test -- --watch=false` and `npm run build`. Use `npm start` with the backend for interactive checks.

- Inspect 320, 375 or 390, 768, 1024 and 1440 CSS px, short kiosk screens and full-screen displays. Check 200% text size, long names, overflow and action reachability.
- Check keyboard order, visible focus, dialog focus return, live announcements and rendered contrast on navy and white. Exercise hover, active, selected, disabled, pending, empty, error and reconnecting states.

### Browser quality gate

From `frontend/`, run `npm ci` on a fresh checkout. After installing or updating Playwright, run `npx playwright install --only-shell chromium` for the default headless gate. For headed diagnosis, use `npx playwright install chromium` to include the full browser. Playwright caches the binaries per user.

| Command                             | Coverage                                                                                           |
| ----------------------------------- | -------------------------------------------------------------------------------------------------- |
| `npm run test:ui -- kiosk-contrast` | Rendered contrast and axe scans                                                                    |
| `npm run test:ui -- responsive`     | 36 reflow cases and three desktop geometry checks                                                  |
| `npm run test:ui -- keyboard`       | Tab order, focus indicators, validation and credential visibility                                  |
| `npm run test:ui`                   | All browser tests. Append `-- --headed` for interactive diagnosis.                                 |
| `npm run verify:ui`                 | Angular tests, production build and browser suite in order. Run before deploying frontend changes. |
| `npx playwright show-report`        | Latest HTML report, axe findings and failure artifacts                                             |

Playwright starts its own loopback Angular server on port 4287 without the development API proxy. Leave that port free. The browser fixture supplies queue events, two available services and signed-out sessions. It blocks unexpected API calls and writes. The gate runs independently of Docker, staff credentials and PostgreSQL.

The kiosk checks require 4.5:1 for enabled ticket text and the mobile placeholder, and 3:1 for resting field borders against both the field and card. Axe checks applicable WCAG 2.0 and 2.1 A/AA rules at 320px and 1440px on the initial, enabled and validation-error kiosk and both sign-in forms. Violations fail the gate. Review incomplete checks in the attached JSON.

The layout matrix covers `/kiosk`, `/admin` and `/counter/1` at 320, 375, 390, 768, 1024 and 1440 CSS px with 100% and 200% root font size. It checks overflow, clipped content, usable input space, control overlap and action reachability. Keep manual browser zoom, physical device, screen reader and authenticated checks separate.

After a verified application fix, follow the local Docker deployment instructions in `AGENTS.md` and the README. Verify Compose health, the live `/api/queue/state` response, the affected pages and served assets against the build. Record those results separately from isolated browser checks.

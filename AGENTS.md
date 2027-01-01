# AI-native project workflow

## Task workflow

1. Before implementation, state the outcome, acceptance criteria, assumptions, and a small plan.
2. Present the implementation scope and test plan for manual approval before editing application code, configuration, or data schemas.
3. Use `aidlc-feature` for feature delivery, `tdd` for behavior changes, and `defect-resolution` for bug investigation and regression fixes.
4. Follow red-green-refactor: add a failing test, implement the minimum change, run it, then refactor.
5. Request approval before expanding scope, changing public contracts or APIs, modifying shared schemas, or introducing new dependencies.
6. Delegate independent review to `Reviewer`; do not modify files during review.
7. Complete only after focused tests, lint/format checks, builds, migrations verification, and diff verification where applicable.
8. Obtain explicit approval before merge, deployment, destructive operations, or irreversible database changes, except for local Docker deployments authorized under the section below.

## Local Docker deployment

- Automatically deploy every verified application fix to this project's local Docker Compose stack. The user grants standing approval for this action; no additional deployment approval is required. Deploy only after all applicable verification gates have passed. Skip deployment when the user asks to defer it or a required check fails. Report any blocker.
- Follow the README build steps. For UI changes, rebuild Angular and sync the browser assets into Spring Boot before packaging the JAR. Rebuild and start the app with `docker compose up -d --build --no-deps app` against the existing database.
- Verify Compose status and `/api/queue/state`, then check the affected page and confirm its served assets match the new build. Report the local URL and verification result.
- Keep the PostgreSQL volume and data intact. Obtain separate approval for database migrations, destructive operations, and deployments outside local Compose. Git publication requires its own approval.

## Version Control

- Never commit or push automatically. Finishing a feature, fixing a defect, or passing checks grants no publication approval.
- Require explicit user approval for each operation and its scope. “Push the changes” authorizes committing and pushing the current task only. “Commit locally” authorizes only a local commit.
- For publication requests, use [commit-push](.github/skills/commit-push/SKILL.md). If your agent (Codex, Claude Code, or Copilot) cannot discover the skill, read that file directly and follow it before acting.
- Never force-push or bypass Git hooks. All existing review, verification, merge, deployment, and destructive-operation approval gates still apply.

## Project conventions

- This is an Angular, Spring Boot, and PostgreSQL monorepo.
- Discover and preserve the repository's package/module layout instead of assuming a fixed directory name.
- Angular conventions live in `.github/instructions/angular.instructions.md`.
- Spring Boot and API conventions live in `.github/instructions/spring-boot.instructions.md`.
- PostgreSQL and migration conventions live in `.github/instructions/postgresql.instructions.md`.
- Keep frontend, backend, shared contracts, and database changes aligned when an end-to-end feature crosses boundaries.
- Keep implementation minimal and avoid unrelated cleanup or business-feature work.

## Verification policy

- Run the most focused test for the changed behavior first.
- Then run the relevant module checks and the repository quality gates.
- Record exact commands and results.
- Report skipped, unavailable, or environment-dependent verification rather than overstating completion.
- Never treat a passing compile or build alone as sufficient behavior verification.
- Run the full UI quality gate (`npm run verify:ui` from `frontend/`) only when explicitly requested by the user.

## UI Design

For any task involving UI design, implementation,
modification or review:

- Follow [ui-design](.github/skills/ui-design/SKILL.md).
- If the agent cannot discover the skill, read the
  file directly and follow its instructions.
- Respect the project-level `DESIGN.md`.
- If `DESIGN.md` does not exist, initialize it using
  `.github/skills/ui-design/assets/DESIGN.md`.
- Apply the design skill alongside the applicable
  feature or defect workflow.
- Preserve all existing approval and verification gates.

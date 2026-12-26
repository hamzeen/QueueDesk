---
description: "Use when changing PostgreSQL schemas, SQL migrations, JPA mappings, repositories, queries, indexes, constraints, or data transformations. Covers safety and verification."
applyTo: "**/*.sql,**/*migration*,**/*changelog*,**/db/**,**/database/**,**/liquibase/**,**/flyway/**,**/JPA/**"
---

# PostgreSQL conventions

- Discover the migration tool and deployment convention before creating or changing migrations.
- Use explicit names for constraints and indexes when the migration tool or existing codebase does so.
- Define nullability, uniqueness, foreign keys, defaults, and data ownership intentionally.
- Prefer additive or backward-compatible changes when zero-downtime deployment is required.
- Separate application rollout, data backfill, constraint enforcement, and cleanup steps where they must not be combined.
- Never use a destructive migration or irreversible data transformation without explicit approval.
- Avoid large-table rewrites and unbounded backfills; document locking, batching, estimated impact, and rollback.
- Keep JPA mappings and repository queries aligned with migration results.

## Migration safety

- Add tests or verification for forward migration behavior.
- Document rollback or recovery for migrations that are not mechanically reversible.
- Verify migration order, repeatability, and initialization of a clean database.
- Inspect query plans for non-trivial queries and indexes; do not infer production performance from unit tests.
- Protect local and test databases from accidental destructive operations.

## Verification

- Run migration tests against the configured PostgreSQL version or Testcontainers setup.
- Run focused repository/query tests.
- Run relevant backend integration tests and migration verification targets.
- Report data, privilege, container, or environment limitations explicitly.

---
description: "Use when changing Spring Boot applications, REST APIs, services, validation, security, transactions, or backend tests. Covers project conventions and verification."
applyTo: "**/*.java,**/*.kt,**/pom.xml,**/build.gradle,**/build.gradle.kts,**/application*.yml,**/application*.yaml,**/application*.properties"
---

# Spring Boot conventions

- Discover the Maven or Gradle module layout before changing code; preserve package boundaries and existing dependency practices.
- Separate HTTP/API concerns, application/use-case logic, domain behavior, persistence, and infrastructure according to existing architecture.
- Use typed request and response DTOs. Preserve API compatibility and validate inputs at the boundary.
- Apply authorization and security controls consistently at every protected operation.
- Use Spring's transactional and exception-handling abstractions intentionally. Keep transactions short and avoid leaking persistence details across boundaries.
- Prefer constructor injection and existing configuration properties over ad hoc environment access.
- Avoid feature flags, speculative abstractions, and unrelated package moves.
- Treat generated OpenAPI or API artifacts as derived files unless the repository defines a source-of-truth workflow.

## Data and migrations

- Keep JPA/entity mappings aligned with PostgreSQL migrations and existing schema conventions.
- Consider locking, isolation, uniqueness, pagination, nullability, and idempotency for concurrent data operations.
- Request approval before migration changes that are destructive or conflict with zero-downtime deployment requirements.

## Testing

- Use JUnit and the repository's Spring test conventions.
- Test business behavior in focused unit tests and HTTP/transaction behavior in integration tests.
- Use MockMvc or WebTestClient only where the configured stack supports them consistently.
- Use Testcontainers or the configured PostgreSQL test setup for query and constraint behavior that requires a real database.

## Verification

- Run the focused backend test for the changed behavior.
- Run the relevant module test/lint/check target.
- Run the monorepo build or verify target when cross-module contracts could change.
- Report unavailable database or container prerequisites rather than assuming they passed.

---
name: tdd
description: "Use for red-green-refactor test-driven development, Angular component tests, Spring Boot unit and integration tests, and PostgreSQL regression tests."
argument-hint: "Describe the behavior to test"
---

# Red-green-refactor TDD

## Test strategy

- Use the repository's configured Angular runner for component, service, pipe, and guard behavior.
- Prefer Angular Testing Library or the framework's configured test utilities for accessible, behavior-oriented assertions.
- Use JUnit and Spring Boot test support for backend unit and integration behavior.
- Use Testcontainers or the configured PostgreSQL test setup for database behavior that depends on real SQL semantics.
- Use Playwright or the configured E2E tool for real cross-layer user flows.
- Prefer behavior assertions over implementation details and implementation-specific mocks.

## Cycle

1. **Red:** Add the smallest test that proves the acceptance criterion and confirm it fails for the intended reason.
2. **Green:** Implement only enough behavior to pass; avoid unrelated refactoring.
3. **Refactor:** Improve names, structure, and duplication while keeping tests green.
4. **Verify:** Re-run the focused test, then relevant module gates and monorepo gates.

## Boundary guidance

- Angular unit tests should verify component and service behavior without hiding HTTP contract defects.
- Angular HTTP tests and Spring MockMvc/WebTestClient tests should verify the agreed API contract.
- Spring Data tests should use the repository's real database testing setup when query semantics, constraints, or transactions matter.
- PostgreSQL migrations should be tested for forward success and the intended rollback/recovery strategy.
- Mock external systems only at a stable boundary; do not mock the PostgreSQL behavior under test.

## Commands

Discover exact commands from the repository manifests. Common examples are:

```sh
npm test -- --watch=false
npm run test
npm run lint
npm run build
./mvnw test
./mvnw verify
./gradlew test
./gradlew check
```

Before completion, run the smallest relevant test, then the surrounding module suite and project quality gates.

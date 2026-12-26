---
name: defect-resolution
description: "Use when investigating bugs, regressions, unexpected behavior, failing tests, or state inconsistencies across Angular, Spring Boot, and PostgreSQL."
---

# Defect resolution

## 1. Reproduce

- Establish expected and actual behavior.
- Identify reliable reproduction steps.
- Collect relevant evidence before modifying code.

## 2. Diagnose

- Identify the root cause rather than treating symptoms.
- Inspect related components, state transitions, persistence, and integration boundaries.
- Avoid speculative fixes.

## 3. Manual approval gate

Before modifying code for a defect that extends beyond a direct, narrowly approved correction, present the diagnosis, impact, proposed fix, and regression-test plan and obtain approval.

## 4. Regression test

- Create a failing test that reproduces the defect.
- Use the appropriate Angular, Spring Boot, PostgreSQL, integration, or browser testing level.
- Confirm that the test fails for the intended reason.

## 5. Correct

- Implement the smallest root-cause correction.
- Preserve unrelated functionality.
- Follow existing scope control guidelines.
- Request approval before public contract, dependency, shared schema, or scope changes.

## 6. Verify

- Confirm the regression test passes.
- Run related tests and project quality gates.
- Verify the original reproduction steps.
- Check affected Angular, backend, and database boundaries when relevant.

## 7. Learn

- Identify why existing verification missed the defect.
- Report any reusable prevention opportunity.
- Propose harness improvements only when justified.
- Do not modify the harness without approval.

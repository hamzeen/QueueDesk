---
name: aidlc-feature
description: "Use for requirements analysis, implementation planning, feature delivery, and verification in this Angular, Spring Boot, and PostgreSQL monorepo. Triggers include implement, build feature, planning, requirements, acceptance criteria, and completion."
argument-hint: "Describe the feature or change to implement"
---

# AI-native feature workflow

## Scope control

- Resolve defects directly affecting the current feature.
- Document unrelated technical debt separately.
- Request approval before expanding implementation scope, changing public contracts, or introducing dependencies.
- Request approval before implementation begins after requirements and planning are complete.

## 1. Requirements

Before editing, state:

- User-visible and system-visible outcome
- Acceptance criteria
- In-scope and out-of-scope behavior
- Relevant Angular routes/components/services
- Relevant Spring Boot endpoints/services/domain behavior
- Relevant PostgreSQL entities, migrations, indexes, and data constraints
- Security, authorization, accessibility, responsiveness, and performance considerations
- Assumptions and unknowns

Ask a concise clarification only when ambiguity could materially change the implementation.

## 2. Implementation plan

Produce a small plan with:

- Files/modules likely to change
- Test cases to add first
- Implementation steps
- Verification commands
- Migration and rollback concerns
- Risks and compatibility concerns

Use the todo list for multi-step work and keep one step in progress.

## 3. Manual approval gate

Present the requirements, plan, test strategy, and affected boundaries. Do not edit application code, configuration, dependencies, or database schemas until the user approves the scope.

## 4. TDD

Use the `tdd` skill. Write the smallest meaningful failing test, run it, implement the behavior, run it again, then refactor.

## 5. Implementation

- Consult the repository conventions and framework instructions relevant to each changed layer.
- Make the smallest coherent change that satisfies acceptance criteria.
- Preserve existing conventions and avoid unrelated cleanup.
- Add or update tests as behavior changes.
- When a defect within the approved scope is identified during implementation, review, or verification, follow the `defect-resolution` skill before continuing.
- Request approval before dependency changes, contract changes, shared schema changes, scope expansion, or irreversible operations.

## 6. Independent review

Delegate diff review to the `Reviewer` subagent. It checks acceptance criteria, Angular behavior, Spring Boot correctness, PostgreSQL safety, security, tests, accessibility, and unintended changes.

## 7. Verification

Run focused checks first, then relevant module gates and monorepo gates. Use commands discovered from the repository's build and test configuration, for example:

```sh
npm test -- --watch=false
npm run lint
npm run build
./mvnw test
./mvnw verify
```

Do not assume Maven/Gradle or npm scripts; confirm the repository configuration and report the exact commands used.

Only claim completion after reporting command results and noting unresolved limitations.

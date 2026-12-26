---
description: "Use when changing Angular components, templates, routing, state, services, or frontend styles. Covers project conventions and verification."
applyTo: "**/*.ts,**/*.html,**/*.scss,**/*.css,**/*.spec.ts,angular.json,package.json"
---

# Angular conventions

- Discover the Angular workspace structure before adding code; preserve existing standalone/component module, routing, and state patterns.
- Prefer strongly typed APIs and strict TypeScript. Avoid `any` and `as` casts that hide contract errors.
- Keep components focused on presentation and orchestration. Put reusable business logic and API access in typed services or established state abstractions.
- Prefer reactive patterns and explicit subscriptions; clean up resources and avoid unnecessary or stale state.
- Keep routes, route guards, resolvers, and lazy-loading consistent with the existing application structure.
- Use semantic HTML, accessible names, keyboard interaction, visible focus, and Angular accessibility bindings.
- Prefer existing design-system or component conventions. Preserve responsive layout behavior and avoid overflow.
- Keep templates readable; move complex expression logic into typed component code.
- Use Angular HTTP abstractions and interceptors consistently. Model loading, empty, error, and stale-data states deliberately.

## Testing

- Use the repository's configured Angular test runner and test utilities.
- Prefer behavior assertions over implementation details.
- Test templates through accessible roles and labels, user-visible state, and emitted behavior.
- Test HTTP and routing boundaries with the smallest realistic integration setup.
- For browser flows, use the configured Playwright or E2E tooling rather than extending brittle unit mocks.

## Verification

- Run the focused Angular test for the changed behavior.
- Run the relevant formatter/linter and frontend unit-test suite.
- Run the Angular build or type-check target used by the monorepo.
- Verify desktop and mobile behavior when UI changes are present.
- Report visual or browser verification that could not be performed.

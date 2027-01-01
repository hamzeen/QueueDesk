---
name: ui-design
description: Design, implement, modify, and review web application interfaces using a reusable, framework-agnostic design workflow. Use for new screens, frontend components, responsive layouts, design systems, visual refinements, accessibility reviews, and project DESIGN.md initialization or updates. Enforce WCAG 2.1 AA, mobile-first adaptive layouts, Atomic Design composition, semantic design tokens, and project-specific visual identity.
---

# UI Design Harness

Version 1.0 — framework-agnostic baseline.

## Before changing UI

1. Read applicable project instructions and locate the nearest relevant DESIGN.md; start with the project root. Inspect existing screens, styles, design tokens, and components before making changes.
2. If no DESIGN.md exists and the task establishes or changes the design system, initialize it using [the project template](assets/DESIGN.md). Preserve existing visual conventions; label unknown choices as TBD. Ask about material brand or layout decisions if necessary. For small changes without a design spec, use existing conventions and flag the missing document rather than creating unsolicited configuration.
3. Treat the project DESIGN.md as the visual-identity contract, not a substitute for the mandatory engineering standards below. Where preferences conflict with accessibility, choose an accessible alternative and report it. Do not imitate another product's distinctive interface; use references to inform an original design.
4. Reuse existing approved components and tokens. Keep changes within the requested scope; do not restructure the project or install dependencies merely to satisfy this skill.

## Mandatory design standards

### Accessibility — WCAG 2.1 Level AA

- Ensure normal text contrast of at least 4.5:1 and large text at least 3:1 (large means 18pt regular or 14pt bold, or equivalent).
- Ensure meaningful graphical content and visual cues necessary to identify controls or their states have at least 3:1 contrast against relevant adjacent colors, subject to WCAG exceptions.
- Validate actual rendered foreground/background combinations, including opacity, overlays, gradients, hover, focus, active, selected, error, and supported themes. Do not assume a palette alone establishes compliance. Keep disabled controls understandable; apply the appropriate inactive-control exceptions.
- Use semantic elements, programmatic labels, meaningful alternatives for informative images, accessible names for icon-only controls, keyboard operability, visible focus, appropriate focus management, and non-color status cues. Respect reduced-motion preferences where relevant.
- Support 200% text resizing and WCAG reflow at an equivalent 320 CSS px viewport, except inherently two-dimensional content where appropriate. Prefer comfortable touch targets (44 x 44 CSS px is a design preference, not a WCAG 2.1 AA minimum).
- Use existing accessibility test tools when available. Automated checks cannot establish full WCAG compliance. Do not claim compliance if relevant checks were not performed.

### Mobile-first, then adaptive

- Start with usable small-screen layout, readable content and reachable primary actions; progressively enhance for wider viewports.
- Use fluid dimensions, flexible grids, suitable wrapping, and content-driven min-width breakpoints. Follow existing framework and project conventions.
- Adapt navigation, dense tables, forms, sidebars, and action placement where needed without losing functionality. Avoid unnecessary horizontal overflow.
- Test at 320, 375/390, 768, 1024 and 1440 CSS px as representative widths when applicable; test specialized kiosk or desktop modes if the project requires them. Don't impose a handset form factor on dedicated hardware when its requirements differ.

### Atomic Design and composition

- Atoms: primitive controls and display elements (buttons, inputs, icons, badges).
- Molecules: small purposeful combinations of primitives (labelled input, search field, status summary).
- Organisms: significant composed UI sections (navigation, queue table, toolbar).
- Templates: reusable page structures and content placement.
- Pages: application screens with real content, state and behavior.
- Reuse and compose when useful; do not create components or folders solely to satisfy a taxonomy. Keep existing feature-based organization where appropriate; avoid premature abstraction, duplicated markup, duplicated state, and coupling generic primitives to domain logic.
- Use clear component inputs, variants and interaction states; respect project conventions for responsibility and data flow.

### Project identity and tokens

- Use project-defined semantic tokens for primary/on-primary, surfaces, text, boundaries, focus, feedback, typography, spacing, radii and elevation.
- Implement tokens using existing CSS variables, theme system or framework-native design tokens. Avoid hardcoded visual values in components when an equivalent token exists. Add tokens only when genuinely reusable.
- Preserve the project's brand identity, intended density, typography, imagery and visual hierarchy. Brand preferences may vary by project but cannot weaken accessibility standards.
- Provide predictable states: default, hover, focus, active, selected, disabled, loading, empty and error as applicable. Prefer clear, purposeful UI copy and avoid redundant decoration.

## Implementation and verification

1. Identify the affected screens and reusable components. Apply the smallest coherent change; do not redesign unrelated UI.
2. Implement against the existing design tokens and layout conventions. Ensure interactions actually work.
3. Run existing lint, build, unit/component and relevant UI tests. If browser rendering is available, inspect actual layouts at representative widths, check overflow, keyboard interaction, visible focus, states and contrast against actual backgrounds. Verify both themes when supported.
4. Use existing automated accessibility or visual regression tools if configured. If absent, perform available manual checks and report what remains unverified. Do not silently introduce new test packages or claim tests ran when they did not.
5. Report changes, reuse, validation results, outstanding accessibility or responsive issues, and non-obvious design decisions. Distinguish verified checks from assumptions.

## Evolution

Keep the shared skill independent of brands and frameworks. Keep brand and layout preferences in each project's DESIGN.md. When introducing automated validators later, use small deterministic scripts and expose their execution and results. Do not silently migrate a project's design system or tooling.

Standards: [WCAG 2.1](https://www.w3.org/TR/WCAG21/); [Atomic Design methodology](https://atomicdesign.bradfrost.com/chapter-2/).

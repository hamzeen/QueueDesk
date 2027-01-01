# Project Design Specification

Template version: 1.0
Project: TBD
Design harness version: 1.0

> Replace TBD values with approved project decisions. Retain established conventions in existing projects. This file configures visual identity and design preferences; mandatory accessibility and engineering standards remain in the shared UI design skill.

## 1. Visual identity and design principles

- Brand / organization: TBD
- Product purpose and primary users: TBD
- Visual direction (e.g. calm, functional, editorial): TBD
- Density: TBD (compact / comfortable / spacious)
- Visual references: TBD (inspiration only; develop a distinct identity)
- Design priorities and anti-patterns: TBD

## 2. Semantic color palette

Define values in the project's existing token/theme implementation. Record the source of truth and supported themes here. Validate all intended foreground/background combinations to WCAG 2.1 AA.

Token source: TBD
Supported themes: TBD

| Semantic token | Light | Dark (if supported) | Role |
|---|---|---|---|
| color-primary | TBD | TBD | Main interactive accent |
| color-on-primary | TBD | TBD | Text or icons on primary |
| color-secondary | TBD | TBD | Secondary brand accent |
| color-on-secondary | TBD | TBD | Text or icons on secondary |
| color-background | TBD | TBD | Page canvas |
| color-surface | TBD | TBD | Cards and panels |
| color-text | TBD | TBD | Primary text |
| color-text-muted | TBD | TBD | Secondary text |
| color-border | TBD | TBD | Necessary control boundaries |
| color-focus | TBD | TBD | Visible focus indication |
| color-success | TBD | TBD | Success state |
| color-on-success | TBD | TBD | Foreground on success surface |
| color-warning | TBD | TBD | Warning state |
| color-on-warning | TBD | TBD | Foreground on warning surface |
| color-error | TBD | TBD | Error state |
| color-on-error | TBD | TBD | Foreground on error surface |

Add hover, active, subtle feedback surfaces and other tokens only when required. Don't use any undefined token. Use color plus text/icons for status.

## 3. Typography

| Role | Family | Size / line-height | Weight |
|---|---|---|---|
| Display | TBD | TBD | TBD |
| Page title | TBD | TBD | TBD |
| Section heading | TBD | TBD | TBD |
| Body | TBD | TBD | TBD |
| Label | TBD | TBD | TBD |
| Supporting text | TBD | TBD | TBD |

Use a predictable content hierarchy. Keep text legible at narrow widths, and do not suppress user text resizing.

## 4. Layout, spacing and elevation

- Base spacing unit and scale: TBD
- Container widths and page padding: TBD
- Grid and density preferences: TBD
- Border radius scale: TBD
- Border and elevation styles: TBD
- Icon and imagery style: TBD

## 5. Responsive design

Default layout: mobile-first. Progressively adapt the interface to larger widths.

| Viewport / mode | Project-specific behavior |
|---|---|
| Mobile | TBD |
| Tablet | TBD |
| Desktop | TBD |
| Dedicated kiosk / other modes (if applicable) | TBD |

- Breakpoints and navigation adaptations: TBD
- Dense data / table strategy: TBD
- Touch and pointer interactions: TBD

## 6. Component conventions

- Component library and location: TBD
- Existing framework and composition conventions: TBD
- Buttons and variants: TBD
- Form fields and validation: TBD
- Cards, tables and navigation: TBD
- Dialogs and notifications: TBD
- Loading, empty and error states: TBD

Use Atomic Design composition in a manner consistent with the existing codebase. Prefer shared tokens and components; avoid artificial layers and unnecessary duplication.

## 7. Project verification

- Project lint/build/test commands: TBD
- Accessibility checks and tooling: TBD
- Target viewports and device modes: TBD
- Theme and component-state checks: TBD
- Visual regression tooling (if configured): TBD

Record project-specific exceptions or constraints transparently; they cannot waive applicable accessibility standards.

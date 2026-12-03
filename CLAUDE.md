# blueprism

Thin SitePrism-style page-object DSL for Playwright. Core is src/index.ts only.

## Design rules

- Stay thin: every element resolves to a plain Playwright `Locator`. Do not add wrapper
  methods that duplicate Locator behavior; AI agents should only need Playwright knowledge.
- Functions and objects only (`page`, `section`, `sections`, `schema`); no classes.
- New API surface needs a clear reason and a type-level test in tests/types.check.ts.
- `playwright-core` is a type-only peer dependency; the library has no runtime dependencies.

## Commands

- pnpm test — Playwright specs (tests/*.spec.ts) against fixtures/server.ts
- pnpm typecheck — tsc, including the @ts-expect-error checks in tests/types.check.ts
- pnpm lint / pnpm lint:fix — oxlint + oxfmt (tabs, double quotes, semicolons, 100 cols)
- pnpm build — tsdown, ESM + CJS
- pnpm scrape — examples/scrape.ts

## Workflow

Feature branch, PR, squash merge. CI's `ci-passed` job is the required check.
Public artifacts (PRs, commits, issues) are written in English.

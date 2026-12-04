# blueprism

Thin SitePrism-style page-object DSL for Playwright. Core is src/index.ts only.

## Design rules

- Stay thin: elements, sections, collections and page objects are all Playwright `Locator`s
  (sections are Proxies that add child elements). Do not add wrapper methods that duplicate
  Locator behavior; AI agents should only need Playwright knowledge.
- Every resolved Locator gets `describe("<Page>.<path>")` so failures name the element.
- Functions and objects only (`definePage`, `section`, `sections`, `param`, `schema`); no classes.
- Schema keys may not shadow Locator methods or page-object members (`Checked<S>` in src).
- New API surface needs a clear reason and a type-level test in tests/types.check.ts.
- `playwright-core` is a type-only, optional peer dependency (so npm reuses the user's Playwright copy); the library has no runtime dependencies.

## Docs

User docs: README.md, docs/{guide,api,recipes,performance}.md, llms.txt, site/. Each snippet in docs/recipes.md
has a copy in tests/recipes.spec.ts; keep them in sync. Update docs/api.md for any API change.

## Commands

- pnpm test — Playwright specs (tests/*.spec.ts) against fixtures/server.ts
- pnpm typecheck — tsc, including the @ts-expect-error checks in tests/types.check.ts
- pnpm lint / pnpm lint:fix — oxlint + oxfmt (tabs, double quotes, semicolons, 100 cols)
- pnpm build — tsdown, ESM + CJS
- pnpm scrape — examples/scrape.ts
- site/build.sh — assembles the Pages site (site/index.html, llms.txt, llms-full.txt from README + docs/) into _site/
- pnpm mutation — Stryker mutation testing of src/index.ts with the Playwright suite (~4-5 min; CI splits it into three line-range shards in mutation.yml, each breaking below 95%)
- pnpm bench — micro-benchmark of DSL overhead vs hand-written Locators (bench/locators.ts)
- pnpm check:package — after build: publint --strict, attw, ESM/CJS smoke test, tarball file list, npm consumer type-check on the oldest supported Playwright (tests/package/dist.check.mjs, needs network)
- pnpm changeset — add a changeset for any user-visible change

## Workflow

Feature branch, PR, squash merge. CI's `ci-passed` job is the required check.
Releases: changesets + release.yml (npm Trusted Publishing with provenance, no token). Pre-1.0,
breaking changes and features are minor, fixes are patch. See docs/releasing.md.
Public artifacts (PRs, commits, issues) are written in English.

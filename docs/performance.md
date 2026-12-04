# Performance and testing

## What blueprism costs

blueprism runs only in your test process. It builds Locators, which Playwright does without
talking to the browser, and it never adds a browser round trip: a click on `p.header.search` sends
the same protocol messages as a click on the hand-written Locator.

`pnpm bench` measures the client-side cost. One run on a 4-core cloud container (Node 22, median of
7 rounds of 20,000 iterations):

| Operation                                                              | blueprism | hand-written Locator |
| ---------------------------------------------------------------------- | --------: | -------------------: |
| create a page object                                                   |   0.15 µs |                    — |
| `ProductsPage(page).heading`                                           |    0.5 µs |               0.2 µs |
| `ProductsPage(page).header.search`                                     |    1.1 µs |               0.4 µs |
| `ProductsPage(page).products.nth(1).price`                             |    1.0 µs |               0.2 µs |
| `ProductsPage(page).productNamed("Mug").price`                         |    1.1 µs |               0.5 µs |
| `ProductsPage(page).products.filter({ hasText: "Mug" }).first().price` |    2.5 µs |                    — |
| 10 reads of `p.header.search` on one object                            |    1.5 µs |                    — |
| one `isVisible()` round trip to the browser                            |  1,110 µs |             1,110 µs |

The extra microseconds are about 0.1% of a single browser round trip, and a test does many
round trips. The DSL cost does not show up in test run time.

How it stays small:

- A wrapper is one Proxy whose handler holds its state; the handler's `get` and the collection and
  page-object methods are shared functions, and the read cache is created on first read.
- Each page object resolves a child once and then returns the same object, so repeated reads are a
  map lookup (`p.header === p.header`).
- The check that schema keys do not shadow Locator members runs once per definition, not once per
  page object.
- Locators are created lazily: a page object with fifty elements builds only the ones you read.

To compare a change, run `pnpm bench` on both sides a few times, alternating, and compare medians.
The numbers vary between machines; the ratios are what to watch.

## Testing

- **Real browser.** `pnpm test` runs Playwright specs against a small fixture shop
  (`fixtures/server.ts`). [tests/recipes.spec.ts](../tests/recipes.spec.ts) runs a copy of each
  snippet in the recipes page.
- **Types.** `pnpm typecheck` compiles [tests/types.check.ts](../tests/types.check.ts), where each
  `@ts-expect-error` proves the type checker rejects a mistake.
- **Mutation testing.** `pnpm mutation` runs [Stryker](https://stryker-mutator.io): it changes
  `src/index.ts` in small ways (flips a condition, empties a string, drops a branch) and checks
  that some test fails for each change. Changes that the TypeScript compiler rejects are skipped.
  The score is 100% today, and the Mutation workflow fails a pull request below 95%. A local run
  takes 4 to 5 minutes. CI always runs every mutant, because the Playwright suite runs as one
  command and Stryker cannot tell which tests a change affects, so it splits `src/index.ts` into
  three line ranges that run as parallel jobs, each of which must reach 95% on its own. The HTML
  reports are uploaded as the `mutation-report-<lines>` artifacts.

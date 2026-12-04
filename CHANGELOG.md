# blueprism

## 0.2.0

### Minor Changes

- [#14](https://github.com/paveg/blueprism/pull/14) [`ccb07cb`](https://github.com/paveg/blueprism/commit/ccb07cbf577ff2fb024de36e723c413e4db11ebd) Thanks [@paveg](https://github.com/paveg)! - `param()` takes an optional schema, so an element picked by argument has child elements: `p.card("Mug").price`, described as `Page.card("Mug").price`. Filtered collections are described with their options (`Page.cards.filter({ hasText: "Mug" })[0]`, `has` / `hasNot` Locators by their own description). New type export `PageObjectOf<typeof Page>` names a page object type for helpers and fixtures.

  Page objects, sections and collections are cheaper to build: creating a page object is about 5x faster, and `nth` / `filter` chains about 2x, with no change in behavior.

## 0.1.1

### Patch Changes

- [#9](https://github.com/paveg/blueprism/pull/9) [`f08481b`](https://github.com/paveg/blueprism/commit/f08481bbc79f0331d31dc301b9ee0fb09d70a108) Thanks [@paveg](https://github.com/paveg)! - Link the npm page to the documentation site (https://paveg.github.io/blueprism/) instead of the GitHub README.

## 0.1.0

### Minor Changes

- [#7](https://github.com/paveg/blueprism/pull/7) [`9d1ae02`](https://github.com/paveg/blueprism/commit/9d1ae02aafe92dba864f3db3325839923b6d8628) Thanks [@paveg](https://github.com/paveg)! - First release on npm. `definePage`, `section`, `sections`, `param` and `schema` describe a page once
  and return plain Playwright `Locator`s, each described by its path in the definition
  (`ProductsPage.products[1].name`). ESM and CommonJS builds with type declarations, no runtime
  dependencies, Playwright 1.53+ on Node.js 22+ or Playwright 1.65+ on Bun 1.4.3+.

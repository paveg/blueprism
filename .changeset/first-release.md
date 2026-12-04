---
"blueprism": minor
---

First release on npm. `definePage`, `section`, `sections`, `param` and `schema` describe a page once
and return plain Playwright `Locator`s, each described by its path in the definition
(`ProductsPage.products[1].name`). ESM and CommonJS builds with type declarations, no runtime
dependencies, Playwright 1.53+ on Node.js 22+ or Playwright 1.65+ on Bun 1.4.3+.

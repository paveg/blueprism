<div align="center">

# blueprism

**Page objects for Playwright, declared as data.**<br>
Describe a page once. Get plain Playwright `Locator`s back, named after where they live.

[![npm](https://img.shields.io/npm/v/blueprism.svg)](https://www.npmjs.com/package/blueprism)
[![CI](https://github.com/paveg/blueprism/actions/workflows/ci.yml/badge.svg)](https://github.com/paveg/blueprism/actions/workflows/ci.yml)
[![Mutation](https://github.com/paveg/blueprism/actions/workflows/mutation.yml/badge.svg)](https://github.com/paveg/blueprism/actions/workflows/mutation.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

[Website](https://paveg.github.io/blueprism/) · [Quick start](#quick-start) · [Guide](docs/guide.md) ·
[API](docs/api.md) · [Recipes](docs/recipes.md) · [Performance and testing](docs/performance.md)

</div>

```ts
export const ProductsPage = definePage(
	"/products",
	{
		search: (r) => r.getByRole("searchbox"),
		products: sections("article.product", {
			name: (r) => r.getByRole("heading"),
			addToCart: (r) => r.getByRole("button", { name: "Add to cart" }),
		}),
	},
	{ name: "ProductsPage" },
);

const p = await ProductsPage(page).load();
await p.products.filter({ hasText: "Mug" }).first().addToCart.click();
await expect(p.products.name).toHaveText(["Ceramic Mug", "Linen Apron", "Brass Bookmark"]);
```

```
Error: expect(locator).toHaveText(expected) failed
Locator:  ProductsPage.products.name
```

## Why blueprism

|                                  |                                                                                                                                                        |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 🎯 **Nothing new to learn**      | Every element, section, collection and page object _is_ a Playwright `Locator`. `click`, `fill`, `expect(...)`, `filter`, `and`: all as you know them. |
| 🏷️ **Failures say where**        | Each Locator is described by its path in the definition, so errors and traces read `ProductsPage.products[1].name`, not a CSS selector.                |
| 🧭 **One map of the site**       | Definitions are plain objects you can read, import and inspect. People and AI agents learn the page without opening the DOM.                           |
| 🛡️ **Typed end to end**          | Typos in element names, wrong `param` arguments and keys that would shadow a Locator method are compile errors.                                        |
| 🔁 **Tests and scraping**        | The same definitions work in `@playwright/test` specs and in plain `playwright` scripts.                                                               |
| 🪶 **Small and dependency-free** | One file, about 2.5 kB gzipped, no runtime dependencies. Functions and objects only: no classes, no base page to extend.                               |

## Install

```sh
npm install -D blueprism      # or: pnpm add -D blueprism / yarn add -D blueprism
bun add -d blueprism          # Bun, no Node.js needed
```

blueprism needs Playwright 1.53 or later (`@playwright/test` or `playwright`) and either Node.js 22
or later or Bun 1.4.3 or later. blueprism itself has no runtime dependencies, so it runs wherever
Playwright runs.

### With Bun

Playwright 1.65 and later run under Bun. If Node.js is also installed, pass `--bun`, or `bunx`
starts Playwright on Node.js:

```sh
bun add -d blueprism @playwright/test
bunx --bun playwright install chromium
bunx --bun playwright test
```

CI runs the whole suite and the scraping example this way on a runner with Node.js removed.
Playwright's own limits under Bun apply. Among others: there is no watch mode, `--tsconfig` and
tsconfig JSX options have no effect, and error messages name the bare method (`click: Timeout`
rather than `locator.click: Timeout`). See the
[Playwright release notes](https://playwright.dev/docs/release-notes) for the full list.

## Quick start

**1. Describe the page.** A finder is a CSS string or a function that builds a Locator.

```ts
// pages.ts
import { definePage, param, section, sections } from "blueprism";

export const ProductsPage = definePage(
	"/products",
	{
		header: section(".site-header", {
			search: (r) => r.getByRole("searchbox", { name: "Search products" }),
			cartCount: (r) => r.getByLabel("Cart items"),
		}),
		heading: (r) => r.getByRole("heading", { level: 1 }),
		products: sections("article.product", {
			name: (r) => r.getByRole("heading"),
			price: ".price",
			addToCart: (r) => r.getByRole("button", { name: "Add to cart" }),
		}),
		// pick one by argument; with a schema, it has children: p.productNamed("Mug").price
		productNamed: param(
			(r, name: string) => r.locator("article.product").filter({ hasText: name }),
			{
				price: ".price",
			},
		),
	},
	{ name: "ProductsPage", expected: ["heading", "products"] },
);

export const ProductPage = definePage("/products/:id", {
	price: ".price",
	stock: ".specs dd",
});
```

**2. Use it.** Call the definition with a Playwright `Page`. `load()` navigates and waits for the `expected` elements.

```ts
// shop.spec.ts
import { expect, test } from "@playwright/test";
import { ProductPage, ProductsPage } from "./pages";

test("add a mug to the cart", async ({ page }) => {
	const p = await ProductsPage(page).load();

	await p.header.search.fill("mug");
	await expect(p.products).toHaveCount(3);
	await p.products.first().addToCart.click();
	await expect(p.header.cartCount).toHaveText("1");
	await expect(p.productNamed("Linen Apron")).toContainText("Sold out");

	await ProductPage(page).load({ id: 3 }, { query: { ref: "list" } }); // /products/3?ref=list
	await expect(page).toHaveURL(ProductPage.pattern);
});
```

That is the whole idea. The [guide](docs/guide.md) walks through each building block.

## The building blocks

| You write                                 | You get                                                                                                      |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `".price"` or `(r) => r.getBy...()`       | a `Locator` searched inside its parent                                                                       |
| `section(scope, schema)`                  | the scope `Locator`, with its children as properties                                                         |
| `sections(scope, schema)`                 | a `Locator` over every item; `nth` / `first` / `last` / `filter` / `all` give items that keep their children |
| `param((r, ...args) => Locator, schema?)` | a function: `p.productNamed("Mug")`; with a schema, its result has children: `p.productNamed("Mug").price`   |
| `schema({...})`                           | the same object, typed for reuse across pages                                                                |
| `definePage(url, schema, options)`        | a definition; call it with a `Page` to get the page object (the `:root` Locator plus `load` and `isCurrent`) |

Full signatures and types are in the [API reference](docs/api.md).

## Coming from class-based page objects

```ts
// Before: a class per page, a getter per element, and methods that wrap Locator calls
class ProductsPage {
	constructor(private page: Page) {}
	get products() {
		return this.page.locator("article.product");
	}
	productName(i: number) {
		return this.products.nth(i).getByRole("heading");
	}
	async addToCart(i: number) {
		await this.products.nth(i).getByRole("button", { name: "Add to cart" }).click();
	}
}

// After: the structure is data, and the Playwright API does the rest
const ProductsPage = definePage("/products", {
	products: sections("article.product", {
		name: (r) => r.getByRole("heading"),
		addToCart: (r) => r.getByRole("button", { name: "Add to cart" }),
	}),
});
await p.products.nth(1).addToCart.click();
```

Multi-step flows such as "log in" become plain functions that take a page object. See [Recipes](docs/recipes.md).

## For AI agents

A blueprism definition is a compact, typed description of a page. An agent that knows Playwright
can read `pages.ts` and drive the site with `p.header.search.fill(...)` without exploring the DOM,
and failures name the element it used. [llms.txt](llms.txt) summarizes the library for tools that
read one file.

## Quality

The suite runs in a real browser against a fixture shop. [Stryker](https://stryker-mutator.io)
mutation testing runs on every pull request that touches the source or tests and fails below a
95% score; it is at 100%
today. A benchmark measures what the DSL costs over hand-written Locators: about 1 to 4 µs per
access, next to roughly 1.5 ms for one browser round trip. Details are in
[Performance and testing](docs/performance.md).

## Development

```sh
pnpm install
pnpm exec playwright install chromium
pnpm test       # Playwright specs against a local fixture shop
pnpm typecheck  # includes type-level tests
pnpm lint
pnpm mutation   # Stryker mutation testing (3 to 4 minutes)
pnpm bench      # DSL overhead vs hand-written Locators
pnpm scrape     # scraping example using the same definitions
pnpm build
```

## Acknowledgements

blueprism is inspired by [SitePrism](https://github.com/site-prism/site_prism), the page-object
DSL for Capybara in Ruby. Its `element`, `section` and `sections` ideas are carried over here as
plain functions that return Playwright `Locator`s. blueprism shares no code with SitePrism.

## License

MIT

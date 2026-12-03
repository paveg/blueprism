# blueprism

A thin, [SitePrism](https://github.com/site-prism/site_prism)-style page-object DSL for [Playwright](https://playwright.dev).

Declare a page's structure once (elements, nested sections, repeated sections, URL) and get **plain Playwright `Locator`s** back. There is no wrapper API to learn: anything you can do with a `Locator`, you do directly. Definitions are functions and objects, not classes.

The page definition doubles as a map of the site that both people and AI agents can read without opening the DOM.

> Status: prototype (0.0.0). Not published to npm yet.

## Define

```ts
import { page, schema, section, sections } from "blueprism";

// A reusable section schema
export const ProductCard = schema({
	name: (r) => r.getByRole("heading"),
	price: ".price", // a string is passed to root.locator(...)
	tags: ".tags li", // one Locator can match many elements
	addToCart: (r) => r.getByRole("button", { name: "Add to cart" }),
});

export const ProductsPage = page("/products", {
	header: section(".site-header", {
		search: (r) => r.getByRole("searchbox"),
	}),
	heading: (r) => r.getByRole("heading", { level: 1 }),
	products: sections("article.product", ProductCard),
});

export const ProductPage = page("/products/:id", {
	product: section("article.product", ProductCard),
	stock: ".specs dd",
});
```

## Use

```ts
const p = await ProductsPage(pwPage).load();

await p.header.search.fill("mug"); // Locator
await expect(p.products.first().name).toHaveText("Ceramic Mug");
await p.products.filter({ hasText: "Mug" }).first().addToCart.click();

for (const card of await p.products.all()) {
	console.log(await card.price.innerText());
}

await ProductPage(pwPage).load({ id: 3 }); // fills :id, then goto
```

The same definitions work in `@playwright/test` specs and in plain `playwright` scraping scripts.

## API

The whole surface beyond Playwright itself:

| On                        | API                                                                    |
| ------------------------- | ---------------------------------------------------------------------- |
| page object               | `load(params?)`, `isCurrent()`, `page`, `$` (the `:root` Locator)      |
| `section(scope, schema)`  | its elements, plus `$` (the scope Locator)                             |
| `sections(scope, schema)` | `$`, `nth(i)`, `first()`, `last()`, `filter(opts)`, `all()`, `count()` |
| page definition           | `.url`, `.schema` (plain data)                                         |

A finder is either a string (passed to `root.locator`) or a function `(root: Locator) => Locator`.

Typos in element names, or treating `sections` as a single section, are type errors (see `tests/types.check.ts`).

## Development

```sh
pnpm install
pnpm exec playwright install chromium
pnpm test       # Playwright specs against a local fixture shop
pnpm typecheck  # includes type-level tests
pnpm scrape     # scraping example using the same definitions
pnpm lint
pnpm build
```

## License

MIT

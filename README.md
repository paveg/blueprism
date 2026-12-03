# blueprism

A thin, [SitePrism](https://github.com/site-prism/site_prism)-style page-object DSL for [Playwright](https://playwright.dev).

Declare a page's structure once (elements, nested sections, repeated sections, URL) and get **plain Playwright `Locator`s** back. There is no wrapper API to learn: anything you can do with a `Locator`, you do directly. Definitions are functions and objects, not classes.

The page definition doubles as a map of the site that both people and AI agents can read without opening the DOM.

> Status: prototype (0.0.0). Not published to npm yet.

## Define

```ts
import { definePage, param, schema, section, sections } from "blueprism";

// A reusable section schema
export const ProductCard = schema({
	name: (r) => r.getByRole("heading"),
	price: ".price", // a string is passed to root.locator(...)
	tags: ".tags li", // one Locator can match many elements
	addToCart: (r) => r.getByRole("button", { name: "Add to cart" }),
});

export const ProductsPage = definePage(
	"/products",
	{
		header: section(".site-header", {
			search: (r) => r.getByRole("searchbox"),
		}),
		heading: (r) => r.getByRole("heading", { level: 1 }),
		products: sections("article.product", ProductCard),
		// An element that takes arguments
		productNamed: param((r, name: string) =>
			r.locator("article.product").filter({ hasText: name }),
		),
	},
	// name: prefix for error messages; expected: what load() waits for
	{ name: "ProductsPage", expected: ["heading", "products"] },
);

export const ProductPage = definePage("/products/:id", {
	product: section("article.product", ProductCard),
	stock: ".specs dd",
});
```

## Use

Everything you get back is a Playwright `Locator`: elements, sections, collections and the page object itself.

```ts
const p = await ProductsPage(page).load();

await expect(p.header).toBeVisible();
await p.header.search.fill("mug");
await expect(p.products).toHaveCount(3);
await expect(p.products.name).toHaveText(["Ceramic Mug", "Linen Apron", "Brass Bookmark"]);
await expect(p.products.first().name).toHaveText("Ceramic Mug");
await p.products.filter({ hasText: "Mug" }).first().addToCart.click();
await p.productNamed("Linen Apron").click();

for (const card of await p.products.all()) {
	console.log(await card.price.innerText());
}

await ProductPage(page).load({ id: 3 }, { query: { ref: "list" } }); // /products/3?ref=list
await expect(page).toHaveURL(ProductPage.pattern);
```

Failures name the element by its place in the definition:

```
Error: expect(locator).toHaveText(expected) failed

Locator:  ProductsPage.products[1].name
```

The same definitions work in `@playwright/test` specs and in plain `playwright` scraping scripts.

## API

The whole surface beyond Playwright itself:

| API                                             | Returns                                                                                                                                                          |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `definePage(url, schema, { name?, expected? })` | a page definition; call it with a `Page`                                                                                                                         |
| page definition                                 | `.url`, `.schema`, `.pattern` (a `RegExp` for `toHaveURL`)                                                                                                       |
| page object                                     | the `:root` Locator with its elements, plus `load(params?, { query?, timeout? })` and `isCurrent()`                                                              |
| `section(scope, schema)`                        | the scope Locator with its elements                                                                                                                              |
| `sections(scope, schema)`                       | a Locator over every item; `nth` / `first` / `last` / `filter` / `all` return items with their elements, and element properties match that element in every item |
| `param((root, ...args) => Locator)`             | a function element: `p.productNamed("Mug")`                                                                                                                      |
| `schema(obj)`                                   | the object, typed for reuse                                                                                                                                      |

A finder is either a string (passed to `root.locator`) or a function `(root) => Locator`. For top-level elements `root` is the Page, so they also work as `filter({ has })` arguments; inside a section it is the section's Locator.

Type errors catch typos in element names, wrong `param` arguments, wrong `expected` keys, and schema keys that would shadow a `Locator` method (`filter`, `count`, `first`, ...) or a page-object member (`load`, `isCurrent`). See `tests/types.check.ts`. Schemas typed loosely (for example as `Record<string, string>`) are checked again when the page object is created.

Requires Playwright 1.53 or later (for `Locator.describe`).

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

## Acknowledgements

blueprism is inspired by [SitePrism](https://github.com/site-prism/site_prism), the page-object DSL for Capybara in Ruby. Its `element`, `section` and `sections` ideas are carried over here as plain functions that return Playwright `Locator`s. blueprism shares no code with SitePrism.

## License

MIT

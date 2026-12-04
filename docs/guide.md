# Guide

This guide builds a page definition step by step. The snippets use the fixture shop in
`fixtures/server.ts`; complete definitions for it are in [examples/pages.ts](../examples/pages.ts).

- [The idea](#the-idea)
- [Elements](#elements)
- [Sections](#sections)
- [Collections](#collections)
- [Elements that take arguments](#elements-that-take-arguments)
- [Pages, URLs and loading](#pages-urls-and-loading)
- [Reusing schemas](#reusing-schemas)
- [Error messages](#error-messages)
- [What the type checker catches](#what-the-type-checker-catches)
- [Scraping](#scraping)

## The idea

A page object usually does two jobs: it records _where_ things are, and it wraps _what you do_
with them. Playwright's `Locator` already covers the second job well. blueprism only does the
first: you describe the structure, and everything you get back is a `Locator`.

```ts
const p = ProductsPage(page); // p is the :root Locator
p.header; // Locator for .site-header
p.header.search; // Locator for the search box inside it
p.products.nth(1).price; // Locator for the second product's price
```

There are no wrapper methods. If you know how to use a `Locator`, you know how to use blueprism.

## Elements

An element is a _finder_: either a string, passed to `root.locator(...)`, or a function that gets
the parent and returns a `Locator`.

```ts
definePage("/products", {
	resultCount: ".result-count", // CSS, text=, xpath= ... anything locator() accepts
	heading: (r) => r.getByRole("heading", { level: 1 }), // any Playwright query
	tags: ".tags li", // one Locator may match many elements
});
```

Prefer role, label and text queries in functions; they are what Playwright recommends and they
survive markup changes. Strings are handy for stable class names.

For top-level elements the parent is the Playwright `Page`, not a `:root` Locator. That keeps them
usable as `filter({ has })` arguments. With a top-level `soldOut: ".sold-out"` next to
`products`:

```ts
await expect(p.products.filter({ has: p.soldOut })).toHaveCount(1);
```

## Sections

`section(scope, schema)` groups elements that live inside one container. The section _is_ the
scope's Locator, so you can assert on it directly, and its children are searched inside it.

```ts
header: section(".site-header", {
	search: (r) => r.getByRole("searchbox", { name: "Search products" }),
	submit: (r) => r.getByRole("search").getByRole("button"),
	cartCount: (r) => r.getByLabel("Cart items"),
}),
```

```ts
await expect(p.header).toBeVisible();
await p.header.search.fill("brass");
await p.header.submit.click();
```

Sections nest as deep as the page does.

## Collections

`sections(scope, schema)` describes a repeated block: product cards, table rows, search results.

```ts
products: sections("article.product", {
	name: (r) => r.getByRole("heading"),
	price: ".price",
	addToCart: (r) => r.getByRole("button", { name: "Add to cart" }),
}),
```

The collection is a Locator over every item, and it keeps the schema in four places:

| Expression                         | Meaning                                                     |
| ---------------------------------- | ----------------------------------------------------------- |
| `p.products`                       | every card                                                  |
| `p.products.name`                  | the name in every card: `toHaveText([...])` checks them all |
| `p.products.nth(1).price`          | one card's price (`first()` and `last()` work the same)     |
| `p.products.filter({...}).first()` | filtered cards, still with `name`, `price`, ...             |
| `await p.products.all()`           | an array of cards, each with its children                   |

```ts
await expect(p.products).toHaveCount(3);
await expect(p.products.name).toHaveText(["Ceramic Mug", "Linen Apron", "Brass Bookmark"]);
await p.products.filter({ hasText: "Mug" }).first().addToCart.click();

for (const card of await p.products.all()) {
	console.log(await card.price.innerText());
}
```

Other Locator methods (`locator`, `and`, `or`, ...) return plain Locators without the schema.

## Elements that take arguments

Some elements are only meaningful with an argument: "the row for this user", "the tab named X".
Wrap the finder in `param`:

```ts
productNamed: param((r, name: string) => r.locator("article.product").filter({ hasText: name })),
```

```ts
await p.productNamed("Linen Apron").click();
```

The arguments are typed, and they appear in the description: `ProductsPage.productNamed("Linen Apron")`.

Give `param` a schema, as you would give `section`, when you reach inside the element you picked:

```ts
productNamed: param(
	(r, name: string) => r.locator("article.product").filter({ hasText: name }),
	ProductCard,
),
```

```ts
await expect(p.productNamed("Linen Apron").soldOut).toHaveText("Sold out");
```

The result is a section: still a Locator, with the children of its schema. The description
continues the path: `ProductsPage.productNamed("Linen Apron").soldOut`.

To pick one block by its name, prefer a `param` that asks for the name, such as
`param((r, name: string) => r.getByRole("region", { name }), schema)`, over
`sections(...).filter({ has }).first()`. The `param` keeps Playwright's strictness (two matches
fail instead of silently taking the first) and checks the accessible name.

## Pages, URLs and loading

`definePage(url, schema, options?)` returns a definition. Call it with a Playwright `Page` to get
the page object.

```ts
export const ProductPage = definePage(
	"/products/:id",
	{ stock: ".specs dd" },
	{ name: "ProductPage", expected: ["stock"] },
);
```

- **URL template.** `:name` after a `/` is a parameter. Relative templates use the `baseURL` from
  your Playwright config. Absolute URLs work too. A colon elsewhere (`/wiki/Special:Search`) is
  literal.
- **`load(params?, { query?, timeout? })`** navigates and then waits for every `expected` element
  to be visible. It returns the page object, so `const p = await ProductPage(page).load({ id: 3 })`
  reads naturally. A missing parameter throws before navigating.
- **`expected`** lists the elements that prove the page is ready. For a collection, blueprism
  waits for the first item.
- **`pattern`** is a `RegExp` that matches full URLs of the page, as the browser reports them
  (percent-encoded, lowercase host), so templates may use plain text such as `/wiki/東京`:
  `await expect(page).toHaveURL(ProductPage.pattern)`.
  It checks the page, not the whole URL: any origin, extra query parameters and any fragment match.
  When those matter, assert them as well, for example `toHaveURL("/products?tab=items")`.
- **`isCurrent()`** tests the current URL against `pattern`.
- **`name`** prefixes element descriptions. Without it the URL template is used.

```ts
await ProductPage(page).load({ id: 3 }, { query: { ref: "list" } }); // /products/3?ref=list
await expect(page).toHaveURL(ProductPage.pattern);
```

The definition also exposes `url` and `schema`, so tools can list what a page contains.

## Reusing schemas

A header or a product card often appears on several pages. Declare it once with `schema()`, which
keeps the literal type so property names stay checked:

```ts
export const Header = schema({
	search: (r) => r.getByRole("searchbox", { name: "Search products" }),
	cartCount: (r) => r.getByLabel("Cart items"),
});

export const ProductsPage = definePage("/products", { header: section(".site-header", Header) });
export const ProductPage = definePage("/products/:id", { header: section(".site-header", Header) });
```

## Error messages

Every Locator blueprism returns is described with `Locator.describe()` by its path, so Playwright's
errors, traces and UI mode name the element. A failing
`expect(p.products.nth(1).name).toHaveText("Mug")` reports:

```
Error: expect(locator).toHaveText(expected) failed

Locator:  ProductsPage.products[1].name
```

Collection items show their position (`[0]`, `[-1]` for `last()`), filters show their options
(`ProductsPage.products.filter({ hasText: "Mug" })[0]`, with `has` / `hasNot` Locators by their own
description, such as `{ has: ProductsPage.soldOut }`), and `param` elements show their arguments.

## What the type checker catches

- unknown element names, at any depth: `p.headr`
- wrong `param` arguments: `p.productNamed(1)`
- `expected` keys that are not in the schema, or that are `param` elements
- schema keys that would shadow a Locator method (`filter`, `count`, `first`, ...) or a page-object
  member (`load`, `isCurrent`, `then`)

Schemas typed loosely (for example `Record<string, string>`) are checked again at runtime when the
first page object is created. [tests/types.check.ts](../tests/types.check.ts) lists every case.

## Scraping

Definitions do not depend on `@playwright/test`. Use them from a plain `playwright` script:

```ts
import { chromium } from "playwright";
import { ProductsPage } from "./pages";

const browser = await chromium.launch();
const page = await browser.newPage({ baseURL: "https://shop.example" });
const list = await ProductsPage(page).load();

const rows = [];
for (const card of await list.products.all()) {
	rows.push({ name: await card.name.innerText(), price: await card.price.innerText() });
}
console.table(rows);
await browser.close();
```

[examples/scrape.ts](../examples/scrape.ts) is a complete version that also visits each detail page.

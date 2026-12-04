# Recipes

Patterns for things blueprism deliberately leaves to plain TypeScript.

- [Multi-step flows](#multi-step-flows)
- [Typing a page object](#typing-a-page-object)
- [Fixtures that hand out page objects](#fixtures-that-hand-out-page-objects)
- [Tables](#tables)
- [iframes](#iframes)
- [Shared layout](#shared-layout)

## Multi-step flows

blueprism has no place for action methods, on purpose: a flow is a function that takes a page
object. It stays easy to read, compose and type.

```ts
import { ProductsPage } from "./pages";

type Products = ReturnType<typeof ProductsPage>;

export const search = async (p: Products, term: string) => {
	await p.header.search.fill(term);
	await p.header.submit.click();
	await p.resultCount.waitFor();
};

export const addToCart = async (p: Products, name: string) => {
	await p.products.filter({ hasText: name }).first().addToCart.click();
};
```

```ts
const p = await ProductsPage(page).load();
await search(p, "brass");
await addToCart(p, "Brass Bookmark");
await expect(p.header.cartCount).toHaveText("1");
```

## Typing helpers

`PageObjectOf<typeof SomePage>` is the page object type. Index into it for a section or collection:

```ts
import type { PageObjectOf } from "blueprism";
import { ProductsPage } from "./pages";

type Products = PageObjectOf<typeof ProductsPage>;

export const searchFor = async (header: Products["header"], term: string) => {
	await header.search.fill(term);
	await header.submit.click();
};

await searchFor(p.header, "brass");
```

## Fixtures that hand out page objects

```ts
import { test as base } from "@playwright/test";
import type { PageObjectOf } from "blueprism";
import { ProductPage, ProductsPage } from "./pages";

export const test = base.extend<{ products: PageObjectOf<typeof ProductsPage> }>({
	products: async ({ page }, use) => use(await ProductsPage(page).load()),
});

test("search", async ({ products }) => {
	await products.header.search.fill("mug");
});
```

## Tables

Rows are a collection; a `param` picks a row by its content.

```ts
const UsersPage = definePage("/users", {
	rows: sections("tbody tr", {
		name: "td:nth-child(1)",
		role: "td:nth-child(2)",
		edit: (r) => r.getByRole("button", { name: "Edit" }),
	}),
	rowFor: param((r, name: string) => r.getByRole("row").filter({ hasText: name })),
});

await expect(users.rows.role).toHaveText(["admin", "member"]);
await users.rows.filter({ hasText: "alice" }).first().edit.click();
await expect(users.rowFor("bob")).toContainText("member");
```

## iframes

A finder may go through `frameLocator`, so a section can live inside an iframe:

```ts
const CheckoutPage = definePage("/checkout", {
	payment: section((r) => r.frameLocator("iframe#payment").locator("form"), {
		card: (r) => r.getByLabel("Card number"),
		pay: (r) => r.getByRole("button", { name: "Pay" }),
	}),
});

await checkout.payment.card.fill("4242 4242 4242 4242");
```

## Shared layout

Put the parts every page has in one schema and spread it:

```ts
const Layout = schema({
	header: section(".site-header", Header),
	footer: section("footer", { links: "a" }),
});

export const ProductsPage = definePage("/products", { ...Layout, heading: "h1" });
export const ProductPage = definePage("/products/:id", { ...Layout, stock: ".specs dd" });
```

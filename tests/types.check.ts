// Type-level checks: `pnpm typecheck` must pass, and each @ts-expect-error must be needed.
import type { Locator, Page } from "playwright-core";
import { ProductPage, ProductsPage } from "../examples/pages.js";
import { definePage, param, section, sections } from "../src/index.js";
import type { PageObjectOf } from "../src/index.js";

declare const pwPage: Page;
const p = ProductsPage(pwPage);

// Every element, section and collection is a Locator.
export const heading: Locator = p.heading;
export const header: Locator = p.header;
export const products: Locator = p.products;
export const card: Locator = p.products.nth(1);
export const cardName: Locator = p.products.first().name;
export const allNames: Locator = p.products.name;
export const filtered: Locator = p.products.filter({ hasText: "Mug" }).last().price;
export const search: Locator = p.header.search;
export const named: Locator = p.productNamed("Mug");
export const fromAll: Promise<Locator[]> = p.products.all().then((cs) => cs.map((c) => c.name));
export const root: Page = p.page();

// @ts-expect-error unknown element
void p.headr;
// @ts-expect-error unknown element inside a section
void p.products.first().title;
// @ts-expect-error param elements take their declared arguments
void p.productNamed(1);
// @ts-expect-error plain Locator methods do not know the schema
void p.products.locator("x").name;

void ProductPage(pwPage).load({ id: 1 });
void ProductPage(pwPage).load({ id: "a" }, { query: { ref: "x", page: 2 } });
// @ts-expect-error params must be string | number
void ProductPage(pwPage).load({ id: true });

// Keys that clash with Locator methods or page-object members are rejected.
// @ts-expect-error `filter` is a Locator method
definePage("/x", { filter: ".f" });
// @ts-expect-error `load` is a page-object member
definePage("/x", { load: ".l" });
// @ts-expect-error clashes inside sections are rejected too
definePage("/x", { s: section(".s", { count: ".c" }) });
// @ts-expect-error and inside collections
definePage("/x", { s: sections(".s", { first: ".c" }) });
// @ts-expect-error expected must name schema keys
definePage("/x", { a: ".a" }, { expected: ["b"] });
// @ts-expect-error `then` would make page objects thenable
// oxlint-disable-next-line unicorn/no-thenable -- asserting that this key is rejected
definePage("/x", { then: ".t" });
// @ts-expect-error param elements cannot be expected (they need arguments)
definePage("/x", { a: param((r, n: string) => r.getByText(n)) }, { expected: ["a"] });

// A param with a schema returns a section: the Locator plus its children.
export const namedPrice: Locator = p.productNamed("Mug").price;
// @ts-expect-error unknown element inside a param section
void p.productNamed("Mug").title;
// @ts-expect-error clashes inside param schemas are rejected too
definePage("/x", { a: param((r, n: string) => r.getByText(n), { count: ".c" }) });

// PageObjectOf names the page object type for helpers.
type ProductsObject = PageObjectOf<typeof ProductsPage>;
export const typed: ProductsObject = p;
export const typedSection: Locator = ((h: ProductsObject["header"]) => h.search)(p.header);
// @ts-expect-error PageObjectOf takes a page definition, not a page object
export type NotADef = PageObjectOf<ProductsObject>;

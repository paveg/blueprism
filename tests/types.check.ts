// Type-level checks: `npm run typecheck` must pass, and each @ts-expect-error must be needed.
import type { Locator, Page } from "@playwright/test";
import { ProductPage, ProductsPage } from "../examples/pages.js";

declare const pwPage: Page;
const p = ProductsPage(pwPage);

export const heading: Locator = p.heading;
export const cardName: Locator = p.products.first().name;
export const search: Locator = p.header.search;

// @ts-expect-error unknown element
void p.headr;
// @ts-expect-error unknown element inside a section
void p.products.first().title;
// @ts-expect-error sections are collections, not a single section
void p.products.name;

void ProductPage(pwPage).load({ id: 1 });
// @ts-expect-error params must be string | number
void ProductPage(pwPage).load({ id: true });

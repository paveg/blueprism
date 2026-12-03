import { test as base, expect } from "@playwright/test";
import { ProductPage, ProductsPage } from "../examples/pages.js";
import { startFixtureServer } from "../fixtures/server.js";
import { page as definePage, sections } from "../src/index.js";

const test = base.extend<object, { baseURLFixture: string }>({
	baseURLFixture: [
		// oxlint-disable-next-line no-empty-pattern -- Playwright fixture signature
		async ({}, use) => {
			const server = await startFixtureServer();
			await use(server.url);
			await server.close();
		},
		{ scope: "worker" },
	],
	baseURL: async ({ baseURLFixture }, use) => use(baseURLFixture),
});

test("elements are plain Playwright Locators", async ({ page }) => {
	const products = await ProductsPage(page).load();
	await expect(products.heading).toHaveText("Products");
	await expect(products.resultCount).toHaveText("3 items");
	expect(products.isCurrent()).toBe(true);
	// `$` exposes the scope root; nothing is wrapped
	await expect(products.header.$).toBeVisible();
});

test("sections: nth / first / last / count / all", async ({ page }) => {
	const p = await ProductsPage(page).load();
	await expect(p.products.$).toHaveCount(3);
	expect(await p.products.count()).toBe(3);
	await expect(p.products.first().name).toHaveText("Ceramic Mug");
	await expect(p.products.nth(1).soldOut).toHaveText("Sold out");
	await expect(p.products.last().tags).toHaveText(["gift", "stationery"]);
	const names = await Promise.all((await p.products.all()).map((c) => c.name.innerText()));
	expect(names).toEqual(["Ceramic Mug", "Linen Apron", "Brass Bookmark"]);
});

test("sections.filter narrows by Playwright filter options", async ({ page }) => {
	const p = await ProductsPage(page).load();
	const gifts = p.products.filter({ has: page.getByText("gift", { exact: true }) });
	expect(await gifts.count()).toBe(2);
	await expect(gifts.last().name).toHaveText("Brass Bookmark");
	const apron = p.products.filter({ hasText: "Apron" }).first();
	await expect(apron.addToCart).toHaveCount(0);
});

test("interacting through nested sections", async ({ page }) => {
	const p = await ProductsPage(page).load();
	await p.products.filter({ hasText: "Mug" }).first().addToCart.click();
	await expect(p.header.cartCount).toHaveText("1");

	await p.header.search.fill("brass");
	await p.header.submit.click();
	await expect(p.resultCount).toHaveText("1 items");
	expect(page.url()).toContain("?q=brass");
	expect(p.isCurrent()).toBe(true);
});

test("URL params and isCurrent", async ({ page }) => {
	const detail = ProductPage(page);
	expect(detail.isCurrent()).toBe(false);
	await detail.load({ id: 3 });
	expect(detail.isCurrent()).toBe(true);
	expect(ProductsPage(page).isCurrent()).toBe(false);
	await expect(detail.breadcrumb.current).toHaveText("Brass Bookmark");
	await expect(detail.product.price).toHaveText("¥900");
	await expect(detail.stock).toHaveText("40");

	await detail.breadcrumb.products.click();
	await expect(page).toHaveURL(/\/products$/);
});

test("missing URL params fail loudly", async ({ page }) => {
	await expect(ProductPage(page).load()).rejects.toThrow('Missing URL param "id"');
});

test("definitions are inspectable data", () => {
	expect(ProductPage.url).toBe("/products/:id");
	expect(Object.keys(ProductPage.schema)).toEqual(["header", "breadcrumb", "product", "stock"]);
});

test("inline schemas and section collections nest", async ({ page }) => {
	const Inline = definePage("/products", {
		cards: sections(".product", { tagItems: sections(".tags li", {}) }),
	});
	const p = await Inline(page).load();
	expect(await p.cards.first().tagItems.count()).toBe(2);
	await expect(p.cards.first().tagItems.last().$).toHaveText("gift");
});

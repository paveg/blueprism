import { test as base, expect } from "@playwright/test";
import { ProductPage, ProductsPage } from "../examples/pages.js";
import { startFixtureServer } from "../fixtures/server.js";
import { definePage, sections } from "../src/index.js";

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

test("elements, sections and collections are Locators", async ({ page }) => {
	const p = await ProductsPage(page).load();
	await expect(p.heading).toHaveText("Products");
	await expect(p.resultCount).toHaveText("3 items");
	await expect(p.header).toBeVisible();
	await expect(p.products).toHaveCount(3);
	await expect(p.products.name).toHaveText(["Ceramic Mug", "Linen Apron", "Brass Bookmark"]);
	expect(p.page()).toBe(page);
	expect(p.isCurrent()).toBe(true);
});

test("collections: nth / first / last / all keep the schema", async ({ page }) => {
	const p = await ProductsPage(page).load();
	await expect(p.products.first().name).toHaveText("Ceramic Mug");
	await expect(p.products.nth(1).soldOut).toHaveText("Sold out");
	await expect(p.products.last().tags).toHaveText(["gift", "stationery"]);
	await expect(p.products.nth(1)).toContainText("¥4,200");
	const names = await Promise.all((await p.products.all()).map((c) => c.name.innerText()));
	expect(names).toEqual(["Ceramic Mug", "Linen Apron", "Brass Bookmark"]);
});

test("collections: filter keeps the schema and composes with Locator methods", async ({ page }) => {
	const p = await ProductsPage(page).load();
	const gifts = p.products.filter({ has: page.getByText("gift", { exact: true }) });
	await expect(gifts).toHaveCount(2);
	await expect(gifts.last().name).toHaveText("Brass Bookmark");
	await expect(gifts.name).toHaveText(["Ceramic Mug", "Brass Bookmark"]);
	await expect(p.products.filter({ hasText: "Apron" }).first().addToCart).toHaveCount(0);
	await expect(p.products.and(page.locator('[data-id="3"]'))).toHaveCount(1);
});

test("param elements take arguments", async ({ page }) => {
	const p = await ProductsPage(page).load();
	await expect(p.productNamed("Linen Apron")).toContainText("Sold out");
	await expect(p.productNamed("Nope")).toHaveCount(0);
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

test("failures name the element by its path in the definition", async ({ page }) => {
	const p = await ProductsPage(page).load();
	const error = await expect(p.products.nth(1).name)
		.toHaveText("nope", { timeout: 200 })
		.catch((e: Error) => e.message);
	expect(error).toContain("ProductsPage.products[1].name");
	expect(String(p.header.search)).toContain("ProductsPage.header.search");
	expect(String(p.products.filter({ hasText: "x" }).first().price)).toContain(
		"ProductsPage.products.filter[0].price",
	);
	expect(String(p.productNamed("Mug"))).toContain('ProductsPage.productNamed("Mug")');
	// Without a name, the URL template is used
	expect(String(definePage("/x/:id", { a: ".a" })(page).a)).toContain("/x/:id.a");
});

test("URL params, query and isCurrent", async ({ page }) => {
	const detail = ProductPage(page);
	expect(detail.isCurrent()).toBe(false);
	await detail.load({ id: 3 }, { query: { ref: "list" } });
	expect(page.url()).toMatch(/\/products\/3\?ref=list$/);
	expect(detail.isCurrent()).toBe(true);
	expect(ProductsPage(page).isCurrent()).toBe(false);
	await expect(page).toHaveURL(ProductPage.pattern);
	await expect(detail.breadcrumb.current).toHaveText("Brass Bookmark");
	await expect(detail.product.price).toHaveText("¥900");
	await expect(detail.stock).toHaveText("40");

	await detail.breadcrumb.products.click();
	await expect(page).toHaveURL(ProductsPage.pattern);
	await expect(page).not.toHaveURL(ProductPage.pattern);
});

test("load waits for expected elements", async ({ page }) => {
	const Missing = definePage("/products", { ghost: ".does-not-exist" }, { expected: ["ghost"] });
	await expect(Missing(page).load({}, { timeout: 300 })).rejects.toThrow(/\/products\.ghost/);
	const p = await ProductsPage(page).load();
	await expect(p.products.first()).toBeVisible();
});

test("missing URL params fail loudly", async ({ page }) => {
	await expect(ProductPage(page).load()).rejects.toThrow('Missing URL param "id"');
});

test("definitions are inspectable data", () => {
	expect(ProductPage.url).toBe("/products/:id");
	expect(Object.keys(ProductPage.schema)).toEqual(["header", "breadcrumb", "product", "stock"]);
	expect(ProductPage.pattern.test("http://h/products/12?x=1")).toBe(true);
	expect(ProductPage.pattern.test("http://h/products/12/edit")).toBe(false);
});

test("collections nest inside collections", async ({ page }) => {
	const Inline = definePage("/products", {
		cards: sections(".product", { tagItems: sections(".tags li", {}) }),
	});
	const p = await Inline(page).load();
	await expect(p.cards.first().tagItems).toHaveCount(2);
	await expect(p.cards.first().tagItems.last()).toHaveText("gift");
});

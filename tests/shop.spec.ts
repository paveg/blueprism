import { test as base, expect } from "@playwright/test";
import { ProductPage, ProductsPage } from "../examples/pages.js";
import { startFixtureServer } from "../fixtures/server.js";
import { definePage, param, section, sections } from "../src/index.js";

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

test("param with a schema returns a section", async ({ page }) => {
	const p = await ProductsPage(page).load();
	await expect(p.productNamed("Linen Apron").soldOut).toHaveText("Sold out");
	await expect(p.productNamed("Ceramic Mug").tags).toHaveText(["kitchen", "gift"]);
	expect(String(p.productNamed("Brass Bookmark").price)).toContain(
		'ProductsPage.productNamed("Brass Bookmark").price',
	);
	const Nested = definePage("/products", {
		card: param((r, name: string) => r.locator("article.product").filter({ hasText: name }), {
			tag: param((r, text: string) => r.locator(".tags li").filter({ hasText: text })),
			list: section(".tags", { items: "li" }),
		}),
	});
	const n = Nested(page);
	await expect(n.card("Mug").tag("gift")).toHaveCount(1);
	await expect(n.card("Mug").list.items).toHaveCount(2);
	expect(String(n.card("Mug").tag("gift"))).toContain('/products.card("Mug").tag("gift")');
});

test("filter descriptions show their options", async ({ page }) => {
	const P = definePage(
		"/products",
		{ cards: sections("article.product", { price: ".price" }), soldOut: ".sold-out" },
		{ name: "P" },
	);
	const p = await P(page).load();
	const desc = (options?: Parameters<typeof p.cards.filter>[0]) =>
		String(p.cards.filter(options).first().price);
	expect(desc({ hasText: "Mug" })).toContain('P.cards.filter({ hasText: "Mug" })[0].price');
	expect(desc({ hasNotText: /mug/i, visible: true })).toContain(
		"P.cards.filter({ hasNotText: /mug/i, visible: true })[0].price",
	);
	expect(desc({ has: p.soldOut })).toContain("P.cards.filter({ has: P.soldOut })[0].price");
	expect(desc({ hasNot: page.locator(".sold-out") })).toContain(
		"P.cards.filter({ hasNot: locator('.sold-out') })[0].price",
	);
	expect(desc({ hasText: undefined })).toContain("P.cards.filter()[0].price");
	expect(desc()).toContain("P.cards.filter()[0].price");
	await expect(p.cards.filter({ hasText: "Mug" }).first().price).toHaveText("¥1,800");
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
		'ProductsPage.products.filter({ hasText: "x" })[0].price',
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
	const error = await Missing(page)
		.load({}, { timeout: 300 })
		.catch((e: Error) => e);
	expect(String(error)).toMatch(/\/products\.ghost did not become visible after load/);
	// The Playwright timeout stays attached for traces and debuggers.
	expect(String((error as Error).cause)).toContain("Timeout 300ms exceeded");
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

test("top-level elements work as has / hasNot filters", async ({ page }) => {
	const P = definePage("/products", {
		cards: sections("article.product", {}),
		soldOut: ".sold-out",
	});
	const p = await P(page).load();
	await expect(p.cards.filter({ has: p.soldOut })).toHaveCount(1);
	await expect(p.cards.filter({ hasNot: p.soldOut })).toHaveCount(2);
	const products = await ProductsPage(page).load();
	await expect(page.locator("body").filter({ has: products.header })).toHaveCount(1);
});

test("pattern is case-sensitive, keeps the template query and handles relative templates", async ({
	page,
}) => {
	expect(ProductsPage.pattern.test("http://h/PRODUCTS")).toBe(false);
	const Items = definePage("/products?tab=items", {});
	const Users = definePage("/products?tab=users", {});
	await Items(page).load();
	expect(Items(page).isCurrent()).toBe(true);
	expect(Users(page).isCurrent()).toBe(false);
	const Relative = definePage("products", {});
	await Relative(page).load();
	expect(Relative(page).isCurrent()).toBe(true);
});

test("query goes before the fragment", async ({ page }) => {
	const List = definePage("/products#list", { resultCount: ".result-count" });
	const p = await List(page).load({}, { query: { q: "brass" } });
	expect(page.url()).toMatch(/\/products\?q=brass#list$/);
	await expect(p.resultCount).toHaveText("1 items");
	expect(List(page).isCurrent()).toBe(true);
});

test("param descriptions show non-JSON arguments", async ({ page }) => {
	const D = definePage("/x", { byName: param((r, n?: string | RegExp) => r.getByText(n ?? "")) });
	const d = D(page);
	expect(String(d.byName(/Mug/))).toContain("/x.byName(/Mug/)");
	expect(String(d.byName(undefined))).toContain("/x.byName(undefined)");
});

test("URL params are own properties only", async ({ page }) => {
	await expect(definePage("/a/:constructor", {})(page).load({})).rejects.toThrow(
		'Missing URL param "constructor"',
	);
});

test("widened schemas with reserved keys fail at runtime", async ({ page }) => {
	const wide: Record<string, string> = { count: ".result-count" };
	expect(() => definePage("/products", wide)(page)).toThrow(
		"/products.count: schema key shadows a Locator or page-object member",
	);
	const inParam = { a: param((r) => r.locator("a"), wide) };
	expect(() => definePage("/products", inParam)(page)).toThrow("/products.a.count: schema key");
});

test("literal colons and trailing slashes in URLs", async ({ page }) => {
	const Wiki = definePage("/wiki/Special:Search", {});
	expect(() => Wiki.pattern).not.toThrow();
	expect(Wiki.pattern.test("http://h/wiki/Special:Search")).toBe(true);
	expect(ProductsPage.pattern.test("http://h/products/")).toBe(true);
	expect(ProductPage.pattern.test("http://h/products/1/")).toBe(true);
	expect(ProductPage.pattern.test("http://h/products/")).toBe(false);
	await expect(Wiki(page).load()).resolves.toBeDefined();
});

test("repeated access returns the same Locator, per page object", async ({ page, context }) => {
	const p = ProductsPage(page);
	expect(p.header).toBe(p.header);
	expect(p.header.search).toBe(p.header.search);
	expect(p.products.name).toBe(p.products.name);
	expect(p.productNamed).toBe(p.productNamed);
	expect(p.header.click).toBe(p.header.click);
	const other = await context.newPage();
	const q = ProductsPage(other);
	expect(q.header).not.toBe(p.header);
	expect(q.header.page()).toBe(other);
	expect(p.header.page()).toBe(page);
});

test("a rejected schema is rejected on every page object", async ({ page }) => {
	const Bad = definePage("/products", { count: ".c" } as Record<string, string>);
	expect(() => Bad(page)).toThrow("shadows");
	expect(() => Bad(page)).toThrow("shadows");
});

test("param descriptions label every kind of argument", async ({ page }) => {
	const D = definePage("/x", {
		by: param((r, ...args: unknown[]) => r.getByText(String(args.length))),
	});
	const d = D(page);
	expect(String(d.by(1n, null))).toContain("/x.by(1n, null)");
	expect(String(d.by({ a: 1 }, "s"))).toContain('/x.by({"a":1}, "s")');
	const circular: Record<string, unknown> = {};
	circular.self = circular;
	expect(String(d.by(circular))).toContain("/x.by([object Object])");
});

test("collection items are described by position", async ({ page }) => {
	const p = await ProductsPage(page).load();
	expect(String(p.products.last().name)).toContain("ProductsPage.products[-1].name");
	const items = await p.products.all();
	expect(String(items[2]?.name)).toContain("ProductsPage.products[2].name");
});

test("a section is a single Locator, not a collection", async ({ page }) => {
	const p = await ProductsPage(page).load();
	// Locator#first() on a section is plain Playwright: it knows nothing about the schema.
	expect((p.header.first() as unknown as Record<string, unknown>).search).toBeUndefined();
	expect(p.products.first().name).toBeDefined();
});

test("the page object is the :root Locator", async ({ page }) => {
	const p = await ProductsPage(page).load();
	await expect(p).toHaveCount(1);
	await expect(p.locator("h1")).toHaveText("Products");
});

test("pattern escapes the template and handles param names, ./ and absolute URLs", () => {
	expect(definePage("/a.b", {}).pattern.test("http://h/axb")).toBe(false);
	expect(definePage("/a.b", {}).pattern.test("http://h/a.b")).toBe(true);
	expect(definePage("/users/:userId", {}).pattern.test("http://h/users/42")).toBe(true);
	expect(definePage("/products/", {}).pattern.test("http://h/products")).toBe(true);
	expect(definePage("/v1./items", {}).pattern.test("http://h/v1./items")).toBe(true);
	const Relative = definePage("./products", {});
	expect(Relative.pattern.test("http://h/products")).toBe(true);
	expect(Relative.pattern.test("http://h/shop/products")).toBe(true);
	const Absolute = definePage("https://example.com/shop", {});
	expect(Absolute.pattern.test("https://example.com/shop")).toBe(true);
	expect(Absolute.pattern.test("https://other.com/shop")).toBe(false);
	expect(definePage("HTTPS://example.com/shop", {}).pattern.test("https://example.com/shop")).toBe(
		true,
	);
});

test("load appends query to a template that already has one", async ({ page }) => {
	const Items = definePage("/products?tab=items", {});
	await Items(page).load({}, { query: { q: "brass" } });
	expect(page.url()).toMatch(/\/products\?tab=items&q=brass$/);
});

test("page-object members and nested clashes are rejected at runtime", async ({ page }) => {
	for (const key of ["load", "isCurrent", "then"]) {
		const wide: Record<string, string> = { [key]: ".x" };
		expect(() => definePage("/p", wide)(page)).toThrow(`/p.${key}: schema key shadows`);
	}
	const nested = { s: section(".s", { first: ".c" } as Record<string, string>) };
	expect(() => definePage("/p", nested)(page)).toThrow("/p.s.first: schema key shadows");
});

test("pattern matches what the browser shows for non-ASCII, spaces and host case", async ({
	page,
}) => {
	for (const template of [
		"/wiki/東京",
		"/my page",
		"/products?q=brass mug",
		"/wiki/%E6%9D%B1%E4%BA%AC",
	]) {
		const P = definePage(template, {});
		await P(page).load();
		expect(P(page).isCurrent(), `${template} vs ${page.url()}`).toBe(true);
	}
	expect(definePage("/wiki/東京", {}).pattern.test("http://h/wiki/大阪")).toBe(false);
	expect(definePage("/bad%E0", {}).pattern.test("http://h/bad%E0")).toBe(true);
	const Absolute = definePage("HTTP://Example.COM/Shop", {});
	expect(Absolute.pattern.test("http://example.com/Shop")).toBe(true);
	expect(Absolute.pattern.test("http://example.com/shop")).toBe(false);
});

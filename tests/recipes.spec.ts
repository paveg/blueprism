// Runs the snippets in docs/recipes.md so the docs stay true.
import { test as base, expect } from "@playwright/test";
import { startFixtureServer } from "../fixtures/server.js";
import { Header, ProductPage, ProductsPage } from "../examples/pages.js";
import { definePage, param, schema, section, sections, type PageObject } from "../src/index.js";
import type { PageObjectOf } from "../src/index.js";

type Products = PageObjectOf<typeof ProductsPage>;
// The same type as ReturnType<typeof ProductsPage> and PageObject<typeof ProductsPage.schema>.
const same: PageObject<typeof ProductsPage.schema> = null as unknown as Products;
const same2: Products = null as unknown as ReturnType<typeof ProductsPage>;
const same3: ReturnType<typeof ProductsPage> = null as unknown as Products;
void [same, same2, same3];

// Typing helpers
const searchFor = async (header: Products["header"], term: string) => {
	await header.search.fill(term);
	await header.submit.click();
};

const search = async (p: Products, term: string) => {
	await p.header.search.fill(term);
	await p.header.submit.click();
	await p.resultCount.waitFor();
};
const addToCart = async (p: Products, name: string) => {
	await p.products.filter({ hasText: name }).first().addToCart.click();
};

const test = base.extend<{ products: Products }>({
	// oxlint-disable-next-line no-empty-pattern
	baseURL: async ({}, use) => {
		const s = await startFixtureServer();
		await use(s.url);
		await s.close();
	},
	products: async ({ page }, use) => use(await ProductsPage(page).load()),
});

test("search", async ({ products }) => {
	await products.header.search.fill("mug");
	await expect(products.header.search).toHaveValue("mug");
});

test("typing helpers", async ({ products: p }) => {
	await searchFor(p.header, "brass");
	await expect(p.resultCount).toHaveText("1 items");
});

test("flows + fixture", async ({ products: p }) => {
	await search(p, "brass");
	await addToCart(p, "Brass Bookmark");
	await expect(p.header.cartCount).toHaveText("1");
	void ProductPage;
});

test("tables", async ({ page }) => {
	const UsersPage = definePage("/users", {
		rows: sections("tbody tr", {
			name: "td:nth-child(1)",
			role: "td:nth-child(2)",
			edit: (r) => r.getByRole("button", { name: "Edit" }),
		}),
		rowFor: param((r, name: string) => r.getByRole("row").filter({ hasText: name })),
	});
	await page.setContent(
		`<table><tbody><tr><td>alice</td><td>admin</td><td><button>Edit</button></td></tr><tr><td>bob</td><td>member</td><td><button>Edit</button></td></tr></tbody></table>`,
	);
	const users = UsersPage(page);
	await expect(users.rows.role).toHaveText(["admin", "member"]);
	await users.rows.filter({ hasText: "alice" }).first().edit.click();
	await expect(users.rowFor("bob")).toContainText("member");
});

test("iframes", async ({ page }) => {
	const CheckoutPage = definePage("/checkout", {
		payment: section((r) => r.frameLocator("iframe#payment").locator("form"), {
			card: (r) => r.getByLabel("Card number"),
			pay: (r) => r.getByRole("button", { name: "Pay" }),
		}),
	});
	await page.setContent(
		`<iframe id="payment" srcdoc="<form><label>Card number <input></label><button>Pay</button></form>"></iframe>`,
	);
	const checkout = CheckoutPage(page);
	await checkout.payment.card.fill("4242 4242 4242 4242");
	await expect(checkout.payment.card).toHaveValue("4242 4242 4242 4242");
	await expect(checkout.payment.pay).toBeVisible();
});

test("layout spread", async ({ page }) => {
	const Layout = schema({
		header: section(".site-header", Header),
		footer: section("footer", { links: "a" }),
	});
	const PP = definePage("/products", { ...Layout, heading: "h1" });
	const Detail = definePage("/products/:id", { ...Layout, stock: ".specs dd" });
	await expect((await Detail(page).load({ id: 3 })).stock).toHaveText("40");
	const p = await PP(page).load();
	await expect(p.header.cartCount).toHaveText("0");
	await expect(p.heading).toHaveText("Products");
});

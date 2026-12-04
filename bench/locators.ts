// Micro-benchmark: what blueprism adds on top of building the same Locators by hand.
// Run with `pnpm bench`. Locator construction is client-side only, so no page content is needed.
import { chromium, type Locator, type Page } from "playwright-core";
import { ProductsPage } from "../examples/pages.js";

const ROUNDS = 7;
const ITERATIONS = 20_000;

type Case = { name: string; run: (page: Page) => unknown };

const cases: Case[] = [
	{
		name: "page object: create",
		run: (page) => ProductsPage(page),
	},
	{
		name: "element: p.heading",
		run: (page) => ProductsPage(page).heading,
	},
	{
		name: "hand-written: heading",
		run: (page) => page.getByRole("heading", { level: 1 }).describe("ProductsPage.heading"),
	},
	{
		name: "nested: p.header.search",
		run: (page) => ProductsPage(page).header.search,
	},
	{
		name: "hand-written: header.search",
		run: (page) =>
			page
				.locator(".site-header")
				.getByRole("searchbox", { name: "Search products" })
				.describe("ProductsPage.header.search"),
	},
	{
		name: "collection: p.products.nth(1).price",
		run: (page) => ProductsPage(page).products.nth(1).price,
	},
	{
		name: "hand-written: products.nth(1).price",
		run: (page) =>
			page
				.locator("article.product")
				.nth(1)
				.locator(".price")
				.describe("ProductsPage.products[1].price"),
	},
	{
		name: 'param section: p.productNamed("Mug").price',
		run: (page) => ProductsPage(page).productNamed("Mug").price,
	},
	{
		name: 'hand-written: productNamed("Mug").price',
		run: (page) =>
			page
				.locator("article.product")
				.filter({ hasText: "Mug" })
				.locator(".price")
				.describe('ProductsPage.productNamed("Mug").price'),
	},
	{
		name: "filter: p.products.filter({ hasText }).first().price",
		run: (page) => ProductsPage(page).products.filter({ hasText: "Mug" }).first().price,
	},
	{
		name: "reuse: 10 accesses on one page object",
		run: (page) => {
			const p = ProductsPage(page);
			let last: Locator | undefined;
			for (let i = 0; i < 10; i++) last = p.header.search;
			return last;
		},
	},
	{
		name: "method via proxy: p.header.click",
		run: (page) => ProductsPage(page).header.click,
	},
];

const median = (xs: number[]) => xs.toSorted((a, b) => a - b)[Math.floor(xs.length / 2)] ?? 0;

const browser = await chromium.launch();
try {
	const page = await browser.newPage();
	let sink = 0;
	console.log(`${ROUNDS} rounds x ${ITERATIONS} iterations, median ns/op (min-max)\n`);
	for (const c of cases) {
		for (let i = 0; i < 1_000; i++) c.run(page); // warm up
		const samples: number[] = [];
		for (let r = 0; r < ROUNDS; r++) {
			const start = process.hrtime.bigint();
			for (let i = 0; i < ITERATIONS; i++) if (c.run(page)) sink++;
			samples.push(Number(process.hrtime.bigint() - start) / ITERATIONS);
		}
		const [lo, hi] = [Math.min(...samples), Math.max(...samples)];
		console.log(
			`${c.name.padEnd(40)} ${median(samples).toFixed(0).padStart(7)} ns  (${lo.toFixed(0)}-${hi.toFixed(0)})`,
		);
	}
	// Every iteration must have produced a value, or the loop measured nothing.
	if (sink !== cases.length * ROUNDS * ITERATIONS) throw new Error(`only ${sink} results`);

	// For scale: one browser round trip, which every real action or assertion pays.
	await page.setContent("<h1>Products</h1>");
	const heading = page.getByRole("heading");
	for (let i = 0; i < 50; i++) await heading.isVisible();
	const start = process.hrtime.bigint();
	for (let i = 0; i < 500; i++) {
		if (!(await heading.isVisible())) throw new Error("heading not visible");
	}
	const roundTrip = Number(process.hrtime.bigint() - start) / 500;
	console.log(
		`\n${"reference: one isVisible() round trip".padEnd(40)} ${roundTrip.toFixed(0).padStart(7)} ns`,
	);
} finally {
	await browser.close();
}

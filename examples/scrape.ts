// Scraping with the same page definitions: run `npm run scrape`.
import { chromium } from "@playwright/test";
import { startFixtureServer } from "../fixtures/server.js";
import { ProductPage, ProductsPage } from "./pages.js";

const server = await startFixtureServer();
const browser = await chromium.launch();
const pwPage = await browser.newPage({ baseURL: server.url });

const list = await ProductsPage(pwPage).load();

const rows = [];
for (const card of await list.products.all()) {
	const href = await card.link.getAttribute("href");
	const id = href?.split("/").pop() ?? "";
	const detail = await ProductPage(await browser.newPage({ baseURL: server.url })).load({ id });
	rows.push({
		id,
		name: await card.name.innerText(),
		price: await card.price.innerText(),
		tags: await card.tags.allInnerTexts(),
		inStock: (await card.addToCart.count()) > 0,
		stock: Number(await detail.stock.innerText()),
	});
	await detail.page().close();
}

console.table(rows);
await browser.close();
await server.close();

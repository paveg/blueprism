// Tiny fixture shop: /products and /products/:id. No dependencies.
import { createServer } from "node:http";

const products = [
	{ id: 1, name: "Ceramic Mug", price: 1800, tags: ["kitchen", "gift"], stock: 12 },
	{ id: 2, name: "Linen Apron", price: 4200, tags: ["kitchen"], stock: 0 },
	{ id: 3, name: "Brass Bookmark", price: 900, tags: ["gift", "stationery"], stock: 40 },
];

const yen = (n: number) => `¥${n.toLocaleString("en-US")}`;

const layout = (title: string, body: string) => `<!doctype html>
<html><head><title>${title}</title></head><body>
<header class="site-header">
  <a href="/products" class="logo">Fixture Shop</a>
  <form role="search" action="/products"><input type="search" name="q" aria-label="Search products"><button>Search</button></form>
  <span class="cart-count" aria-label="Cart items">0</span>
</header>
<main>${body}</main>
<script>
  let n = 0;
  document.querySelectorAll("button.add").forEach((b) => b.addEventListener("click", () => {
    document.querySelector(".cart-count").textContent = String(++n);
  }));
</script>
</body></html>`;

const card = (p: (typeof products)[number]) => `
<article class="product" data-id="${p.id}">
  <h2><a href="/products/${p.id}">${p.name}</a></h2>
  <p class="price">${yen(p.price)}</p>
  <ul class="tags">${p.tags.map((t) => `<li>${t}</li>`).join("")}</ul>
  ${p.stock > 0 ? `<button class="add">Add to cart</button>` : `<span class="sold-out">Sold out</span>`}
</article>`;

export const startFixtureServer = (port = 0) =>
	new Promise<{ url: string; close: () => Promise<void> }>((resolve) => {
		const server = createServer((req, res) => {
			const url = new URL(req.url ?? "/", "http://x");
			const detail = url.pathname.match(/^\/products\/(\d+)$/);
			res.setHeader("content-type", "text/html; charset=utf-8");
			if (url.pathname === "/products") {
				const q = (url.searchParams.get("q") ?? "").toLowerCase();
				const hits = products.filter((p) => p.name.toLowerCase().includes(q));
				res.end(
					layout(
						"Products",
						`<h1>Products</h1><p class="result-count">${hits.length} items</p>${hits.map(card).join("")}`,
					),
				);
			} else if (detail) {
				const p = products.find((x) => x.id === Number(detail[1]));
				if (!p) {
					res.statusCode = 404;
					res.end(layout("Not found", "<h1>Not found</h1>"));
					return;
				}
				res.end(
					layout(
						p.name,
						`<nav aria-label="Breadcrumb"><a href="/products">Products</a> / <span>${p.name}</span></nav>${card(p)}<dl class="specs"><dt>Stock</dt><dd>${p.stock}</dd></dl>`,
					),
				);
			} else {
				res.statusCode = 404;
				res.end(layout("Not found", "<h1>Not found</h1>"));
			}
		});
		server.listen(port, "127.0.0.1", () => {
			const addr = server.address();
			const actual = typeof addr === "object" && addr ? addr.port : port;
			resolve({
				url: `http://127.0.0.1:${actual}`,
				close: () => new Promise((r) => server.close(() => r())),
			});
		});
	});

if (import.meta.url === `file://${process.argv[1]}`) {
	const { url } = await startFixtureServer(Number(process.env.PORT ?? 4173));
	console.log(`fixture shop on ${url}/products`);
}

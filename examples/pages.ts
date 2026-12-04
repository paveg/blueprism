// Page definitions: the whole structure of the site in one readable place.
import { definePage, param, schema, section, sections } from "../src/index.js";

// Reusable section schema (SitePrism's `section` class).
export const ProductCard = schema({
	name: (r) => r.getByRole("heading"),
	link: (r) => r.getByRole("heading").getByRole("link"),
	price: ".price",
	tags: ".tags li", // one Locator matching many: use .allTextContents(), .nth(), etc.
	addToCart: (r) => r.getByRole("button", { name: "Add to cart" }),
	soldOut: ".sold-out",
});

export const Header = schema({
	search: (r) => r.getByRole("searchbox", { name: "Search products" }),
	submit: (r) => r.getByRole("search").getByRole("button"),
	cartCount: (r) => r.getByLabel("Cart items"),
});

export const ProductsPage = definePage(
	"/products",
	{
		header: section(".site-header", Header),
		heading: (r) => r.getByRole("heading", { level: 1 }),
		resultCount: ".result-count",
		products: sections("article.product", ProductCard),
		// An element that takes arguments; with a schema, the result has child elements
		productNamed: param(
			(r, name: string) => r.locator("article.product").filter({ hasText: name }),
			ProductCard,
		),
	},
	{ name: "ProductsPage", expected: ["heading", "products"] },
);

export const ProductPage = definePage(
	"/products/:id",
	{
		header: section(".site-header", Header),
		breadcrumb: section((r) => r.getByRole("navigation", { name: "Breadcrumb" }), {
			products: (r) => r.getByRole("link", { name: "Products" }),
			current: "span",
		}),
		product: section("article.product", ProductCard),
		stock: ".specs dd",
	},
	{ name: "ProductPage" },
);

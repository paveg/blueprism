import type { Locator, Page } from "playwright-core";

/**
 * How to find something, relative to its parent's root Locator.
 * - string: passed to `root.locator(...)` (CSS, text=, xpath=, etc.)
 * - function: any Playwright query, e.g. `(r) => r.getByRole("button", { name: "Save" })`
 */
export type Finder = string | ((root: Locator) => Locator);

export type SectionDef<S extends Schema> = {
	readonly kind: "section";
	readonly scope: Finder;
	readonly schema: S;
};

export type SectionsDef<S extends Schema> = {
	readonly kind: "sections";
	readonly scope: Finder;
	readonly schema: S;
};

export type Schema = {
	readonly [key: string]: Finder | SectionDef<Schema> | SectionsDef<Schema>;
};

/** A resolved section: every element is a plain Playwright Locator. `$` is the section's root. */
export type Section<S extends Schema> = {
	readonly [K in keyof S]: S[K] extends Finder
		? Locator
		: S[K] extends SectionDef<infer T>
			? Section<T>
			: S[K] extends SectionsDef<infer T>
				? Sections<T>
				: never;
} & { readonly $: Locator };

/** A repeated section (SitePrism's `sections`). `$` matches every item. */
export type Sections<S extends Schema> = {
	readonly $: Locator;
	readonly nth: (index: number) => Section<S>;
	readonly first: () => Section<S>;
	readonly last: () => Section<S>;
	readonly filter: (options: Parameters<Locator["filter"]>[0]) => Sections<S>;
	readonly all: () => Promise<Section<S>[]>;
	readonly count: () => Promise<number>;
};

export type PageObject<S extends Schema> = Section<S> & {
	readonly page: Page;
	/** Navigate to the page URL. `:name` placeholders are filled from `params`. */
	readonly load: (params?: Record<string, string | number>) => Promise<PageObject<S>>;
	/** True when the current URL matches this page's URL pattern. */
	readonly isCurrent: () => boolean;
};

export type PageDef<S extends Schema> = {
	readonly url: string;
	readonly schema: S;
	(page: Page): PageObject<S>;
};

/** Identity helper so a reusable schema keeps its literal type. */
export const schema = <const S extends Schema>(s: S): S => s;

export const section = <const S extends Schema>(scope: Finder, s: S): SectionDef<S> => ({
	kind: "section",
	scope,
	schema: s,
});

export const sections = <const S extends Schema>(scope: Finder, s: S): SectionsDef<S> => ({
	kind: "sections",
	scope,
	schema: s,
});

const find = (root: Locator, finder: Finder): Locator =>
	typeof finder === "string" ? root.locator(finder) : finder(root);

const isDef = (v: unknown): v is SectionDef<Schema> | SectionsDef<Schema> =>
	typeof v === "object" && v !== null && "kind" in v;

const bindSections = <S extends Schema>(all: Locator, s: S): Sections<S> => ({
	$: all,
	nth: (i) => bind(all.nth(i), s),
	first: () => bind(all.first(), s),
	last: () => bind(all.last(), s),
	filter: (options) => bindSections(all.filter(options), s),
	all: async () => (await all.all()).map((item) => bind(item, s)),
	count: () => all.count(),
});

export const bind = <S extends Schema>(root: Locator, s: S): Section<S> => {
	const out: Record<string, unknown> = { $: root };
	for (const [key, entry] of Object.entries(s)) {
		if (!isDef(entry)) {
			out[key] = find(root, entry);
		} else if (entry.kind === "section") {
			out[key] = bind(find(root, entry.scope), entry.schema);
		} else {
			out[key] = bindSections(find(root, entry.scope), entry.schema);
		}
	}
	return out as Section<S>;
};

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const urlPattern = (url: string): RegExp =>
	new RegExp(
		`^${escapeRegExp(url.split("?")[0]).replace(/:([A-Za-z_]\w*)/g, "[^/?#]+")}(?:[?#].*)?$`,
	);

const fillUrl = (url: string, params: Record<string, string | number> = {}): string =>
	url.replace(/:([A-Za-z_]\w*)/g, (_, name: string) => {
		if (!(name in params)) throw new Error(`Missing URL param "${name}" for ${url}`);
		return encodeURIComponent(String(params[name]));
	});

/**
 * Define a page. Calling the result with a Playwright Page returns the page object.
 *
 *   const ProductsPage = page("/products", { heading: (r) => r.getByRole("heading") });
 *   const p = ProductsPage(pwPage);
 */
export const page = <const S extends Schema>(url: string, s: S): PageDef<S> => {
	const pattern = urlPattern(url);
	const def = (pwPage: Page): PageObject<S> => {
		const po: PageObject<S> = {
			...bind(pwPage.locator(":root"), s),
			page: pwPage,
			load: async (params) => {
				await pwPage.goto(fillUrl(url, params));
				return po;
			},
			isCurrent: () => {
				const current = new URL(pwPage.url());
				return pattern.test(current.pathname + current.search);
			},
		};
		return po;
	};
	return Object.assign(def, { url, schema: s });
};

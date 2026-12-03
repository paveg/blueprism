import type { Locator, Page } from "playwright-core";

/**
 * How to find something, relative to its parent's Locator.
 * - string: passed to `root.locator(...)` (CSS, text=, xpath=, etc.)
 * - function: any Playwright query, e.g. `(r) => r.getByRole("button", { name: "Save" })`
 */
export type Finder = string | ((root: Locator) => Locator);

/** An element that takes arguments, e.g. "the row named X". Build it with `param()`. */
export type ParamDef<A extends unknown[]> = {
	readonly kind: "param";
	readonly find: (root: Locator, ...args: A) => Locator;
};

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

export type Entry =
	| Finder
	// Argument lists are contravariant, so only `any` admits every ParamDef.
	// oxlint-disable-next-line typescript/no-explicit-any
	| ParamDef<any>
	| SectionDef<Schema>
	| SectionsDef<Schema>;

export type Schema = { readonly [key: string]: Entry };

/** Members of a page object besides its elements. */
type PageMember = "load" | "isCurrent";

/** Keys a schema may not use: they would shadow Locator or page-object members. */
export type ReservedKey = keyof Locator | PageMember;

/** Rejects schemas whose keys (at any depth) shadow Locator or page-object members. */
export type Checked<S> = S & {
	readonly [K in keyof S]: K extends ReservedKey
		? never
		: S[K] extends SectionDef<infer T> | SectionsDef<infer T>
			? S[K] & { readonly schema: Checked<T> }
			: S[K];
};

type Resolve<E> = E extends Finder
	? Locator
	: E extends ParamDef<infer A>
		? (...args: A) => Locator
		: E extends SectionDef<infer T>
			? Section<T>
			: E extends SectionsDef<infer T>
				? Sections<T>
				: never;

type Children<S extends Schema> = { readonly [K in keyof S]: Resolve<S[K]> };

/** A section is the scope Locator itself, with its elements as properties. */
export type Section<S extends Schema> = Locator & Children<S>;

/**
 * A repeated section (SitePrism's `sections`): a Locator over every item. Element properties
 * match that element in every item; `nth` / `first` / `last` / `filter` / `all` keep the schema.
 */
export type Sections<S extends Schema> = Omit<
	Locator,
	"nth" | "first" | "last" | "filter" | "all"
> &
	Children<S> & {
		readonly nth: (index: number) => Section<S>;
		readonly first: () => Section<S>;
		readonly last: () => Section<S>;
		readonly filter: (options?: Parameters<Locator["filter"]>[0]) => Sections<S>;
		readonly all: () => Promise<Section<S>[]>;
	};

export type LoadOptions = {
	/** Appended to the URL as a query string. */
	readonly query?: Record<string, string | number>;
	/** Timeout for waiting on `expected` elements, in ms. Defaults to Playwright's. */
	readonly timeout?: number;
};

/** The page's root (`:root`) Locator with its elements; `page()` returns the Playwright Page. */
export type PageObject<S extends Schema> = Section<S> & {
	/**
	 * Navigate to the page URL, then wait for the `expected` elements to be visible.
	 * `:name` placeholders are filled from `params`.
	 */
	readonly load: (
		params?: Record<string, string | number>,
		options?: LoadOptions,
	) => Promise<PageObject<S>>;
	/** True when the current URL matches this page's URL template. */
	readonly isCurrent: () => boolean;
};

export type PageOptions<S extends Schema> = {
	/** Prefix for element descriptions in errors and traces. Defaults to the URL template. */
	readonly name?: string;
	/** Elements `load()` waits for before returning. */
	readonly expected?: readonly (keyof S & string)[];
};

export type PageDef<S extends Schema> = {
	readonly url: string;
	readonly schema: S;
	/** Matches full URLs of this page; pass it to `expect(page).toHaveURL()`. */
	readonly pattern: RegExp;
	(page: Page): PageObject<S>;
};

/** Identity helper so a reusable schema keeps its literal type. */
export const schema = <const S extends Schema>(s: S): S => s;

export const param = <A extends unknown[]>(
	find: (root: Locator, ...args: A) => Locator,
): ParamDef<A> => ({ kind: "param", find });

export const section = <const S extends Schema>(scope: Finder, s: Checked<S>): SectionDef<S> => ({
	kind: "section",
	scope,
	schema: s,
});

export const sections = <const S extends Schema>(scope: Finder, s: Checked<S>): SectionsDef<S> => ({
	kind: "sections",
	scope,
	schema: s,
});

const find = (root: Locator, finder: Finder): Locator =>
	typeof finder === "string" ? root.locator(finder) : finder(root);

const resolve = (root: Locator, entry: Entry, path: string): unknown => {
	if (typeof entry === "string" || typeof entry === "function") {
		return find(root, entry).describe(path);
	}
	switch (entry.kind) {
		case "param":
			return (...args: unknown[]) =>
				entry
					.find(root, ...args)
					.describe(`${path}(${args.map((a) => JSON.stringify(a)).join(", ")})`);
		case "section":
			return attach(find(root, entry.scope).describe(path), entry.schema, path);
		case "sections":
			return collection(find(root, entry.scope), entry.schema, path);
	}
};

/** Wrap a Locator so schema keys resolve to child elements; everything else is the Locator. */
const attach = (
	target: Locator,
	s: Schema,
	path: string,
	extra: Record<string, unknown> = {},
): unknown =>
	new Proxy(target, {
		get: (t, key) => {
			if (typeof key === "string") {
				if (Object.hasOwn(extra, key)) return extra[key];
				if (Object.hasOwn(s, key)) return resolve(t, s[key] as Entry, `${path}.${key}`);
			}
			const value: unknown = Reflect.get(t, key, t);
			return typeof value === "function" ? value.bind(t) : value;
		},
	});

const collection = (all: Locator, s: Schema, path: string): unknown => {
	const item = (loc: Locator, label: string) => attach(loc.describe(label), s, label);
	return attach(all.describe(path), s, path, {
		nth: (i: number) => item(all.nth(i), `${path}[${i}]`),
		first: () => item(all.first(), `${path}[0]`),
		last: () => item(all.last(), `${path}[-1]`),
		filter: (options?: Parameters<Locator["filter"]>[0]) =>
			collection(all.filter(options), s, `${path}.filter`),
		all: async () => (await all.all()).map((loc, i) => item(loc, `${path}[${i}]`)),
	});
};

const PARAM = /:([A-Za-z_]\w*)/g;

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const urlPattern = (url: string): RegExp =>
	new RegExp(
		`^(?:[a-z][a-z0-9+.-]*://[^/]+)?${escapeRegExp(url.split("?")[0] ?? "").replace(PARAM, "[^/?#]+")}(?:[?#].*)?$`,
		"i",
	);

const buildUrl = (
	url: string,
	params: Record<string, string | number> = {},
	query: Record<string, string | number> = {},
): string => {
	const path = url.replace(PARAM, (_, name: string) => {
		if (!(name in params)) throw new Error(`Missing URL param "${name}" for ${url}`);
		return encodeURIComponent(String(params[name]));
	});
	const qs = new URLSearchParams(
		Object.entries(query).map(([k, v]) => [k, String(v)] as [string, string]),
	).toString();
	return qs ? `${path}${path.includes("?") ? "&" : "?"}${qs}` : path;
};

/**
 * Define a page. Calling the result with a Playwright Page returns the page object.
 *
 *   const ProductsPage = definePage("/products", { heading: (r) => r.getByRole("heading") });
 *   const p = await ProductsPage(page).load();
 */
export const definePage = <const S extends Schema>(
	url: string,
	s: Checked<S>,
	options: PageOptions<S> = {},
): PageDef<S> => {
	const pattern = urlPattern(url);
	const name = options.name ?? url;
	const def = (pwPage: Page): PageObject<S> => {
		const po = attach(pwPage.locator(":root").describe(name), s, name, {
			load: async (
				params?: Record<string, string | number>,
				loadOptions: LoadOptions = {},
			): Promise<PageObject<S>> => {
				await pwPage.goto(buildUrl(url, params, loadOptions.query));
				for (const key of options.expected ?? []) {
					// first(): a collection matches many elements, and waitFor is strict
					await (po[key] as Locator)
						.first()
						.waitFor({ timeout: loadOptions.timeout })
						.catch((cause: unknown) => {
							throw new Error(`${name}.${key} did not become visible after load`, { cause });
						});
				}
				return po;
			},
			isCurrent: () => pattern.test(pwPage.url()),
		}) as PageObject<S>;
		return po;
	};
	return Object.assign(def, { url, schema: s as S, pattern });
};

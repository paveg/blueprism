import type { Locator, Page } from "playwright-core";

/**
 * Where a finder searches: the parent section's Locator, or the Page for top-level elements.
 * Top-level elements are built from the Page (not a `:root` Locator) so they also work as
 * `filter({ has })` arguments.
 */
export type Scope = Pick<
	Locator,
	| "locator"
	| "getByRole"
	| "getByText"
	| "getByLabel"
	| "getByPlaceholder"
	| "getByAltText"
	| "getByTitle"
	| "getByTestId"
	| "frameLocator"
>;

/**
 * How to find something, relative to its parent.
 * - string: passed to `root.locator(...)` (CSS, text=, xpath=, etc.)
 * - function: any Playwright query, e.g. `(r) => r.getByRole("button", { name: "Save" })`
 */
export type Finder = string | ((root: Scope) => Locator);

/**
 * An element that takes arguments, e.g. "the row named X". Build it with `param()`.
 * With a schema, the result is a section: the Locator plus its child elements.
 */
export type ParamDef<A extends unknown[], S extends Schema | undefined = undefined> = {
	readonly kind: "param";
	readonly find: (root: Scope, ...args: A) => Locator;
	readonly schema: S;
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
	| ParamDef<any, Schema | undefined>
	| SectionDef<Schema>
	| SectionsDef<Schema>;

export type Schema = { readonly [key: string]: Entry };

/** Members of a page object besides its elements; `then` would make it a thenable. */
type PageMember = "load" | "isCurrent" | "then";

/** Keys a schema may not use: they would shadow Locator or page-object members. */
export type ReservedKey = keyof Locator | PageMember;

/** Rejects schemas whose keys (at any depth) shadow Locator or page-object members. */
export type Checked<S> = S & {
	readonly [K in keyof S]: K extends ReservedKey
		? never
		: S[K] extends
					| SectionDef<infer T>
					| SectionsDef<infer T>
					// oxlint-disable-next-line typescript/no-explicit-any -- see Entry
					| ParamDef<any, infer T extends Schema>
			? S[K] & { readonly schema: Checked<T> }
			: S[K];
};

type Resolve<E> = E extends Finder
	? Locator
	: E extends ParamDef<infer A, infer T>
		? (...args: A) => T extends Schema ? Section<T> : Locator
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
		readonly filter: (options?: FilterOptions) => Sections<S>;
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

type ExpectableKey<S extends Schema> = {
	[K in keyof S]: S[K] extends ParamDef<infer _> ? never : K;
}[keyof S] &
	string;

/** The page object type of a page definition: `PageObjectOf<typeof ProductsPage>`. */
export type PageObjectOf<D extends PageDef<Schema>> =
	D extends PageDef<infer S> ? PageObject<S> : never;

export type PageOptions<S extends Schema> = {
	/** Prefix for element descriptions in errors and traces. Defaults to the URL template. */
	readonly name?: string;
	/** Elements `load()` waits for before returning. `param` elements need arguments, so not those. */
	readonly expected?: readonly ExpectableKey<S>[];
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

type Param = {
	<A extends unknown[]>(find: (root: Scope, ...args: A) => Locator): ParamDef<A>;
	<A extends unknown[], const S extends Schema>(
		find: (root: Scope, ...args: A) => Locator,
		s: Checked<S>,
	): ParamDef<A, S>;
};

/**
 * An element that takes arguments. With a schema, each call returns a section:
 * `param((r, name: string) => r.getByRole("region", { name }), { title: "h2" })`.
 */
export const param: Param = (
	find: (root: Scope, ...args: unknown[]) => Locator,
	s?: Schema,
	// The overloads above give callers the precise type; one implementation serves both.
	// oxlint-disable-next-line typescript/no-explicit-any
): ParamDef<any, any> => ({
	kind: "param",
	find,
	schema: s,
});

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

const find = (root: Scope, finder: Finder): Locator =>
	typeof finder === "string" ? root.locator(finder) : finder(root);

const label = (arg: unknown): string => {
	if (typeof arg === "string") return JSON.stringify(arg);
	if (typeof arg === "bigint") return `${arg}n`;
	if (arg instanceof RegExp || typeof arg !== "object") return String(arg);
	try {
		return JSON.stringify(arg);
	} catch {
		return String(arg);
	}
};

type FilterOptions = Parameters<Locator["filter"]>[0];

/** Filter options as code: `{ hasText: "Mug", has: ProductsPage.soldOut }`. */
const filterLabel = (options: FilterOptions = {}): string => {
	const parts = Object.entries(options)
		.filter(([, v]) => v !== undefined)
		// Locators print their describe() name (or selector); strings, RegExps and booleans as code.
		.map(
			([k, v]) => `${k}: ${typeof v === "object" && !(v instanceof RegExp) ? String(v) : label(v)}`,
		);
	return parts.length ? `{ ${parts.join(", ")} }` : "";
};

const resolve = (root: Scope, entry: Entry, path: string): unknown => {
	if (typeof entry === "string" || typeof entry === "function") {
		return find(root, entry).describe(path);
	}
	switch (entry.kind) {
		case "param":
			return (...args: unknown[]) => {
				const p = `${path}(${args.map(label).join(", ")})`;
				const loc = entry.find(root, ...args).describe(p);
				return entry.schema ? attach(loc, entry.schema, p) : loc;
			};
		case "section":
			return attach(find(root, entry.scope).describe(path), entry.schema, path);
		case "sections":
			return collection(find(root, entry.scope), entry.schema, path);
	}
};

/**
 * Per-wrapper state. It is also the Proxy handler: `get` is one shared function, so a wrapper
 * costs one object, and its cache is created on the first read.
 */
type Wrapper = {
	readonly get: (this: Wrapper, t: Locator, key: PropertyKey, self: unknown) => unknown;
	readonly s: Schema;
	readonly path: string;
	/** Where children are searched: the wrapped Locator, or the Page for a page object. */
	readonly scope: Scope;
	/** For a collection: the Locator over all items, before describe(). */
	readonly base: Locator;
	/** Extra members (collection methods, load / isCurrent), built on first read. */
	readonly members: Members;
	cache: Map<PropertyKey, unknown> | undefined;
};

type Members = { readonly [key: string]: (w: Wrapper, self: unknown) => unknown };

/**
 * Wrap a Locator so schema keys resolve to child elements; everything else is the Locator.
 *
 * Locators are immutable, so each child and each bound Locator method is built once per wrapper
 * and reused: repeated access is a Map lookup, and `p.header === p.header`.
 */
const attach = (
	target: Locator,
	s: Schema,
	path: string,
	members: Members = NO_MEMBERS,
	scope: Scope = target,
	base: Locator = target,
): unknown =>
	new Proxy(target, { get: lookup, s, path, scope, base, members, cache: undefined } as Wrapper);

const NO_MEMBERS: Members = {};

// A `function` because the Proxy passes the handler (the Wrapper) as `this`.
function lookup(this: Wrapper, t: Locator, key: PropertyKey, self: unknown): unknown {
	const cache = (this.cache ??= new Map());
	if (cache.has(key)) return cache.get(key);
	let value: unknown;
	if (typeof key === "string" && Object.hasOwn(this.members, key)) {
		value = (this.members[key] as Members[string])(this, self);
	} else if (typeof key === "string" && Object.hasOwn(this.s, key)) {
		value = resolve(this.scope, this.s[key] as Entry, `${this.path}.${key}`);
	} else {
		value = Reflect.get(t, key, t);
		if (typeof value !== "function") return value;
		value = value.bind(t);
	}
	cache.set(key, value);
	return value;
}

const item = (loc: Locator, s: Schema, path: string) => attach(loc.describe(path), s, path);

const COLLECTION: Members = {
	nth:
		({ base, s, path }) =>
		(i: number) =>
			item(base.nth(i), s, `${path}[${i}]`),
	first:
		({ base, s, path }) =>
		() =>
			item(base.first(), s, `${path}[0]`),
	last:
		({ base, s, path }) =>
		() =>
			item(base.last(), s, `${path}[-1]`),
	filter:
		({ base, s, path }) =>
		(options?: FilterOptions) =>
			collection(base.filter(options), s, `${path}.filter(${filterLabel(options)})`),
	all:
		({ base, s, path }) =>
		async () =>
			(await base.all()).map((loc, i) => item(loc, s, `${path}[${i}]`)),
};

const collection = (all: Locator, s: Schema, path: string): unknown =>
	attach(all.describe(path), s, path, COLLECTION, undefined, all);

/** `:name` right after a `/` is a URL param; other colons (`/wiki/Special:Search`) are literal. */
const PARAM = /(?<=\/):([A-Za-z_]\w*)/g;

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Split a URL template at its fragment: [before `#`, `#...` or ""]. */
const splitHash = (url: string): [string, string] => {
	const i = url.indexOf("#");
	return i === -1 ? [url, ""] : [url.slice(0, i), url.slice(i)];
};

const ORIGIN = "[a-z][a-z0-9+.-]*://[^/?#]+";

/**
 * Matches full URLs of the page: the template's path (each param matches one segment, and a
 * trailing slash is optional), the template's own query parameters first (others may follow),
 * and any fragment. A template without a leading `/` is relative to the base path `baseURL` adds.
 */
/** Percent-encode a template the way the browser shows its URL; leave malformed escapes alone. */
const encodeTemplate = (s: string): string => {
	try {
		return encodeURI(decodeURI(s));
	} catch {
		return s;
	}
};

const urlPattern = (url: string): RegExp => {
	// The browser reports URLs percent-encoded and with a lowercase scheme and host.
	const [beforeHash] = splitHash(
		encodeTemplate(url).replace(new RegExp(`^${ORIGIN}`, "i"), (o) => o.toLowerCase()),
	);
	const q = beforeHash.indexOf("?");
	const rawPath = (q === -1 ? beforeHash : beforeHash.slice(0, q)).replace(/^\.\//, "");
	const query = q === -1 ? "" : beforeHash.slice(q + 1);
	const path = escapeRegExp(rawPath.replace(/\/$/, "")).replace(
		/(?<=\/):([A-Za-z_]\w*)/g,
		"[^/?#]+",
	);
	const origin = new RegExp(`^${ORIGIN}`).test(rawPath)
		? ""
		: rawPath.startsWith("/")
			? `(?:${ORIGIN})?`
			: `(?:${ORIGIN})?(?:/[^?#]*)?/`;
	const rest = query ? `/?\\?${escapeRegExp(query)}(?:&[^#]*)?(?:#.*)?` : "/?(?:[?#].*)?";
	return new RegExp(`^${origin}${path}${rest}$`);
};

const buildUrl = (
	url: string,
	params: Record<string, string | number> = {},
	query: Record<string, string | number> = {},
): string => {
	const [beforeHash, hash] = splitHash(url);
	const path = beforeHash.replace(PARAM, (_, name: string) => {
		if (!Object.hasOwn(params, name)) throw new Error(`Missing URL param "${name}" for ${url}`);
		return encodeURIComponent(String(params[name]));
	});
	const qs = new URLSearchParams(
		Object.entries(query).map(([k, v]) => [k, String(v)] as [string, string]),
	).toString();
	return `${qs ? `${path}${path.includes("?") ? "&" : "?"}${qs}` : path}${hash}`;
};

/** Reject schema keys that shadow members of the Locator they will live on (runtime twin of Checked). */
const assertNoReserved = (s: Schema, probe: Locator, path: string): void => {
	for (const [key, entry] of Object.entries(s)) {
		if (key === "load" || key === "isCurrent" || key === "then" || key in probe) {
			throw new Error(`${path}.${key}: schema key shadows a Locator or page-object member`);
		}
		if (typeof entry === "object" && entry.schema) {
			assertNoReserved(entry.schema, probe, `${path}.${key}`);
		}
	}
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
	// Locator members are the same for every page, so the schema is checked on first use only:
	// a passing check replaces itself with a no-op.
	let check = (root: Locator): void => {
		assertNoReserved(s, root, name);
		check = () => {};
	};
	// Built once per definition; each page object reads its Page through the root Locator.
	const members: Members = {
		load:
			(_, self) =>
			async (
				params?: Record<string, string | number>,
				loadOptions: LoadOptions = {},
			): Promise<PageObject<S>> => {
				const po = self as PageObject<S>;
				await po.page().goto(buildUrl(url, params, loadOptions.query));
				for (const key of options.expected ?? []) {
					try {
						// first(): a collection matches many elements, and waitFor is strict
						await (po[key] as Locator).first().waitFor({ timeout: loadOptions.timeout });
					} catch (cause) {
						throw new Error(`${name}.${key} did not become visible after load`, { cause });
					}
				}
				return po;
			},
		isCurrent: (_, self) => () => pattern.test((self as Locator).page().url()),
	};
	const def = (pwPage: Page): PageObject<S> => {
		const root = pwPage.locator(":root");
		check(root);
		return attach(root.describe(name), s, name, members, pwPage) as PageObject<S>;
	};
	return Object.assign(def, { url, schema: s as S, pattern });
};

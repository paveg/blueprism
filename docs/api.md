# API reference

Everything blueprism exports. Anything not listed here is Playwright's own `Locator` API.

```ts
import { definePage, param, schema, section, sections } from "blueprism";
import type { PageDef, PageObject, Section, Sections, Schema, Finder } from "blueprism";
```

## Finder

```ts
type Finder = string | ((root: Scope) => Locator);
```

How to find an element relative to its parent. A string goes to `root.locator(string)`. A
function receives the parent and may use any query: `getByRole`, `getByText`, `getByLabel`,
`getByPlaceholder`, `getByAltText`, `getByTitle`, `getByTestId`, `locator`, `frameLocator`.

The parent is the section's Locator inside a section, and the Playwright `Page` at the top level.

## `definePage(url, schema, options?)`

```ts
const definePage: <S extends Schema>(url: string, schema: S, options?: PageOptions<S>) => PageDef<S>;

type PageOptions<S> = {
	name?: string; // prefix for element descriptions; defaults to the URL template
	expected?: (keyof S)[]; // elements load() waits for; not param elements
};
```

Returns a **page definition**:

| Member     | Type                         | Description                                                             |
| ---------- | ---------------------------- | ----------------------------------------------------------------------- |
| `(page)`   | `(page: Page) => PageObject` | builds the page object for a Playwright `Page`; cheap, call it any time |
| `.url`     | `string`                     | the URL template as written                                             |
| `.schema`  | `S`                          | the schema object                                                       |
| `.pattern` | `RegExp`                     | matches full URLs of the page; use with `expect(page).toHaveURL()`      |

**URL templates.** `:name` right after a `/` before any `#` fragment is a parameter that matches one path segment. Other
colons are literal. A trailing slash is optional when matching. The template's own query
parameters must come first in a matching URL; others may follow. Any fragment matches. A template
without a leading `/` is relative to the base path, like Playwright's `baseURL` handling. The template is
matched as the browser reports URLs: percent-encoded, with a lowercase scheme and host.

## Page object

```ts
type PageObject<S> = Section<S> & {
	load(params?: Record<string, string | number>, options?: LoadOptions): Promise<PageObject<S>>;
	isCurrent(): boolean;
};

type LoadOptions = {
	query?: Record<string, string | number>; // appended as a query string, before any #fragment
	timeout?: number; // for each expected element, in ms; defaults to Playwright's
};
```

The page object is the `:root` Locator with the schema's elements as properties.

- `load()` fills `:name` parameters (URL-encoded), navigates with `page.goto`, waits for each
  `expected` element to be visible, and resolves to the page object. It throws
  `Missing URL param "id"` before navigating, and `<Page>.<key> did not become visible after load`
  (with the Playwright error as `cause`) when an expected element does not appear.
- `isCurrent()` is `pattern.test(page.url())`.
- `page()` is Playwright's `Locator.page()`: the underlying `Page`.

## `section(scope, schema)`

```ts
const section: <S extends Schema>(scope: Finder, schema: S) => SectionDef<S>;
type Section<S> = Locator & { readonly [K in keyof S]: Resolve<S[K]> };
```

Resolves to the scope's Locator with the children as properties. Children are searched inside it.

## `sections(scope, schema)`

```ts
const sections: <S extends Schema>(scope: Finder, schema: S) => SectionsDef<S>;
```

Resolves to a Locator over every item, with these differences from a plain Locator:

| Member             | Returns                                                                               |
| ------------------ | ------------------------------------------------------------------------------------- |
| `.<child>`         | that child in every item                                                              |
| `.nth(i)`          | `Section<S>`: one item, described as `<path>[i]`                                      |
| `.first()`         | `Section<S>`, described as `<path>[0]`                                                |
| `.last()`          | `Section<S>`, described as `<path>[-1]`                                               |
| `.filter(options)` | `Sections<S>`: the filtered collection, described `<path>.filter({ hasText: "Mug" })` |
| `.all()`           | `Promise<Section<S>[]>`                                                               |

## `param(find, schema?)`

```ts
const param: {
	<A extends unknown[]>(find: (root: Scope, ...args: A) => Locator): ParamDef<A>;
	<A extends unknown[], S extends Schema>(
		find: (root: Scope, ...args: A) => Locator,
		schema: S,
	): ParamDef<A, S>;
};
```

Without a schema, resolves to a function `(...args: A) => Locator`. With one, to
`(...args: A) => Section<S>`: the Locator with its child elements, as `section` gives. The
returned Locator is described with its arguments, for example `Page.row("alice", 2)`, and its
children continue the path: `Page.card("Mug").price`.

## `schema(object)`

```ts
const schema: <S extends Schema>(s: S) => S;
```

Returns its argument unchanged. It exists so a schema declared on its own keeps literal types and
can be shared by several sections and pages.

## `PageObjectOf<typeof Definition>`

```ts
type PageObjectOf<D extends PageDef<Schema>> = D extends PageDef<infer S> ? PageObject<S> : never;
```

The page object type of a definition, for typing helpers and fixtures. Index into it for a
section's type: `PageObjectOf<typeof ProductsPage>["header"]`. Type only; nothing at runtime.

## Identity and caching

Locators are immutable, so each page object builds a child the first time you read it and returns
the same object afterwards: `p.header === p.header`. Each call to the definition, and each
`nth` / `first` / `last` / `filter` / `all` call, and each call of a `param` element, builds fresh
objects.

## Reserved keys

Schema keys may not be names of `Locator` members (`filter`, `count`, `first`, `page`, ...) or page
object members (`load`, `isCurrent`, `then`). The type `Checked<S>` rejects them at compile time
at any depth; a runtime check catches loosely typed schemas when the first page object is created.

## Requirements

- Playwright 1.53 or later (`Locator.describe`). `playwright-core` is a type-only peer dependency;
  blueprism imports nothing from Playwright at runtime.
- Node.js 22 or later, or Bun 1.4.3 or later with Playwright 1.65 or later (`bunx --bun playwright
  test`). ESM and CommonJS builds are included.

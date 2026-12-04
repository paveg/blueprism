// Checks the built package the way users load it. Run after `pnpm build` (pnpm check:package).
// Not a Playwright spec: node --test runs it, so it needs no browser.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { test } from "node:test";

const EXPORTS = ["definePage", "param", "schema", "section", "sections"];

test("D1 ESM entry exposes the public API", async () => {
	const esm = await import("blueprism");
	assert.deepEqual(Object.keys(esm).toSorted(), EXPORTS);
});

test("D2 CommonJS entry exposes the same API", () => {
	const cjs = createRequire(import.meta.url)("blueprism");
	assert.deepEqual(Object.keys(cjs).toSorted(), EXPORTS);
});

test("D3 both builds behave alike", async () => {
	const esm = await import("blueprism");
	const cjs = createRequire(import.meta.url)("blueprism");
	for (const m of [esm, cjs]) {
		const s = { title: "h1" };
		assert.equal(m.schema(s), s);
		assert.equal(m.section(".card", s).scope, ".card");
	}
});

test("D4 tarball holds only the build, docs for agents, README, LICENSE and package.json", () => {
	const [pack] = JSON.parse(
		execFileSync("npm", ["pack", "--dry-run", "--json", "--ignore-scripts"], { encoding: "utf8" }),
	);
	const files = pack.files.map((f) => f.path).toSorted();
	assert.deepEqual(files, [
		"LICENSE",
		"README.md",
		"dist/index.cjs",
		"dist/index.d.cts",
		"dist/index.d.mts",
		"dist/index.mjs",
		"llms.txt",
		"package.json",
	]);
});

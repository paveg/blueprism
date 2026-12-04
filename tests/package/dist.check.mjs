// Checks the built package the way users load it. Run after `pnpm build` (pnpm check:package).
// Not a Playwright spec: node --test runs it, so it needs no browser. D5 installs from the npm
// registry, so it needs network access.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const EXPORTS = ["definePage", "param", "schema", "section", "sections"];
const npm = (args, cwd) => execFileSync("npm", args, { cwd, encoding: "utf8" });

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
	const [pack] = JSON.parse(npm(["pack", "--dry-run", "--json", "--ignore-scripts"], ROOT));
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

// npm installs a non-optional peer at its newest version beside the user's own Playwright, whose
// Page type then does not match blueprism's. Type-check the README quick start against the oldest
// supported Playwright, installed with npm the way users do.
test("D5 npm users on the oldest supported Playwright type-check", () => {
	const dir = mkdtempSync(join(tmpdir(), "blueprism-consumer-"));
	try {
		const [{ filename }] = JSON.parse(
			npm(["pack", "--json", "--ignore-scripts", "--pack-destination", dir], ROOT),
		);
		const minimum = JSON.parse(npm(["pkg", "get", "peerDependencies"], ROOT))[
			"playwright-core"
		].replace(">=", "");
		writeFileSync(join(dir, "package.json"), '{ "private": true, "type": "module" }');
		writeFileSync(
			join(dir, "tsconfig.json"),
			JSON.stringify({
				compilerOptions: { module: "nodenext", strict: true, noEmit: true, skipLibCheck: true },
			}),
		);
		writeFileSync(
			join(dir, "shop.spec.ts"),
			`import { expect, test } from "@playwright/test";
import { definePage, sections } from "blueprism";

const Products = definePage("/products", { products: sections("article", { name: "h2" }) });

test("types", async ({ page }) => {
	const p = await Products(page).load();
	await expect(p.products).toHaveCount(3);
	await p.products.first().name.click();
});
`,
		);
		npm(
			[
				"install",
				"--no-audit",
				"--no-fund",
				"--ignore-scripts",
				`@playwright/test@${minimum}`,
				"typescript@6",
				`./${filename}`,
			],
			dir,
		);
		execFileSync(join(dir, "node_modules/.bin/tsc"), ["-p", dir], { encoding: "utf8" });
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

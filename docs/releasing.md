# Releasing

blueprism is published to npm by [changesets](https://github.com/changesets/changesets) from
GitHub Actions, with npm Trusted Publishing (OIDC) and
[provenance](https://docs.npmjs.com/generating-provenance-statements). The repository holds no npm
token.

## Versions

blueprism follows [Semantic Versioning](https://semver.org). Before 1.0:

| Change                                           | Bump  |
| ------------------------------------------------ | ----- |
| Breaking change to the API or supported versions | minor |
| New feature                                      | minor |
| Bug fix, docs that ship in the package           | patch |

1.0 follows once the API has settled. Raising the minimum Playwright, Node.js or Bun version is a
breaking change.

## Every change

A pull request that changes what users get adds a changeset:

```sh
pnpm changeset   # pick the bump, write one CHANGELOG entry in plain English
```

Changes to tests, CI, the site or the repository's own tooling need none.

## How a release happens

1. A pull request with a changeset merges to main.
2. CI passes on main, and the `Release` workflow opens or updates the **Version Packages** pull
   request. It bumps `package.json` and writes `CHANGELOG.md`. That pull request is marked
   `ci-passed` by the workflow, because a pull request opened by `GITHUB_TOKEN` starts no CI.
3. Merging the Version Packages pull request makes the `Release` workflow publish to npm with
   provenance, push the `v<version>` tag and create the GitHub release.

`pnpm check:package` runs in CI after the build: [publint](https://publint.dev) (strict),
[are the types wrong](https://arethetypeswrong.github.io), an ESM and CommonJS smoke test, a check
of the files in the tarball, and a type-check of an npm project on the oldest supported Playwright ([tests/package/dist.check.mjs](../tests/package/dist.check.mjs)).

## First release (one time)

npm only lets a Trusted Publisher be set on a package that exists, so a maintainer publishes the
first version by hand:

1. Merge the pull request that adds the release setup. The `Release` workflow opens the Version
   Packages pull request for 0.1.0.
2. Check out that pull request's branch (`changeset-release/main`) and publish it from your machine
   with npm 10.7 or later (older npm ignores `--provenance=false` here):

   ```sh
   pnpm install --frozen-lockfile
   npm login
   npm publish --provenance=false   # runs prepublishOnly (pnpm build); provenance needs CI
   ```

3. On npmjs.com, open **blueprism → Settings → Trusted Publisher**, choose GitHub Actions, and
   enter `paveg` / `blueprism` / workflow `release.yml` (no environment). Then, under **Publishing
   access**, choose to require two-factor authentication and disallow tokens.
4. Merge the Version Packages pull request. The workflow sees 0.1.0 on npm and skips publishing.
5. Tag the release at the merge commit:

   ```sh
   git switch main && git pull
   gh release create v0.1.0 --target main --title v0.1.0 --notes "First release. See CHANGELOG.md."
   ```

From 0.1.1 on, step 3 of "How a release happens" publishes with provenance and no manual step.

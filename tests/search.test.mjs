import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const HOME = join("dist", "index.html");
const SEARCH_JS = join("dist", "pagefind", "pagefind.js");

function ensureBuilt() {
  const stale =
    !existsSync(SEARCH_JS) ||
    !existsSync(HOME) ||
    statSync("src/layouts/Base.astro").mtimeMs > statSync(HOME).mtimeMs ||
    statSync("package.json").mtimeMs > statSync(HOME).mtimeMs;
  if (stale) {
    execFileSync("npm", ["run", "build"], { stdio: "inherit" });
  }
}

describe("site search", () => {
  it("builds a Pagefind index and exposes the search control", () => {
    ensureBuilt();
    assert.ok(existsSync(SEARCH_JS), "pagefind index is missing");
    const html = readFileSync(HOME, "utf8");
    for (const needle of [
      'id="search-toggle"',
      'id="site-search"',
      'id="search-input"',
      'id="search-results"',
      'data-pagefind-body',
      '/pagefind/pagefind.js',
    ]) {
      assert.ok(html.includes(needle), `home page is missing ${needle}`);
    }
  });
});

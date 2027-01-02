import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const ARTIFACTS = [
  join("dist", "recipes", "index.html"),
  join("dist", "guide", "index.html"),
  join("dist", "blog", "2026-12-30-precono-hardening-release", "index.html"),
  join("dist", "llms.txt"),
  join("dist", "llms-full.txt"),
];

function ensureBuilt() {
  const needsBuild =
    ARTIFACTS.some((path) => !existsSync(path)) ||
    [
      "src/pages/recipes.astro",
      "src/pages/guide.astro",
      "src/pages/index.astro",
      "public/llms.txt",
      "public/llms-full.txt",
      "src/content/blog/2026-12-30-precono-hardening-release.md",
      "package.json",
    ].some((path) => statSync(path).mtimeMs > statSync(ARTIFACTS[0]).mtimeMs);
  if (needsBuild) {
    execFileSync("npm", ["run", "build"], { stdio: "inherit" });
  }
}

describe("0.1.6 hardening release documentation", () => {
  it("documents trust, repair, adapters, MCP and collector updates in recipes and guide", () => {
    ensureBuilt();
    const recipes = readFileSync(join("dist", "recipes", "index.html"), "utf8");
    for (const needle of [
      "precono repair --check lint",
      "--allow-exec",
      "--trusted-config-sha256",
      "preconod",
      "--http-retries",
      "--http-header",
      "precono-mcp --http",
      "precono/precono-rs@v0.1.10",
      "max-classification: internal",
      "custom",
    ]) {
      assert.ok(recipes.includes(needle), `recipes missing ${JSON.stringify(needle)}`);
    }
    const guide = readFileSync(join("dist", "guide", "index.html"), "utf8");
    for (const needle of [
      "Rust reference workflow CLI (0.1.6+)",
      "--allow-exec",
      "--trusted-config-sha256",
      "oauth-protected-resource",
      "precono_repair",
      "transactional",
      "15",
    ]) {
      assert.ok(guide.includes(needle), `guide missing ${JSON.stringify(needle)}`);
    }
  });

  it("updates llms guides and publishes hardening release notes", () => {
    ensureBuilt();
    const llms = readFileSync(join("dist", "llms.txt"), "utf8");
    assert.ok(llms.includes("2026-12-30-precono-hardening-release"));
    assert.ok(llms.includes("--allow-exec"));
    const full = readFileSync(join("dist", "llms-full.txt"), "utf8");
    for (const needle of [
      "precono repair --check NAME",
      "--allow-exec",
      "--trusted-config-sha256",
      "--http-retries",
      "--http-header",
      "oauth-protected-resource",
      "MCP_TOOL_ERROR",
      "custom",
      "Conformance classes",
    ]) {
      assert.ok(full.includes(needle), `llms-full missing ${JSON.stringify(needle)}`);
    }
    const post = readFileSync(
      join("dist", "blog", "2026-12-30-precono-hardening-release", "index.html"),
      "utf8",
    );
    for (const needle of [
      "0.1.6",
      "Execution trust",
      "--allow-exec",
      "SHA256SUMS",
      "precono repair",
      "MCP_TOOL_ERROR",
      "precono_triage",
      "oauth-protected-resource",
      "Conformance classes",
    ]) {
      assert.ok(post.includes(needle), `release notes missing ${JSON.stringify(needle)}`);
    }
    const feed = readFileSync(join("dist", "news-data", "newsml.xml"), "utf8");
    const canonicals = [...feed.matchAll(/<link\s+rel="irel:canonical"\s+href="([^"]+)"/g)].map(
      (match) => match[1],
    );
    assert.ok(
      canonicals.some(
        (href) => href === "https://www.precono.org/blog/2026-12-30-precono-hardening-release/",
      ),
      "NewsML-G2 feed missing hardening post",
    );
    const home = readFileSync(join("dist", "index.html"), "utf8");
    assert.ok(home.includes("/blog/2026-12-30-precono-hardening-release/"));
  });
});

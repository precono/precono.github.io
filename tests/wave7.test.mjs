import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const ARTIFACTS = [
  join("dist", "recipes", "index.html"),
  join("dist", "guide", "index.html"),
  join("dist", "llms.txt"),
  join("dist", "llms-full.txt"),
  join("dist", ".well-known", "security.txt"),
];

function ensureBuilt() {
  const needsBuild =
    ARTIFACTS.some((path) => !existsSync(path)) ||
    [
      "src/pages/recipes.astro",
      "src/pages/guide.astro",
      "public/llms.txt",
      "public/llms-full.txt",
      "public/.well-known/security.txt",
      "package.json",
    ].some((path) => statSync(path).mtimeMs > statSync(ARTIFACTS[0]).mtimeMs);
  if (needsBuild) {
    execFileSync("npm", ["run", "build"], { stdio: "inherit" });
  }
}

describe("release supply-chain and installer documentation", () => {
  it("documents the verified installer, SBOM and attestations in recipes and guide", () => {
    ensureBuilt();
    const recipes = readFileSync(join("dist", "recipes", "index.html"), "utf8");
    for (const needle of [
      "releases/latest/download/install.sh",
      "SHA256SUMS",
      "sbom.json",
      "CycloneDX",
      "gh attestation verify",
      "cargo install precono",
      "multi-architecture",
      "linux/arm64",
      "VS Code release",
    ]) {
      assert.ok(recipes.includes(needle), `recipes missing ${JSON.stringify(needle)}`);
    }
    const guide = readFileSync(join("dist", "guide", "index.html"), "utf8");
    for (const needle of [
      "releases/latest/download/install.sh",
      "SHA256SUMS",
      "sbom.json",
      "build-provenance",
    ]) {
      assert.ok(guide.includes(needle), `guide missing ${JSON.stringify(needle)}`);
    }
  });

  it("updates llms guides and publishes security.txt", () => {
    ensureBuilt();
    const llms = readFileSync(join("dist", "llms.txt"), "utf8");
    assert.ok(llms.includes("releases/latest/download/install.sh"));
    assert.ok(llms.includes("sbom.json"));
    const full = readFileSync(join("dist", "llms-full.txt"), "utf8");
    for (const needle of [
      "releases/latest/download/install.sh",
      "precono-mcp-<version>.mcpb",
      "install.sh",
      "SHA256SUMS",
      "CycloneDX 1.5",
      "attestation verify",
      "multi-architecture",
      "Go releases",
      "VS Code releases",
    ]) {
      assert.ok(full.includes(needle), `llms-full missing ${JSON.stringify(needle)}`);
    }
    assert.ok(!full.includes("SPRECONO"));
    const security = readFileSync(join("dist", ".well-known", "security.txt"), "utf8");
    assert.ok(security.includes("security/advisories/new"));
    assert.ok(security.includes("https://www.precono.org/.well-known/security.txt"));
  });
});

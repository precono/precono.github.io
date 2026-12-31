import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const ARTIFACTS = [
  join("dist", "index.html"),
  join("dist", "about", "index.html"),
  join("dist", "guide", "index.html"),
  join("dist", "llms.txt"),
  join("dist", "llms-full.txt"),
];

function ensureBuilt() {
  const needsBuild =
    ARTIFACTS.some((path) => !existsSync(path)) ||
    [
      "src/pages/index.astro",
      "src/pages/about.astro",
      "src/pages/guide.astro",
      "public/llms.txt",
      "public/llms-full.txt",
      "package.json",
    ].some((path) => statSync(path).mtimeMs > statSync(ARTIFACTS[0]).mtimeMs);
  if (needsBuild) {
    execFileSync("npm", ["run", "build"], { stdio: "inherit" });
  }
}

describe("what Precono is used for, audiences and use cases", () => {
  it("explains use cases and audiences on the home page, about page and guide", () => {
    ensureBuilt();
    const home = readFileSync(join("dist", "index.html"), "utf8");
    for (const needle of [
      "What it is for",
      "Who it is for",
      "Standardize library diagnostics",
      "Normalize and gate CI findings",
      "Ground agents and editors in diagnostics",
      "Unify channels and export telemetry",
      "Classify, redact and attest",
      "Build compatible runtimes and integrations",
      "library, linter and compiler authors",
      "observability, security and compliance teams",
    ]) {
      assert.ok(home.includes(needle), `home missing ${JSON.stringify(needle)}`);
    }
    const about = readFileSync(join("dist", "about", "index.html"), "utf8");
    for (const needle of [
      "Who it is for",
      "What it is used for",
      "Library, linter, compiler and tool authors",
      "CI, build and platform engineers",
      "AI-agent, editor and integration developers",
      "Observability, security and compliance teams",
      "Standardized library diagnostics",
      "Agent-assisted diagnosis and repair",
      "Logging channels and telemetry routing",
    ]) {
      assert.ok(about.includes(needle), `about missing ${JSON.stringify(needle)}`);
    }
    const guide = readFileSync(join("dist", "guide", "index.html"), "utf8");
    for (const needle of [
      "What it is used for",
      "Who it is for",
      "Library, linter, compiler and tool authors",
      "role-based recipes",
      "interop guide",
      "precono init",
      "precono doctor",
      "precono completions bash|zsh|fish|powershell",
    ]) {
      assert.ok(guide.includes(needle), `guide missing ${JSON.stringify(needle)}`);
    }
  });

  it("publishes audience and use-case summaries for agents", () => {
    ensureBuilt();
    const llms = readFileSync(join("dist", "llms.txt"), "utf8");
    for (const needle of [
      "## What Precono is used for",
      "## Who it is for",
      "Library, linter, compiler and tool authors",
      "Observability, security and compliance teams",
      "shared conformance vectors",
      "precono init",
      "precono doctor",
    ]) {
      assert.ok(llms.includes(needle), `llms.txt missing ${JSON.stringify(needle)}`);
    }
    const full = readFileSync(join("dist", "llms-full.txt"), "utf8");
    for (const needle of [
      "## What Precono is used for",
      "## Who it is for",
      "Standardized library diagnostics",
      "CI normalization and gating",
      "Agent-assisted diagnosis and repair",
      "Editor diagnostics and quickfixes",
      "Logging channels and telemetry routing",
      "Classification, redaction and provenance",
    ]) {
      assert.ok(full.includes(needle), `llms-full missing ${JSON.stringify(needle)}`);
    }
  });
});

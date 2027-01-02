import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { profileDigest } from "../scripts/profile-index.mjs";
import { assertNewsmlLink } from "./newsml.mjs";

const ARTIFACTS = [
  join("dist", "recipes", "index.html"),
  join("dist", "interop", "index.html"),
  join("dist", "blog", "2026-12-30-precono-adoption-case-study", "index.html"),
  join("dist", "llms.txt"),
  join("dist", "llms-full.txt"),
];

function ensureBuilt() {
  const needsBuild =
    ARTIFACTS.some((path) => !existsSync(path)) ||
    [
      "src/pages/recipes.astro",
      "src/pages/interop.astro",
      "src/pages/guide.astro",
      "src/pages/index.astro",
      "src/layouts/Base.astro",
      "public/llms.txt",
      "public/llms-full.txt",
      "src/content/blog/2026-12-30-precono-adoption-case-study.md",
      "public/schema/0.3/profiles/index.json",
      "public/schema/0.3/profiles/rustc.json",
      "package.json",
    ].some((path) => statSync(path).mtimeMs > statSync(ARTIFACTS[0]).mtimeMs);
  if (needsBuild) {
    execFileSync("npm", ["run", "build"], { stdio: "inherit" });
  }
}

describe("persona adoption recipes and interop guide (issue #12)", () => {
  it("renders recipes for all four personas with copy-paste commands", () => {
    ensureBuilt();
    const html = readFileSync(join("dist", "recipes", "index.html"), "utf8");
    for (const needle of [
      "1. Tool or linter author",
      "2. CI owner",
      "3. AI agent user",
      "4. Regulated or enterprise service",
      "precono validate --profile profile.json --strict diagnostics.json",
      "precono profile validate profile.json",
      "precono run --all-checks --output precono.json",
      "precono collect --from sarif",
      "precono report --format github-annotations",
      "--baseline .precono/baseline.json",
      "--diff-base origin/main",
      "precono/precono-rs@v0.1.10",
      "precono-mcp",
      "precono_apply_fix",
      "precono_list_checks",
      "precono_context",
      "precono_preview_fix",
      "precono_verify",
      "--budget 400",
      "npx skills add precono/precono-skills",
      "--max-classification internal",
      "--redaction-mode redact",
      "--sink-clearance",
      "precono profile trust",
      "mcp-diagnostics-convention.html",
    ]) {
      assert.ok(html.includes(needle), `recipes page missing ${JSON.stringify(needle)}`);
    }
    assert.ok(!html.includes("install-skill-not-needed"), "recipes contain a placeholder command");
  });

  it("renders the interop comparison without overclaiming", () => {
    ensureBuilt();
    const html = readFileSync(join("dist", "interop", "index.html"), "utf8");
    for (const needle of [
      "SARIF 2.1.0",
      "LSP 3.18",
      "OpenTelemetry",
      "Precono 0.3.0",
      "Not a linter or analyzer",
      "Not an editor protocol",
      "Not a telemetry backend",
      "from_sarif",
      "to_sarif",
      "precono-lsp",
      "to_otlp",
      "preconod",
      "precono run",
      "precono report",
      "/recipes/",
    ]) {
      assert.ok(html.includes(needle), `interop page missing ${JSON.stringify(needle)}`);
    }
  });

  it("links recipes and interop from navigation, guide, home page and llms files", () => {
    ensureBuilt();
    for (const page of [
      join("dist", "index.html"),
      join("dist", "guide", "index.html"),
      join("dist", "blog", "2026-12-30-precono-adoption-case-study", "index.html"),
    ]) {
      const html = readFileSync(page, "utf8");
      assert.ok(html.includes('href="/recipes/"'), `${page} missing /recipes/ link`);
      assert.ok(html.includes('href="/interop/"'), `${page} missing /interop/ link`);
    }
    const home = readFileSync(join("dist", "index.html"), "utf8");
    assert.ok(home.includes("/blog/2026-12-30-precono-adoption-case-study/"));
    const guide = readFileSync(join("dist", "guide", "index.html"), "utf8");
    assert.ok(guide.includes("Adoption recipes"));
    assert.ok(guide.includes("Interop comparison"));
    assert.ok(guide.includes("mcp-diagnostics-convention.html"));

    const llms = readFileSync(join("dist", "llms.txt"), "utf8");
    for (const needle of [
      "https://www.precono.org/recipes/",
      "https://www.precono.org/interop/",
      "https://www.precono.org/blog/2026-12-30-precono-adoption-case-study/",
      "mcp-diagnostics-convention.html",
      "workspace checks",
    ]) {
      assert.ok(llms.includes(needle), `llms.txt missing ${JSON.stringify(needle)}`);
    }
    const full = readFileSync(join("dist", "llms-full.txt"), "utf8");
    for (const needle of [
      "precono run",
      "precono report",
      "precono_list_checks",
      "precono_apply_fix",
      "precono_preview_fix",
      "precono_verify",
      "--sink-clearance",
      "classification_dropped",
      "https://www.precono.org/recipes/",
      "https://www.precono.org/interop/",
      "https://www.precono.org/docs/documents/mcp-diagnostics-convention.html",
    ]) {
      assert.ok(full.includes(needle), `llms-full.txt missing ${JSON.stringify(needle)}`);
    }
  });
});

describe("adoption case study and reproducible benchmark (issue #13)", () => {
  it("ships the fixture, benchmark script and recorded results", () => {
    for (const path of [
      "public/benchmark/case-study/case-study-benchmark.mjs",
      "public/benchmark/case-study/fixture/src/app.py",
      "public/benchmark/case-study/fixture/src/other.py",
      "public/benchmark/case-study/fixture/src/typed.py",
      "public/benchmark/case-study/fixture/src/widget.c",
      "public/benchmark/case-study/fixture/rust/Cargo.toml",
      "public/benchmark/case-study/fixture/rust/src/main.rs",
      "public/benchmark/case-study/fixture/.precono/config.json",
      "public/benchmark/case-study/results.json",
    ]) {
      assert.ok(existsSync(path), `missing benchmark artifact ${path}`);
    }
    const results = JSON.parse(readFileSync("public/benchmark/case-study/results.json", "utf8"));
    assert.equal(results.environment.precono, "0.1.5");
    assert.equal(results.normalization.tools_normalized, 4);
    assert.equal(results.normalization.diagnostics, 5);
    assert.equal(results.normalization.raw_output_tokens, 1120);
    assert.equal(results.normalization.normalized_json_tokens, 452);
    assert.deepEqual(results.normalization.skipped_tools, []);
    assert.equal(results.sarif_ingestion.imported_diagnostics, 2);
    assert.equal(results.baseline.raw_diagnostics, 7);
    assert.equal(results.baseline.baseline_new_diagnostics, 2);
    assert.deepEqual(results.baseline.diff, { new: 2, resolved: 0, unchanged: 5 });
    assert.equal(results.agent.budget_tokens, 200);
    assert.equal(results.agent.agent_output_tokens, 171);
    assert.equal(results.agent.reduction_percent, 88.3);
    assert.equal(results.agent.deterministic_replay, true);
    assert.equal(results.agent.agent_output_sha256.length, 64);
    assert.equal(results.fix_loop.preview_changed_without_writing, true);
    assert.equal(results.fix_loop.file_changed, true);
    assert.equal(results.fix_loop.applied, 1);
    assert.deepEqual(results.fix_loop.verification, {
      check: "ruff",
      resolved: 1,
      remaining: 1,
      new: 0,
      exit_code: 1,
    });
    assert.deepEqual(results.fix_loop.remaining_diagnostic_codes, ["RUFF_F821"]);
    assert.equal(results.fix_loop.post_fix_app_py_diagnostics, 0);
  });

  it("publishes the case study with methodology and reproduction instructions", () => {
    ensureBuilt();
    const html = readFileSync(
      join("dist", "blog", "2026-12-30-precono-adoption-case-study", "index.html"),
      "utf8",
    );
    for (const needle of [
      "1,120 tokens",
      "452 tokens",
      "88.3% reduction",
      "171 tokens",
      "1,458 tokens",
      "2 new, 0 resolved, 5 unchanged",
      "ceil(Unicode scalar count / 4)",
      "deterministic replay",
      "public/benchmark/case-study/case-study-benchmark.mjs",
      "public/benchmark/case-study/results.json",
      "PRECONO_BIN",
      "not a leaderboard",
      "not measure wall-clock",
      "4e27691d8ca6159ace21fa9eab2c7fd44c4aef01405ac0e704e5059dc3be202b",
    ]) {
      assert.ok(html.includes(needle), `case study missing ${JSON.stringify(needle)}`);
    }
    const feed = readFileSync(join("dist", "news-data", "newsml.xml"), "utf8");
    assertNewsmlLink(
      feed,
      "https://www.precono.org/blog/2026-12-30-precono-adoption-case-study/",
      "NewsML-G2 feed is missing the case-study post",
    );
  });
});

describe("hosted toolchain profiles", () => {
  it("publishes all twenty profiles with matching digests", () => {
    const index = JSON.parse(
      readFileSync("public/schema/0.3/profiles/index.json", "utf8"),
    );
    assert.equal(Object.keys(index.profiles).length, 20);
    for (const name of [
      "rustc",
      "clippy",
      "gcc",
      "clang",
      "eslint",
      "ruff",
      "mypy",
      "pyright",
      "go_vet",
    ]) {
      assert.ok(index.profiles[name], `profile index missing ${name}`);
      const profile = JSON.parse(
        readFileSync(`public/schema/0.3/profiles/${name}.json`, "utf8"),
      );
      assert.equal(index.profiles[name], profileDigest(profile), `${name} digest mismatch`);
    }
    ensureBuilt();
    const schemaPage = readFileSync(join("dist", "schema", "index.html"), "utf8");
    for (const needle of ["rustc", "clippy", "ruff", "mypy", "go_vet"]) {
      assert.ok(schemaPage.includes(needle), `schema page missing profile ${needle}`);
    }
  });
});

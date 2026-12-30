import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import {
  VERSION,
  applyFixes,
  canonicalJson,
  fromSarif,
  migrate,
  toAgentContext,
  toGithubAnnotations,
  validate,
} from "precono/browser";

const ARTIFACTS = [
  join("dist", "playground", "index.html"),
  join("dist", "radar", "index.html"),
  join("dist", "llms.txt"),
  join("dist", "llms-full.txt"),
  join("dist", "radar.json"),
];

function ensureBuilt() {
  const needsBuild =
    ARTIFACTS.some((path) => !existsSync(path)) ||
    [
      "src/pages/playground.astro",
      "src/pages/radar.astro",
      "src/pages/guide.astro",
      "src/pages/index.astro",
      "src/layouts/Base.astro",
      "src/styles/global.css",
      "public/radar.json",
      "public/llms.txt",
      "public/llms-full.txt",
      "src/content/blog/2026-12-30-precono-agent-native-wave.md",
      "package.json",
    ].some((path) => statSync(path).mtimeMs > statSync(ARTIFACTS[0]).mtimeMs);
  if (needsBuild) {
    execFileSync("npm", ["run", "build"], { stdio: "inherit" });
  }
}

describe("browser playground runtime (issue #9)", () => {
  it("precono/browser exposes the wave-4 API", () => {
    const packageJson = JSON.parse(readFileSync("node_modules/precono/package.json", "utf8"));
    assert.equal(VERSION, packageJson.version);
    const valid = {
      code: "ACME_PARSE_ERROR",
      severity: "error",
      message: "bad",
      source: "acme",
    };
    assert.deepEqual(validate("diagnostic", valid), []);
    const invalid = validate("diagnostic", { ...valid, severity: "critical" });
    assert.ok(invalid.some((error) => error.pointer === "/severity" && error.keyword === "enum"));
    assert.equal(canonicalJson({ b: 1, a: 2 }), '{"a":2,"b":1}');
    const migrated = migrate({
      schema_version: "0.2.0",
      code: "ACME_PARSE_ERROR",
      severity: "error",
      message: "bad",
      source: "acme",
      location: { document: "a.adoc", element_id: "sec-1" },
    });
    assert.equal(migrated.schema_version, "0.3.0");
    assert.equal(migrated.location.artifact, "a.adoc");
    assert.equal(migrated.location.pointer, "sec-1");

    const diagnostic = {
      ...valid,
      location: { artifact: "a.txt", range: { start: { line: 1, column: 1 }, end: { line: 1, column: 4 } } },
      fix: {
        applicability: "safe",
        edits: [
          {
            location: {
              artifact: "a.txt",
              range: { start: { offset: 0 }, end: { offset: 3 } },
            },
            replacement: "bar",
          },
        ],
      },
    };
    const fixed = applyFixes({ "a.txt": "foo world" }, [diagnostic], false);
    assert.deepEqual(fixed, { sources: { "a.txt": "bar world" }, applied: 1, skipped: 0 });
    const context = toAgentContext([diagnostic], null);
    assert.ok(context.startsWith("precono diagnostics: 1 of 1"));
    assert.ok(toGithubAnnotations([diagnostic]).startsWith("::error"));
    const imported = fromSarif({
      runs: [
        {
          tool: { driver: { name: "ESLint" } },
          results: [
            {
              ruleId: "no-unused-vars",
              level: "error",
              message: { text: "Unused variable." },
            },
          ],
        },
      ],
    });
    assert.equal(imported.diagnostics[0].code, "NO_UNUSED_VARS");
    assert.equal(imported.diagnostics[0].source, "eslint");
  });

  it("renders the interactive playground page and bundles its script", () => {
    ensureBuilt();
    const html = readFileSync(join("dist", "playground", "index.html"), "utf8");
    for (const needle of [
      "Try Precono in your browser.",
      'id="playground-document"',
      'id="playground-sources"',
      'id="playground-output"',
      'id="playground-ci-format"',
      'data-action="validate"',
      'data-action="canonicalize"',
      'data-action="migrate"',
      'data-action="fix"',
      'data-action="agent"',
      'data-action="ci"',
      'data-action="sarif"',
      'href="/playground/"',
      'href="/radar/"',
    ]) {
      assert.ok(html.includes(needle), `playground page missing ${JSON.stringify(needle)}`);
    }
    const scripts = [...html.matchAll(/src="(\/_astro\/[^"]+\.js)"/g)].map((match) => match[1]);
    assert.ok(scripts.length > 0, "playground page has no bundled script");
    const bundle = scripts
      .map((script) => join("dist", script.replace(/^\//, "")))
      .filter((path) => existsSync(path))
      .map((path) => readFileSync(path, "utf8"))
      .join("\n");
    assert.ok(bundle.includes("precono diagnostics"), "playground bundle is missing precono/browser code");
  });

  it("publishes llms.txt and llms-full.txt", () => {
    ensureBuilt();
    const llms = readFileSync(join("dist", "llms.txt"), "utf8");
    for (const needle of [
      "# Precono",
      "Base URL: https://www.precono.org",
      "/schema/",
      "/guide/",
      "/playground/",
      "/radar/",
      "precono-mcp",
      "precono-lsp",
      "precono-go",
    ]) {
      assert.ok(llms.includes(needle), `llms.txt missing ${JSON.stringify(needle)}`);
    }
    const full = readFileSync(join("dist", "llms-full.txt"), "utf8");
    for (const needle of [
      "from_sarif",
      "precono-mcp",
      "precono-lsp",
      "negotiate_schema",
      "precono_validate",
      "server/discover",
    ]) {
      assert.ok(full.includes(needle), `llms-full.txt missing ${JSON.stringify(needle)}`);
    }
  });

  it("renders the standards radar page from radar.json", () => {
    ensureBuilt();
    const radar = JSON.parse(readFileSync(join("public", "radar.json"), "utf8"));
    assert.equal(radar.last_reviewed, "2026-12-30");
    assert.equal(radar.owner, "Precono maintainers");
    assert.equal(radar.review_cadence, "monthly");
    assert.ok(radar.standards.length >= 10);
    const ids = new Set(radar.standards.map((standard) => standard.id));
    for (const id of [
      "mcp-protocol",
      "mcp-registry",
      "lsp",
      "sarif",
      "otel-logs",
      "otel-genai",
      "otel-mcp",
      "agent-skills",
      "llms-txt",
      "acp",
      "json-schema",
    ]) {
      assert.ok(ids.has(id), `radar missing ${id}`);
    }
    for (const standard of radar.standards) {
      for (const field of ["name", "current", "status", "alignment", "support"]) {
        assert.equal(typeof standard[field], "string", `${standard.id} missing ${field}`);
      }
      assert.ok(Array.isArray(standard.sources) && standard.sources.length > 0);
      assert.ok(standard.sources.every((source) => source.startsWith("https://")));
    }
    assert.strictEqual(
      Buffer.compare(readFileSync("public/radar.json"), readFileSync(join("dist", "radar.json"))),
      0,
    );
    const html = readFileSync(join("dist", "radar", "index.html"), "utf8");
    for (const needle of [
      "Standards radar",
      "Model Context Protocol",
      "2026-07-28",
      "Language Server Protocol",
      "3.18",
      "precono-mcp",
      "Agent Skills",
      "2026-12-30",
      "/radar.json",
    ]) {
      assert.ok(html.includes(needle), `radar page missing ${JSON.stringify(needle)}`);
    }
  });

  it("documents MCP, LSP 3.18, SARIF ingestion and adoption assets in the guide", () => {
    ensureBuilt();
    const guide = readFileSync(join("dist", "guide", "index.html"), "utf8");
    for (const needle of [
      "MCP server for agents",
      "server/discover",
      "precono_validate",
      "precono_fix",
      "precono-mcp",
      "LSP 3.18",
      "textDocument/diagnostic",
      "workspace/diagnostic",
      "isPreferred",
      "SARIF ingestion",
      "from_sarif",
      "metadata.sarif_rule_id",
      "Playground, Agent Skill",
      "/llms.txt",
      "/llms-full.txt",
      "precono-skills",
      "/radar/",
    ]) {
      assert.ok(guide.includes(needle), `guide missing ${JSON.stringify(needle)}`);
    }
  });

  it("updates the home page and publishes the agent-native release notes", () => {
    ensureBuilt();
    const home = readFileSync(join("dist", "index.html"), "utf8");
    for (const needle of [
      "/blog/2026-12-30-precono-agent-native-wave/",
      "precono-mcp",
      "from_sarif",
      "440",
      "18 vector files",
      'href="/playground/"',
      'href="/radar/"',
      'href="/llms.txt"',
      "Try the playground",
    ]) {
      assert.ok(home.includes(needle), `home page missing ${JSON.stringify(needle)}`);
    }
    const post = readFileSync(
      join("dist", "blog", "2026-12-30-precono-agent-native-wave", "index.html"),
      "utf8",
    );
    for (const needle of ["0.1.6", "0.1.4", "0.1.1", "0.1.0", "precono-mcp", "from_sarif"]) {
      assert.ok(post.includes(needle), `blog post missing ${JSON.stringify(needle)}`);
    }
    const feed = readFileSync(join("dist", "news-data", "newsml.xml"), "utf8");
    assert.ok(
      feed.includes("https://www.precono.org/blog/2026-12-30-precono-agent-native-wave/"),
      "NewsML-G2 feed is missing the agent-native wave post",
    );
  });
});

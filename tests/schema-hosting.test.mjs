import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { profileDigest } from "../scripts/profile-index.mjs";
import { assertNewsmlLink } from "./newsml.mjs";

const VERSION = "0.3";
const PUBLIC_SCHEMA = join("public", "schema", VERSION);
const PUBLIC_NS = join("public", "ns", VERSION);
const DIST_SCHEMA = join("dist", "schema", VERSION);
const DIST_NS = join("dist", "ns", VERSION);

const SCHEMA_FILES = [
  "channel.schema.json",
  "diagnostic.schema.json",
  "diagnostics.schema.json",
  "dictionary.json",
  "dictionary.schema.json",
  "enums.json",
  "location.schema.json",
  "log_event.schema.json",
  "policy.schema.json",
  "profile.schema.json",
  "provenance.schema.json",
  "stream_envelope.schema.json",
];

const PROFILE_FILES = [
  "acme.json",
  "clang.json",
  "clippy.json",
  "eslint.json",
  "example.json",
  "gcc.json",
  "globex.json",
  "glossarist.json",
  "go_vet.json",
  "kaleidl.json",
  "lutaml.json",
  "metanorma.json",
  "moxml.json",
  "mypy.json",
  "plurimath.json",
  "pubid.json",
  "pyright.json",
  "relaton.json",
  "ruff.json",
  "rustc.json",
];

const VOCAB_FILES = ["context.jsonld", "ontology.jsonld", "ontology.ttl"];

function buildIfNeeded() {
  const artifacts = [
    join("dist", "schema", "index.html"),
    join(DIST_SCHEMA, "diagnostic.schema.json"),
    join(DIST_SCHEMA, "profiles", "acme.json"),
    join(DIST_NS, "context.jsonld"),
  ];
  if (artifacts.some((path) => !existsSync(path))) {
    execFileSync("npm", ["run", "build"], { stdio: "inherit" });
    return;
  }
  const builtAt = Math.min(...artifacts.map((path) => statSync(path).mtimeMs));
  const sources = [
    "src/pages/schema.astro",
    "src/pages/guide.astro",
    "src/layouts/Base.astro",
    "src/styles/global.css",
    join(PUBLIC_SCHEMA, "diagnostic.schema.json"),
    join(PUBLIC_SCHEMA, "enums.json"),
    join(PUBLIC_SCHEMA, "dictionary.json"),
    join(PUBLIC_SCHEMA, "profiles", "acme.json"),
    join(PUBLIC_NS, "context.jsonld"),
    join(PUBLIC_NS, "index.html"),
  ];
  if (sources.some((path) => statSync(path).mtimeMs > builtAt)) {
    execFileSync("npm", ["run", "build"], { stdio: "inherit" });
  }
}

let built = false;
function ensureBuilt() {
  if (!built) {
    buildIfNeeded();
    built = true;
  }
}

function readJson(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

describe("canonical schema hosting (issue #3)", () => {
  it("ships every expected schema, profile and vocabulary file in public/", () => {
    for (const file of SCHEMA_FILES) {
      assert.ok(existsSync(join(PUBLIC_SCHEMA, file)), `missing public/schema/${VERSION}/${file}`);
    }
    for (const file of PROFILE_FILES) {
      assert.ok(
        existsSync(join(PUBLIC_SCHEMA, "profiles", file)),
        `missing public/schema/${VERSION}/profiles/${file}`,
      );
    }
    for (const file of VOCAB_FILES) {
      assert.ok(existsSync(join(PUBLIC_NS, file)), `missing public/ns/${VERSION}/${file}`);
    }
  });

  it("parses every JSON, JSON-LD and Turtle document", () => {
    for (const file of SCHEMA_FILES) {
      const parsed = readJson(join(PUBLIC_SCHEMA, file));
      assert.equal(typeof parsed, "object", `${file} did not parse as a JSON object`);
      assert.notEqual(parsed, null);
    }
    for (const file of PROFILE_FILES) {
      const parsed = readJson(join(PUBLIC_SCHEMA, "profiles", file));
      assert.equal(typeof parsed, "object", `profiles/${file} did not parse as a JSON object`);
    }
    for (const file of ["context.jsonld", "ontology.jsonld"]) {
      const parsed = readJson(join(PUBLIC_NS, file));
      assert.equal(typeof parsed, "object", `${file} did not parse as a JSON object`);
    }
    const ttl = readFileSync(join(PUBLIC_NS, "ontology.ttl"), "utf8");
    assert.ok(ttl.trim().length > 0, "ontology.ttl is empty");
  });

  it("gives every schema document a $id matching its canonical URL", () => {
    for (const file of SCHEMA_FILES) {
      const schema = readJson(join(PUBLIC_SCHEMA, file));
      assert.equal(
        schema.$id,
        `https://precono.org/schema/${VERSION}/${file}`,
        `${file} has an unexpected $id`,
      );
    }
  });

  it("binds the JSON-LD context to the 0.3 namespace", () => {
    const context = readJson(join(PUBLIC_NS, "context.jsonld"));
    assert.equal(context["@context"]["@vocab"], "https://precono.org/ns/0.3#");
    assert.equal(context["@context"]["precono"], "https://precono.org/ns/0.3#");
  });

  it("defines precono:StreamEnvelope in the ontology", () => {
    const ontology = readJson(join(PUBLIC_NS, "ontology.jsonld"));
    const graph = Array.isArray(ontology["@graph"]) ? ontology["@graph"] : [];
    const envelope = graph.find((node) => node && node["@id"] === "precono:StreamEnvelope");
    assert.ok(envelope, "ontology.jsonld has no precono:StreamEnvelope class");
    assert.equal(envelope["@type"], "owl:Class");

    const ttl = readFileSync(join(PUBLIC_NS, "ontology.ttl"), "utf8");
    assert.match(ttl, /precono:StreamEnvelope\s+a\s+owl:Class/);
  });

  it("serves the files at their canonical URLs in the built site", () => {
    ensureBuilt();
    const groups = [
      { pub: PUBLIC_SCHEMA, dist: DIST_SCHEMA, files: SCHEMA_FILES },
      {
        pub: PUBLIC_SCHEMA,
        dist: DIST_SCHEMA,
        files: PROFILE_FILES.map((file) => join("profiles", file)),
      },
      { pub: PUBLIC_NS, dist: DIST_NS, files: VOCAB_FILES },
    ];
    for (const group of groups) {
      for (const file of group.files) {
        const source = join(group.pub, file);
        const builtFile = join(group.dist, file);
        assert.ok(existsSync(builtFile), `built site missing ${builtFile}`);
        assert.strictEqual(
          Buffer.compare(readFileSync(source), readFileSync(builtFile)),
          0,
          `${builtFile} does not match ${source}`,
        );
      }
    }
    assert.ok(
      existsSync(join("dist", "ns", VERSION, "index.html")),
      `built site missing dist/ns/${VERSION}/index.html`,
    );
  });
});

describe("schema reference page (issue #4)", () => {
  it("renders the generated reference page with targets, enums, dictionary and profiles", () => {
    ensureBuilt();
    const html = readFileSync(join("dist", "schema", "index.html"), "utf8");
    const expected = [
      // Key entries required by the issue.
      "diagnostic.schema.json",
      "classification",
      "StreamEnvelope",
      "fix",
      "provenance.schema.json",
      "/ns/0.3/context.jsonld",
      // Target sections.
      "Diagnostic",
      "Location",
      "Channel",
      "LogEvent",
      "Diagnostics",
      "Provenance",
      "Policy",
      "Profile",
      // Shared enums.
      "severity",
      "level",
      "status",
      "applicability",
      // Generated dictionary entries.
      "EXAMPLE_NOTICE",
      "PUBID_VOLUME_MISMATCH",
      // Generated profile list and canonical links.
      "relaton",
      "metanorma",
      "/schema/0.3/stream_envelope.schema.json",
      "/schema/0.3/profiles/acme.json",
    ];
    for (const needle of expected) {
      assert.ok(html.includes(needle), `schema page is missing ${JSON.stringify(needle)}`);
    }
  });

  it("links to /schema/ from the navigation and the guide", () => {
    ensureBuilt();
    for (const page of [join("dist", "index.html"), join("dist", "guide", "index.html")]) {
      const html = readFileSync(page, "utf8");
      assert.ok(html.includes('href="/schema/"'), `${page} does not link to /schema/`);
    }
  });
});

describe("hosted profile index and wave-3 documentation (issue #7)", () => {
  it("publishes profile digests matching the canonical profile bytes", () => {
    const index = readJson(join(PUBLIC_SCHEMA, "profiles", "index.json"));
    assert.equal(index.schema_version, "0.3.0");
    assert.equal(Object.keys(index.profiles).length, PROFILE_FILES.length);
    for (const file of PROFILE_FILES) {
      const profile = readJson(join(PUBLIC_SCHEMA, "profiles", file));
      assert.equal(
        index.profiles[profile.profile],
        profileDigest(profile),
        `${profile.profile} digest does not match its profile bytes`,
      );
    }
    assert.equal(
      index.profiles.acme,
      "65f73146a2ab02265d20360cbf6b9ffda37d2be7a6d0fd3cf8b745826d2cc754",
    );
  });

  it("serves the profile index and displays digests in the schema reference", () => {
    ensureBuilt();
    const publicIndex = join(PUBLIC_SCHEMA, "profiles", "index.json");
    const distIndex = join(DIST_SCHEMA, "profiles", "index.json");
    assert.ok(existsSync(distIndex), `built site missing ${distIndex}`);
    assert.strictEqual(
      Buffer.compare(readFileSync(publicIndex), readFileSync(distIndex)),
      0,
    );
    const html = readFileSync(join("dist", "schema", "index.html"), "utf8");
    assert.ok(html.includes("/schema/0.3/profiles/index.json"));
    assert.ok(
      html.includes("65f73146a2ab02265d20360cbf6b9ffda37d2be7a6d0fd3cf8b745826d2cc754"),
      "schema page does not display the acme profile digest",
    );
  });

  it("documents federation, fixes, migration, agent context, CI outputs, LSP and Go in the guide", () => {
    ensureBuilt();
    const guide = readFileSync(join("dist", "guide", "index.html"), "utf8");
    const needles = [
      "Federation &amp; profile trust",
      "negotiate_schema",
      "profile_trust",
      "precono fix",
      "precono migrate",
      "apply_fixes",
      "to_agent_context",
      "to_github_annotations",
      "to_junit",
      "to_checkstyle",
      "to_codeclimate",
      "precono-lsp",
      "precono-vscode",
      "Go runtime",
      "github.com/precono/precono-go",
    ];
    for (const needle of needles) {
      assert.ok(guide.includes(needle), `guide is missing ${JSON.stringify(needle)}`);
    }
  });

  it("updates home-page cards and publishes the 0.3.0 digest", () => {
    ensureBuilt();
    const home = readFileSync(join("dist", "index.html"), "utf8");
    for (const needle of [
      "precono-go",
      "precono-vscode",
      "precono-lsp",
      "440 cases",
      "Rust · Ruby · Python · TypeScript · Go",
      "/blog/2026-12-30-precono-0-3-0/",
    ]) {
      assert.ok(home.includes(needle), `home page is missing ${JSON.stringify(needle)}`);
    }
    const post = readFileSync(
      join("dist", "blog", "2026-12-30-precono-0-3-0", "index.html"),
      "utf8",
    );
    for (const needle of ["0.1.5", "0.1.3", "0.1.0", "otlp-proto://", "precono-lsp"]) {
      assert.ok(post.includes(needle), `blog post is missing ${JSON.stringify(needle)}`);
    }
    const feed = readFileSync(join("dist", "news-data", "newsml.xml"), "utf8");
    assertNewsmlLink(
      feed,
      "https://www.precono.org/blog/2026-12-30-precono-0-3-0/",
      "NewsML-G2 feed is missing the 0.3.0 digest",
    );
  });
});

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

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
  "example.json",
  "globex.json",
  "glossarist.json",
  "kaleidl.json",
  "lutaml.json",
  "metanorma.json",
  "moxml.json",
  "plurimath.json",
  "pubid.json",
  "relaton.json",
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

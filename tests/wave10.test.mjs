import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const POST = join("dist", "blog", "2027-01-02-precono-runtimes-align-with-engine-0-3-0", "index.html");
const ARTIFACTS = [
  POST,
  join("dist", "index.html"),
  join("dist", "llms.txt"),
  join("dist", "llms-full.txt"),
  join("dist", "news-data", "newsml.xml"),
];

function ensureBuilt() {
  const needsBuild =
    ARTIFACTS.some((path) => !existsSync(path)) ||
    [
      "src/pages/index.astro",
      "public/llms.txt",
      "public/llms-full.txt",
      "src/content/blog/2027-01-02-precono-runtimes-align-with-engine-0-3-0.md",
      "package.json",
    ].some((path) => statSync(path).mtimeMs > statSync(ARTIFACTS[0]).mtimeMs);
  if (needsBuild) {
    execFileSync("npm", ["run", "build"], { stdio: "inherit" });
  }
}

describe("0.3.0 runtime version alignment release communication", () => {
  it("publishes the alignment post with commands, limits and schema details", () => {
    ensureBuilt();
    const post = readFileSync(POST, "utf8");
    const text = post.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
    for (const needle of [
      "engine_major.engine_minor.runtime_patch",
      "0.3.0",
      "cargo install precono --version 0.3.0",
      "gem install precono -v 0.3.0",
      "pip install precono",
      "npm install precono@0.3.0",
      "go get github.com/precono/precono-go@v0.3.0",
      "Compatibility and limits",
    ]) {
      assert.ok(text.includes(needle), `alignment post missing ${JSON.stringify(needle)}`);
    }
  });

  it("links the alignment post from home, NewsML and llms guides", () => {
    ensureBuilt();
    const link = "/blog/2027-01-02-precono-runtimes-align-with-engine-0-3-0/";
    for (const file of ["dist/index.html", "dist/news-data/newsml.xml"]) {
      const text = readFileSync(join(file), "utf8");
      assert.ok(text.includes(link), `${file} missing alignment post link`);
    }
    for (const file of ["dist/llms.txt", "dist/llms-full.txt"]) {
      const text = readFileSync(join(file), "utf8");
      assert.ok(text.includes(link), `${file} missing alignment post link`);
      assert.ok(
        text.includes("engine_major.engine_minor.runtime_patch"),
        `${file} missing runtime versioning text`,
      );
    }
  });
});

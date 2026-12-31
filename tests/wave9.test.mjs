import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const ARTIFACTS = [
  join("dist", "index.html"),
  join("dist", "about", "index.html"),
  join("dist", "blog", "2026-12-31-precono-0-1-7-and-0-1-8", "index.html"),
  join("dist", "llms.txt"),
  join("dist", "llms-full.txt"),
  join("dist", "news-data", "newsml.xml"),
];

function ensureBuilt() {
  const needsBuild =
    ARTIFACTS.some((path) => !existsSync(path)) ||
    [
      "src/pages/index.astro",
      "src/pages/about.astro",
      "public/llms.txt",
      "public/llms-full.txt",
      "src/content/blog/2026-12-31-precono-0-1-7-and-0-1-8.md",
      "package.json",
    ].some((path) => statSync(path).mtimeMs > statSync(ARTIFACTS[0]).mtimeMs);
  if (needsBuild) {
    execFileSync("npm", ["run", "build"], { stdio: "inherit" });
  }
}

describe("0.1.7 and 0.1.8 release communication", () => {
  it("publishes release notes with blog, home and NewsML links", () => {
    ensureBuilt();
    const post = readFileSync(
      join("dist", "blog", "2026-12-31-precono-0-1-7-and-0-1-8", "index.html"),
      "utf8",
    );
    for (const needle of [
      "precono init",
      "precono doctor",
      "precono completions",
      "precono/tap/precono",
      "scoop install precono",
      "sbom.json",
      "linux/arm64",
    ]) {
      assert.ok(post.includes(needle), `release post missing ${JSON.stringify(needle)}`);
    }
    const home = readFileSync(join("dist", "index.html"), "utf8");
    assert.ok(home.includes("/blog/2026-12-31-precono-0-1-7-and-0-1-8/"));
    const feed = readFileSync(join("dist", "news-data", "newsml.xml"), "utf8");
    assert.ok(
      feed.includes("https://www.precono.org/blog/2026-12-31-precono-0-1-7-and-0-1-8/"),
      "NewsML feed missing 0.1.7/0.1.8 post",
    );
  });

  it("lists the complete repository ecosystem on About and in llms files", () => {
    ensureBuilt();
    const about = readFileSync(join("dist", "about", "index.html"), "utf8");
    for (const needle of [
      "precono-go",
      "precono-vscode",
      "precono-skills",
      "homebrew-tap",
      "scoop-bucket",
    ]) {
      assert.ok(about.includes(needle), `about missing ${JSON.stringify(needle)}`);
    }
    for (const file of ["dist/llms.txt", "dist/llms-full.txt"]) {
      const text = readFileSync(join(file), "utf8");
      assert.ok(
        text.includes("https://www.precono.org/blog/2026-12-31-precono-0-1-7-and-0-1-8/"),
        `${file} missing latest release notes link`,
      );
    }
  });
});

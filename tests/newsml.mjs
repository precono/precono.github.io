import assert from "node:assert/strict";

/** Assert the NewsML-G2 feed carries an item link to the exact URL. */
export function assertNewsmlLink(feed, url, message) {
  const expected = new URL(url);
  const links = [...feed.matchAll(/<link\b[^>]*\bhref="([^"]+)"/g)].map(
    (match) => match[1],
  );
  const found = links.some((link) => {
    try {
      const actual = new URL(link);
      return (
        actual.origin === expected.origin &&
        actual.pathname === expected.pathname
      );
    } catch {
      return false;
    }
  });
  assert.ok(found, message);
}

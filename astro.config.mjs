// @ts-check
import { defineConfig } from "astro/config";
import sitemap from "@astrojs/sitemap";

// Collapse whitespace to a single space (pre-7 behavior) instead of
// JSX-style removal, which glued text to adjacent inline elements.
export default defineConfig({
  site: "https://www.precono.org",
  compressHTML: true,
  // The two 0.3.0 wave notes were folded into the 0.3.0 digest (2026-12-30).
  // A published URL is forever: each resolves to the digest section that
  // carries its material. The 0.1.6 hardening release notes were renamed on
  // 2027-01-01; the old URL resolves to the renamed page.
  redirects: {
    "/blog/2026-12-30-precono-tooling-wave":
      "/blog/2026-12-30-precono-0-3-0/#tooling-wave-federation-fixes-a-language-server-and-a-go-runtime",
    "/blog/2026-12-30-precono-agent-native-wave":
      "/blog/2026-12-30-precono-0-3-0/#agent-native-wave-mcp-server-lsp-318-sarif-ingestion-and-a-playground",
    "/blog/2026-12-30-precono-sota-hardening":
      "/blog/2026-12-30-precono-hardening-release/",
  },
  integrations: [sitemap()],
});

// @ts-check
import { defineConfig } from "astro/config";
import sitemap from "@astrojs/sitemap";

// Collapse whitespace to a single space (pre-7 behavior) instead of
// JSX-style removal, which glued text to adjacent inline elements.
export default defineConfig({
  site: "https://www.precono.org",
  compressHTML: true,
  integrations: [sitemap()],
});

# precono.github.io — www.precono.org

The source for [www.precono.org](https://www.precono.org), the public site of
the Precono project: the shared core data model for harmonized diagnostics and
logging channels in multi-library toolchains.

Astro 7 (static output) + Vite + `@astrojs/sitemap` + NewsML-G2 spoke emission
(`newsmlg2`), matching the Ribose property-site stack.

## Commands

```sh
npm ci                       # install dependencies (Node 22+)
npm run dev                  # dev server
npm run build                # astro build + emit the NewsML-G2 feed
npm run preview              # serve dist/
npm run check:conformance    # 16-check network conformance gate
npm test                     # build + NewsML-G2 emission test
```

## Structure

- `src/pages/` — home, about, guide, blog, privacy, terms, 404, `rss.xml`.
- `src/content/blog/` — dated posts (`YYYY-MM-DD-slug.md`); the blog index,
  RSS feed and NewsML-G2 feed all read this one source.
- `src/layouts/Base.astro` — page chrome (header, theme toggle, mobile nav,
  footer) and `src/styles/global.css` — the design tokens and styles.
- `public/` — favicon, `CNAME` (`www.precono.org`), `robots.txt`, `og.png`.
- `scripts/emit-newsml.mjs` — the NewsML-G2 spoke emitter (`spoke.yaml` is
  the site's wire identity: id `precono`, site id `precono-org`).
- `scripts/site-conformance-check.mjs` — the network conformance checker.

## Adding a post

Create `src/content/blog/YYYY-MM-DD-slug.md` with `title`, `description`,
`date` and `authors` frontmatter. The blog index, `/rss.xml` and
`/news-data/newsml.xml` pick it up automatically — never edit a list by hand.

## Domain

`www.precono.org` is the canonical host (GitHub Pages, `public/CNAME`). The
specification pages at `/docs/` are published separately from the
`precono/docs` repository.

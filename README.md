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
- `public/` — favicon, `CNAME` (`www.precono.org`), `robots.txt`, `og.png`,
  and the canonical schema/vocabulary files: `public/schema/0.3/` (JSON
  Schema, enums, dictionary, `profiles/`) and `public/ns/0.3/` (JSON-LD
  context, ontology, landing page). These are copied verbatim from
  `precono-schema` — see [Schema and vocabulary hosting](#schema-and-vocabulary-hosting).
- `src/pages/schema.astro` — the `/schema/` reference page, generated at build
  time from the JSON files in `public/schema/0.3/` (no hand-maintained lists).
- `scripts/emit-newsml.mjs` — the NewsML-G2 spoke emitter (`spoke.yaml` is
  the site's wire identity: id `precono`, site id `precono-org`).
- `scripts/site-conformance-check.mjs` — the network conformance checker.

## Adding a post

Create `src/content/blog/YYYY-MM-DD-slug.md` with `title`, `description`,
`date` and `authors` frontmatter. The blog index, `/rss.xml` and
`/news-data/newsml.xml` pick it up automatically — never edit a list by hand.

## Schema and vocabulary hosting

The canonical identifiers resolve on www.precono.org:

- `https://www.precono.org/schema/0.3/<file>` — the schema documents
  (`diagnostic.schema.json`, `location.schema.json`, `channel.schema.json`,
  `log_event.schema.json`, `diagnostics.schema.json`, `profile.schema.json`,
  `dictionary.schema.json`, `enums.json`, `dictionary.json`,
  `provenance.schema.json`, `stream_envelope.schema.json`,
  `policy.schema.json`) and the profile fragments under
  `/schema/0.3/profiles/`.
- `https://www.precono.org/ns/0.3/` — `context.jsonld`, `ontology.jsonld`,
  `ontology.ttl` and a small landing page.

### Sync procedure

The files under `public/schema/0.3/` and `public/ns/0.3/` are **verbatim
copies** from `precono-schema` — do not edit them here. When the schema in
`precono/precono-schema` `main` changes, re-copy them from that repository
(never modify `precono-schema` from this repo):

```sh
# from the workspace root; assumes precono-schema is a sibling clone
git -C precono-schema fetch origin

for f in channel.schema.json diagnostic.schema.json diagnostics.schema.json dictionary.json dictionary.schema.json enums.json location.schema.json log_event.schema.json policy.schema.json profile.schema.json provenance.schema.json stream_envelope.schema.json; do
  git -C precono-schema show "origin/main:schema/$f" > "public/schema/0.3/$f"
done
for f in $(git -C precono-schema ls-tree --name-only origin/main profiles/ | grep '\.json$'); do
  git -C precono-schema show "origin/main:$f" > "public/schema/0.3/$f"
done
for f in context.jsonld ontology.jsonld ontology.ttl; do
  git -C precono-schema show "origin/main:vocabulary/$f" > "public/ns/0.3/$f"
done
```

A version bump (e.g. `0.3` → `0.4`) means a new directory version:
`public/schema/0.4/`, `public/ns/0.4/`, update `SCHEMA_VERSION` and the
target list in `src/pages/schema.astro`, update the links in
`src/pages/guide.astro` and `public/ns/0.4/index.html`, and update the
expectations in `tests/schema-hosting.test.mjs`. Keep old version
directories in place so existing canonical URLs keep resolving.

`tests/schema-hosting.test.mjs` verifies that every expected file exists,
parses as JSON, has `$id` matching its canonical path, that the context
`@vocab` is `https://precono.org/ns/0.3#`, that the ontology defines
`precono:StreamEnvelope`, that the built site serves the files under
`dist/schema/0.3/` and `dist/ns/0.3/`, and that the `/schema/` reference page
contains the generated target, enum, dictionary and profile content.

## Domain

`www.precono.org` is the canonical host (GitHub Pages, `public/CNAME`). The
specification pages at `/docs/` are published separately from the
`precono/docs` repository.

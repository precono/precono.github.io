---
title: "Introducing Precono: one herald for every message"
description: "Precono is one schema and shared data model for diagnostics and logging channels, with profiles and runtimes in Rust, Ruby, Python and TypeScript."
date: 2026-12-29
authors:
  - Precono contributors
---

Every toolchain of any size meets the same problem in the same way: each
library invents its own way to say something went wrong. One library returns a
free-form string, another raises a structured exception with a hash of details,
a third writes a line to a log. The errors, warnings and telemetry a system
produces are the most valuable data it has — and they are the least
interoperable.

Reader tools cannot filter messages they cannot read. A host cannot correlate a
warning from one library with the event from another that caused it. A
standard's corpus tooling cannot count diagnostics by code because there is no
shared code vocabulary. **Precono** is the shared core data model for
harmonized diagnostics and logging channels in multi-library toolchains — one
neutral contract, one schema, many runtimes.

This post introduces Precono 0.1.0: what it is, the two message kinds it
defines, how the schema-driven model works, the four released runtimes, and how
to start using it today.

## The problem: diagnostics as ad-hoc strings

A multi-library toolchain — say, a document toolchain with a parser, a model
layer, a renderer and a validator — has many authors and many lifecycles. Each
library wants to report problems: a syntax error with a line and a column, a
warning about an unresolvable reference, a hint about a deprecated attribute.
Each library also wants to log what it is doing: events, timings, decisions.

In a codebase without a contract, those messages look like this: an exception
message string in one place, an ad-hoc hash in another, an unstructured
`logger.info` call everywhere. Nothing is consistent, nothing can be filtered
reliably, and nothing can be mapped to the formats the consumers actually use —
a CI system's annotation format, an editor's diagnostic protocol, a SARIF
report.

The usual fix is worse: each library depends on the host's logger, or on a
shared utility package that keeps growing. Now the libraries are coupled to one
another, their release cadences are entangled, and the logging contract changes
whenever the host does.

Precono takes the other path: **one neutral contract**, owned by no host,
implemented in a schema, and consumed identically by every runtime.

## Two kinds of message, one core

Precono defines two kinds of message that share one neutral core.

A **Diagnostic** is an error, warning, info or hint emitted as API data — not a
string. It has a namespaced `code`, a `severity`, a `message`, a `source`, and
optionally a `location`, `notes`, `related` diagnostics, a `correlation_id`,
namespaced extension `metadata`, and the `unmapped` bag that preserves unknown
fields from newer emitters. A `schema_version` rides in every model.

A **Channel** declares a dot-namespaced logging channel — `globex.compile`,
`acme.parse` — with a level and a source. A **LogEvent** is one event on a
channel: a timestamp, a channel, a level, a message, attributes, and a
correlation identifier. Both carry `schema_version` and preserve unknown fields
in `unmapped`.

That shared core is deliberate. A diagnostic and a log event are two views of
the same idea: something a library wants to announce. Precono gives them one
base — the same identifiers, the same versioning policy, the same
unknown-field handling — and one shared vocabulary:

- **severity** — `error`, `warning`, `info`, `hint`
- **level** — `trace`, `debug`, `info`, `warn`, `error`, `fatal`
- **status** — `open`, `resolved`, `suppressed`

A `Diagnostic`'s `code` matches `^[A-Z][A-Z0-9_]*$` and its `source` matches
`^[a-z][a-z0-9_]*$`; a channel name is dot-namespaced
(`^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$`); a `timestamp` is RFC 3339.
Messages are plain JSON objects with snake_case attributes — readable by a
human, comparable by a tool, portable across languages.

The whole shape is written down in one place. A `Diagnostic` carries `code`,
`severity`, `message` and `source`, and optionally `schema_version`, `status`,
`location`, `notes`, `related`, `correlation_id`, `metadata` and `unmapped`. A
`Location` carries at least one of `document`, `element_id`, `line`, `column`
or `span` (a `start`/`end` pair). A `Channel` has a `name`, `level` and
`source`; a `LogEvent` has a `timestamp`, `channel` and `level`, plus optional
`message`, `attributes`, `correlation_id` and `unmapped`. A `Diagnostics`
collection is a `diagnostics` array with the same defaults and unmapped rules
applied to every item.

## One schema to rule the contract

The contract is schema-driven. One repository —
[precono-schema](https://github.com/precono/precono-schema) — is the single
source of truth: draft 2020-12 JSON Schema for `Diagnostic`, `Location`,
`Channel`, `LogEvent` and `Diagnostics`; the shared `severity`, `level` and
`status` enums; a shared diagnostic-code dictionary; a profile metaschema; and
a stdlib-only validation script that checks the schema set against itself.

Every runtime embeds or loads that same schema. There is no per-language
re-interpretation of the model: the runtime validates against the very files
the schema repository ships.

Validation is a JSON Schema subset, implemented identically across runtimes:
`type`, `required`, `properties`, `additionalProperties`, `items`, `enum`,
`pattern`, `minLength`, `minimum`, `minProperties`, an enforced
`format: date-time`, and relative `$ref` schema references. Every problem is
reported with a **JSON Pointer** and the failed **keyword**:

```
[
  { "pointer": "/severity", "keyword": "enum" },
  { "pointer": "/code", "keyword": "required" }
]
```

For a missing required property, the pointer is the pointer of the missing
property. That small decision is what makes errors actionable: a consumer can
highlight the exact node, not just say "invalid".

Precono adds four extension keywords to the subset: `namespace`, `const`,
`unregistered_source` and `undeclared_extension`. They express the rules that
make the vocabulary stay honest — code namespaces, profile ownership, declared
extensions.

The schema repository is small enough to read in an afternoon: a `manifest.json`
that names the schema version and indexes the files; `schema/diagnostic.schema.json`,
`location.schema.json`, `channel.schema.json`, `log_event.schema.json` and
`diagnostics.schema.json`; `schema/enums.json` for the shared vocabularies; a
shared diagnostic-code dictionary namespaced per library; the profile and
dictionary metaschemas; and neutral example profiles (`example`, `acme`,
`globex`). A self-contained, stdlib-only validation script checks that the
schema files are draft 2020-12 with the expected `$id`, that every enum in the
schemas matches `enums.json`, that the dictionary validates against its
metaschema, and that each profile's codes match the dictionary entry for entry.
The schema set therefore cannot drift from itself.

## Unknown fields never break

The contract's evolution rule is additive, and the model enforces it in both
directions.

**Defaults.** `schema_version` is optional on input; parsing materialises
`0.1.0` when absent, and serialization always writes it.

**Optionals.** Absent optionals stay absent; present empty arrays stay
present; nothing is serialized as `null`.

**Round-trip.** Parse then serialize deep-equals the canonical output, and
serializing the output again is idempotent.

**Unmapped.** Unknown top-level fields are captured in the model's `unmapped`
map, and an explicit input `unmapped` object is merged into the same map. On
serialization the entries are written back as top-level fields — the literal
`unmapped` key never appears on the wire — and a declared attribute always
wins on collision.

That last rule is what lets a newer emitter talk to an older consumer, and an
older emitter's output pass through a newer one, without either side losing
data. The contract can grow — a new optional attribute, a new code, a new enum
value — and messages keep flowing.

## Profiles: libraries declare, the host aggregates

The hardest part of a shared vocabulary is ownership: who gets to invent a
diagnostic code? Precono's answer is **profiles**.

Each library ships a *profile fragment* — its source value, its code prefixes,
its dictionary entries, the extension attributes it declares, and its declared
channels:

```json
{
  "profile": "acme",
  "source": "acme",
  "schema_version": "0.1.0",
  "code_prefixes": ["ACME_"],
  "extensions": {
    "acme.record_id": {
      "type": "string",
      "applies_to": ["Diagnostic", "LogEvent"]
    }
  },
  "channels": [
    { "name": "acme.parse", "level": "info", "source": "acme" }
  ]
}
```

Extensions live in `metadata` keyed as `<profile>.<attribute>` and are
type-checked against the registry. Codes must start with an allowed prefix of
their source, and a channel's first segment must be the source or the profile.
Those rules are linted: a profile that declares `acme.record_id` cannot let a
diagnostic carry `other.x` in its metadata.

The dependency direction is the point. A library depends only on Precono. It
exposes a read-only profile fragment. The host queries its providers and builds
one registry — one code dictionary, one channel list, one extension registry.
**A library never depends on the host, or on another library.**

And in the Ruby runtime the same frozen registry is shared across Ractors: each
Ractor materialises its own logger from it.

## What the contract promises

Six principles hold the whole design together:

- **Engine-independent core.** One schema — not one per language. Runtimes
  load or embed the same JSON Schema files and enums.
- **Additive by default.** SemVer `schema_version` rides in every model; new
  optional attributes, codes, profiles and enum values bump the minor version.
- **Namespace ownership.** Every code and channel has an owner; profiles are
  linted for code prefixes, extension keys and channel names.
- **Frozen and shareable.** Ruby models are Ractor-shareable value objects;
  per-Ractor loggers materialise from frozen configuration.
- **Adapters outside the core.** JSON, text, SARIF and LSP projections and an
  OCSF-style mapping are exports of the neutral model — not part of it.
- **One testsuite, every runtime.** Every runtime runs the same shared
  vectors; a new vector must pass everywhere before it lands.

The shape of the test corpus follows the contract directly. There are vectors
for valid inputs and for invalid ones (each naming the `(pointer, keyword)`
pairs a runtime must report); round-trip vectors (parse then serialize must
equal the expected output, and serializing again is idempotent); unmapped
vectors for unknown-field capture and write-back; enum vectors for accepted
and rejected vocabulary values; and profile vectors covering fragment
validation, namespace linting and registry validation. If a runtime disagrees
with a vector, the vector wins.

## Four runtimes, one testsuite

Precono 0.1.0 ships with four runtimes that all pass the same conformance
vectors:

- **precono-rs** — the Rust engine: serde models, embedded JSON Schema
  validation, parse/serialize, profile lint and registry. It is the home of the
  schema-driven validation engine.
- **precono-ruby** — the Ruby gem: frozen, deeply frozen `Data` value objects
  that are Ractor-shareable; stdlib only; Ruby 3.2+.
- **precono-python** — the Python package: frozen dataclasses and stdlib
  validation loaded from the schema submodule, with a pytest conformance suite.
- **precono-ts** — the TypeScript package: typed models and `parse*` /
  `*ToJson` functions, an ESM package for Node 22+, with a `node --test`
  conformance suite.

Every runtime is stdlib-only: no runtime dependencies, no dependency chain to
audit. The shared contract is tested by the same corpus —
[precono-testsuite](https://github.com/precono/precono-testsuite) — 137
cross-runtime JSON vectors covering valid and invalid inputs, round-trips,
`unmapped` capture and write-back, enum vocabularies, and profile/registry
validation. Each runtime consumes the testsuite as a submodule and runs every
vector against its public API; a new vector must pass in every runtime before
it lands.

The specification itself — **Precono Specifications (PS 0001)** — is written in
Metanorma and published at
[www.precono.org/docs](https://www.precono.org/docs/). It is the normative
description of the message contract, the diagnostics and channel meta-model.

## Why not just a logging library?

A logging library answers "where do lines go?" Precono answers a different
question: "what is the shape of a message?" It does not ship a logger, a
transport or a sink. Its job ends at the message contract: a validated data
model that any host can read — whether the host is a CLI, a language server, a
build system or a test harness. The core knows about no output.

That separation is what makes the contract stable. A logger API changes with
fashion; a data model can stay the same while the tools around it come and go.
And because every runtime produces the same JSON, a host can be written in one
language and consume the diagnostics of libraries written in another. The host
decides what to print, where to send it, and which export form — text, SARIF,
LSP — a consumer wants; Precono only guarantees that the message is the same
message.

## Export adapters live outside the core

Precono models are exportable. Adapters live outside the core and consume the
neutral model rather than extending it:

- **JSON** — canonical serialization, and NDJSON for streams.
- **Text presenter** — the compact `file:line:col: severity[CODE]: message`
  line that a terminal can read.
- **SARIF 2.1.0** — `ruleId`, `level`, `physicalLocation`, `properties`, for
  CI and code-scanning consumers.
- **LSP** — severity 1–4, 0-based ranges, `code`, `source`,
  `relatedInformation`, for editors.
- **OCSF-style mapping** — `severity_id`, `status_id`, `correlation_uid`, and
  the `unmapped` bag, for security/observability pipelines.

Because every adapter consumes the same model, a library emits one diagnostic
and the host can project it to whichever of these forms its consumers need —
without the library knowing anything about any of them.

## Getting started

The fastest way is to look at one message as data:

```json
{
  "schema_version": "0.1.0",
  "code": "ACME_PARSE_ERROR",
  "severity": "error",
  "message": "Unexpected token at line 1",
  "source": "acme",
  "location": { "document": "records/a.json", "line": 1, "column": 1 }
}
```

And one log event:

```json
{
  "schema_version": "0.1.0",
  "timestamp": "2026-12-29T02:00:00Z",
  "channel": "globex.compile",
  "level": "info",
  "message": "Compiled document",
  "attributes": { "duration_ms": 1200 }
}
```

Each runtime exposes the same model types and validation entry points. In
Ruby:

```ruby
require "precono"

diagnostic = Precono::Diagnostic.from_hash(
  "code" => "ACME_PARSE_ERROR",
  "severity" => "error",
  "message" => "Unexpected token at line 1",
  "source" => "acme"
)
diagnostic.schema_version # => "0.1.0"
diagnostic.to_json
```

In Rust:

```rust
use precono::{validate, Diagnostic};
use serde_json::json;

let input = json!({
    "code": "ACME_PARSE_ERROR",
    "severity": "error",
    "message": "Unexpected token at line 1",
    "source": "acme"
});
let errors = validate("diagnostic", &input);
assert!(errors.is_empty());
let diagnostic = Diagnostic::from_value(&input).unwrap();
println!("{}", diagnostic.to_json());
```

In Python and TypeScript the same shapes map to `Diagnostic.from_dict` and
`parseDiagnostic`. The `schema/` submodule in each runtime is the schema
repository — the same JSON Schema files, the same enums, the same dictionary.

The repositories are [github.com/precono](https://github.com/precono): the
schema, the testsuite, the four runtimes, the docs and this website. The guide
at [www.precono.org/guide](https://www.precono.org/guide/) walks through the
message shapes, validation, defaults and unknown fields, the vocabulary,
profiles and registry, versioning, Ractor safety, and the export adapters.

## Status and limits

We would rather be plain about where Precono 0.1.0 is than pretend it is
finished. The first release has clear limitations: the schema covers
diagnostics, logging channels and collections, and the export adapters stay
outside the core.

- **Schema 0.1.0** is the first published version of the contract. The
  versioning policy is additive within the 0.x line: new optional attributes,
  codes, profiles, channels, extension declarations and enum values bump the
  minor version; breaking changes bump the major.
- The four runtimes — Rust, Ruby, Python and TypeScript — are released and
  pass the shared 137-vector conformance suite.
- The export adapters are described in the specification; they are projections
  of the neutral model, not part of the core, and each consumer builds the
  projection it needs.
- Precono is a contract, not a framework: there is no logger, no transport and
  no sink in the core. A host that wants to print, ship or store a message
  does that itself, against the model.
- The specification is PS 0001, published at
  [www.precono.org/docs](https://www.precono.org/docs/).

## Links

- Website: [www.precono.org](https://www.precono.org)
- Specification (PS 0001): [www.precono.org/docs](https://www.precono.org/docs/)
- Guide: [www.precono.org/guide](https://www.precono.org/guide/)
- Schema: [github.com/precono/precono-schema](https://github.com/precono/precono-schema)
- Conformance testsuite: [github.com/precono/precono-testsuite](https://github.com/precono/precono-testsuite)
- Runtimes: [precono-rs](https://github.com/precono/precono-rs),
  [precono-ruby](https://github.com/precono/precono-ruby),
  [precono-python](https://github.com/precono/precono-py),
  [precono-ts](https://github.com/precono/precono-ts)

Precono is an open source project of Ribose. If you maintain a library stack
that struggles with its own diagnostics, or a host that wants to read them —
open an issue on the relevant repository. The name is Latin *praeco*, a
herald: the one who carries a message so that everybody hears the same thing.
That is the job here.

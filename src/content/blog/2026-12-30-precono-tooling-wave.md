---
title: "Precono 0.3.0 tooling wave: federation, fixes, LSP and a Go runtime"
description: "Federation negotiation and profile trust, a machine-applicable fix applier, agent context, schema migration, CI-native outputs, a language server, OTLP protobuf export, prebuilt binaries and a new Go runtime — all pinned by 428 conformance cases."
date: 2026-12-30
authors:
  - Precono contributors
---

The Precono 0.3.0 contract now comes with the tooling around it. Across the
schema, testsuite and runtimes, this wave adds federation trust, a fix
applier, schema migration, agent and CI projections, a language server and a
fifth runtime in Go — and every runtime is released with patch versions:

- **Ruby** — gem `precono` **0.1.5** (`gem install precono`)
- **Rust** — crate `precono` **0.1.3** (`cargo add precono`), with prebuilt
  binaries, the `preconod` aggregator and the `precono-lsp` language server
- **Python** — package `precono` **0.1.3** (`pip install precono`)
- **TypeScript** — npm package `precono` **0.1.3** (`npm install precono`)
- **Go** — module `github.com/precono/precono-go` **v0.1.0**
  (`go get github.com/precono/precono-go`)

The shared conformance testsuite has grown to **428 cases across 17 vector
files**, and every runtime — Ruby, Rust, Python, TypeScript and Go — passes all
of them.

## Federation negotiation and profile trust

Multi-library toolchains need to agree on a schema version and know whose
profiles they trust:

- `negotiate_schema(offered, supported)` compares schema versions by
  `MAJOR.MINOR`, numerically (so `0.10` beats `0.9`), ignores malformed
  entries and returns the highest common version or `null`.
- `profile_trust(profile, trusted_keys, revoked_keyids)` evaluates a signed
  profile against pinned `keyid -> profile_digest` entries and revocations,
  returning `unsigned`, `revoked`, `unknown_key`, `digest_mismatch` or
  `trusted`.
- The hosted profile index at
  [`/schema/0.3/profiles/index.json`](https://www.precono.org/schema/0.3/profiles/index.json)
  lists every published profile with its `profile_digest`, and the schema
  reference shows the digests alongside each profile.
- The additive compatibility policy and deprecation cycle are documented in
  `COMPATIBILITY.md` in `precono-schema`.

## Fixes, migration and agent context

A diagnostic already says what went wrong; now the toolchain can act on it:

- `apply_fixes(sources, diagnostics, unsafe = false)` applies safe
  `fix.edits` to source text in Unicode scalar offsets, skipping conflicts,
  manual fixes and line/column-only ranges, and returns
  `{sources, applied, skipped}`. The `precono fix [--unsafe] [--in-place]`
  command does the same from the CLI.
- `migrate(document)` upgrades schema 0.1 and 0.2 documents to 0.3.0 —
  rewriting legacy `Location` fields (`document` → `artifact`,
  `element_id` → `pointer`, `span` and `line`/`column` → `range`) — and
  `precono migrate FILE` prints the canonical JSON result.
- `to_agent_context(diagnostics, budget)` renders deterministic, budgeted
  text blocks for agent workflows.
- `to_github_annotations`, `to_junit`, `to_checkstyle` and `to_codeclimate`
  turn diagnostics into CI-native outputs.

## Language server, `preconod` and OTLP protobuf

- **`precono-lsp`** is a reference stdio Language Server Protocol server. It
  publishes validation diagnostics for open JSON documents and offers
  quickfix code actions built from `Diagnostic.fix.edits`. The
  [precono-vscode](https://github.com/precono/precono-vscode) extension is a
  client for it.
- **`preconod`** gains live policy reload (an invalid reload keeps the last
  valid policy), `--dry-run`, `--explain` and `--metrics-json FILE`.
- **OTLP protobuf export**: the `otlp_protobuf` projection encodes a proto3
  `ExportLogsServiceRequest`, served by the `otlp-proto://HOST:PORT[/path]`
  sink (`Content-Type: application/x-protobuf`, schema URL
  `https://precono.org/schema/0.3/`).

## Distribution and the new Go runtime

- **Rust** ships prebuilt `precono` / `preconod` / `precono-lsp` binaries for
  Linux x86_64 and aarch64, macOS x86_64 and aarch64, and Windows x86_64,
  attached to every release; a container image at `ghcr.io/precono/preconod`;
  a composite GitHub Action (`precono/precono-rs@v0.1.3`) and a
  `.pre-commit-hooks.yaml` hook; plus `cargo binstall` metadata.
- **Go**: [precono-go](https://github.com/precono/precono-go) is a
  standard-library-only Go 1.22+ module with the embedded 0.3.0 schema, the
  full model/validation/registry/projection/policy/stream helper surface, the
  wave-3 helpers and the `precono` CLI.
- **Hardening**: every runtime CI now runs property-invariant fuzz smoke
  tests, publishes an API reference artifact, generates an SBOM and runs
  OpenSSF Scorecard; releases carry build provenance attestations.

## Conformance depth

The testsuite enforces more than the shared vectors: SARIF outputs are
validated against the official OASIS SARIF 2.1.0 schema, `scripts/benchmark.py`
checks per-invocation time budgets across the CLIs, and
`scripts/conformance_cli.py` lets any Precono-compatible CLI self-certify
against the shared vectors.

## Getting started

```sh
gem install precono                    # Ruby 0.1.5
cargo add precono                      # Rust 0.1.3
pip install precono                    # Python 0.1.3
npm install precono                    # TypeScript 0.1.3
go get github.com/precono/precono-go   # Go 0.1.0
```

- Specification (PS 0001): [www.precono.org/docs](https://www.precono.org/docs/)
- Schema reference: [www.precono.org/schema](https://www.precono.org/schema/)
- Guide: [www.precono.org/guide](https://www.precono.org/guide/)
- Schema: [github.com/precono/precono-schema](https://github.com/precono/precono-schema)
- Conformance testsuite: [github.com/precono/precono-testsuite](https://github.com/precono/precono-testsuite)
- Runtimes: [precono-rs](https://github.com/precono/precono-rs),
  [precono-ruby](https://github.com/precono/precono-ruby),
  [precono-py](https://github.com/precono/precono-py),
  [precono-ts](https://github.com/precono/precono-ts),
  [precono-go](https://github.com/precono/precono-go)

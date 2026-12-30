---
title: "Precono 0.1.6 hardening release: execution trust, verified releases, repair workflows and MCP HTTP"
description: "The Rust reference runtime 0.1.6 makes configured check execution explicit, scrubs check environments, verifies release artifacts, expands redaction, adds transactional repair and custom adapters, and gives precono-mcp prompts, precise output schemas and authenticated HTTP transport."
date: 2026-12-30
authors:
  - Precono contributors
---

Precono schema 0.3.0 is unchanged — this release hardens the workflow, collector
and agent runtime around it. **Rust `precono` 0.1.6** ships the changes, with
matching updates to PS 0001, PS 0003, the Agent Skill (0.1.2) and the site
recipes and agent guides.

- Crates/archives: `cargo install precono --version 0.1.6` (or GitHub release
  archives plus `SHA256SUMS`)
- MCP bundle: `precono-mcp-0.1.6.mcpb`
- Docs: [PS 0001](https://www.precono.org/docs/documents/precono-spec.html) ·
  [PS 0003](https://www.precono.org/docs/documents/mcp-diagnostics-convention.html)
- Recipes: [adoption recipes](https://www.precono.org/recipes/) ·
  [interop](https://www.precono.org/interop/)

## Execution trust

Configured checks are repository-controlled code. Three controls make that
trust boundary explicit:

- **Scrubbed environments**: check commands run without a shell and inherit
  only an allowlist of platform/toolchain variables (`PATH`, `HOME`, temp,
  locale, toolchain homes and Windows system variables). Tokens and cloud/CI
  secrets such as `GITHUB_TOKEN` are not passed to checks.
- **`precono-mcp --allow-exec`**: workspace tools that execute configured
  checks (`precono_collect`, `precono_context`, check-backed preview/apply and
  `precono_verify`) refuse by default and explain how to opt in. `precono_list_checks`
  still works without execution.
- **Config pinning**: `--trusted-config-sha256 HASH` (repeatable) pins
  `.precono/config.json`; a mismatch fails closed before any check runs.
- **Writes**: `precono_apply_fix` still requires `--allow-write`, applies only
  `safe` fixes, and now uses transactional multi-file writes that roll back
  earlier files if a later write fails.

> Existing `precono-mcp` clients that relied on workspace check tools running
> without a flag must now start the server with `--allow-exec` after reviewing
> their project config. Stdio remains the default transport and all in-memory
> tools are unchanged.

## Verified releases and supply chain

- Releases publish a `SHA256SUMS` asset covering every archive, MCPB bundle,
  Homebrew formula and Scoop manifest.
- The composite GitHub Action verifies `SHA256SUMS` and, when `gh` is
  available, build provenance attestations before running a downloaded binary.
- CI runs `check-release-metadata.py` to catch version/tool-list drift across
  `Cargo.toml`, `Cargo.lock`, `server.json` and the MCPB manifests.
- The macOS `x86_64-apple-darwin` target builds on `macos-latest` to avoid the
  slow Intel runner queue that delayed the 0.1.5 release.
- Docs CI now pins the current released CLI and deploys successful `main`
  builds to `gh-pages` automatically.

## Redaction coverage and Action boundary controls

Classification redaction is now schema-preserving across all content-bearing
fields:

- `message`, `notes`, `description`, `metadata` and `attributes`;
- metadata/attribute **keys** as well as values become `[redacted]`;
- `related` diagnostic messages and `location.context` snippets are redacted;
- `fix` payloads (rationale, links and source replacement text) are removed.

The GitHub Action exposes `max-classification` and `redaction-mode` inputs and
applies the boundary before annotations, summaries, SARIF and fix previews.

## `precono-mcp`: prompts, precise schemas, structured errors and HTTP

- **Precise output schemas**: every one of the 15 tools now has a specific
  JSON Schema 2020-12 `outputSchema` instead of a generic object.
- **PS 0003 errors**: execution errors return `isError: true` with a valid
  Precono `Diagnostics` payload (`source: "mcp"`, `code: "MCP_TOOL_ERROR"`,
  `severity: "error"`) in `structuredContent`, plus text fallback.
- **Prompts**: `prompts/list` and `prompts/get` expose `precono_triage` and
  `precono_repair`, encoding check-consent, preview-before-apply, safe-only
  fixes, verification and redaction rules for clients.
- **Stateless HTTP transport**: `precono-mcp --http ADDR` serves
  `POST /mcp` (single or JSON-RPC batch; notifications return `202`),
  `GET /healthz` and `GET /.well-known/oauth-protected-resource`. A bearer
  token from `--http-token-env` (default `PRECONO_MCP_TOKEN`) is required by
  default; `--allow-unauthenticated-http` is an explicit local-only override.
  Terminate TLS at a reverse proxy.

## Repair workflow and custom adapters

- `precono fix --verify` now fails on **new regressions** as well as remaining
  pre-fix diagnostics.
- `precono repair --check NAME [--max-rounds N]` runs a configured check,
  applies safe fixes transactionally, re-runs and verifies in rounds, and
  emits a JSON report with rounds, applied/skipped, resolved/remaining/new
  counts and keys.
- Checks may use `"preset": "custom"` with a declarative `adapter`:
  `json` (root array or `items` dot-path), `jsonl` or `regex` named captures,
  with configurable field mappings, source, code prefix, default severity and
  stream. No engine modification is needed to normalize a new tool.

## `preconod` delivery resilience

OTLP HTTP/JSON and protobuf sinks now support `--http-retries` (default 2)
with `--http-retry-delay-ms` backoff for connect/timeout errors and HTTP
429/5xx responses, plus repeatable `--http-header NAME=VALUE` for
authentication headers. Invalid header names or CR/LF values are rejected.

## Conformance classes and governance

PS 0001 now defines additive conformance classes — `core`, `workflow`, `mcp`,
`lsp` and `collector` — and records the governance/change process: issues and
PRs in the owning repository, additive schema policy, shared vectors for core
changes, and matching specification updates for workflow/MCP/collector changes.

See the [adoption recipes](https://www.precono.org/recipes/) and [agent
guides](https://www.precono.org/llms-full.txt) for updated copy-paste
configurations.

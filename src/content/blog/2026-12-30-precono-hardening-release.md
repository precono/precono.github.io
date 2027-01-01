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
recipes and agent guides. If you run configured checks in CI or through
`precono-mcp`, read the trust changes below before you upgrade: some existing
workflows now require an explicit opt-in.

Because the schema does not move, documents, profiles and diagnostics written
for 0.3.0 keep the same meaning. What changes is the software that runs the
workflow around them: the Rust reference CLI, the MCP server and the
collector `preconod`. The theme across all of it is that a check configuration
is repository-controlled code and a release artifact is untrusted until it is
verified: a hardening release makes those boundaries explicit, opt-in where an
action is risky, and verified where an artifact crosses a trust boundary.

- Crates/archives: `cargo install precono --version 0.1.6` (or GitHub release
  archives plus `SHA256SUMS`)
- MCP bundle: `precono-mcp-0.1.6.mcpb`
- Docs: [PS 0001](https://www.precono.org/docs/documents/precono-spec.html) ·
  [PS 0003](https://www.precono.org/docs/documents/mcp-diagnostics-convention.html)
- Recipes: [adoption recipes](https://www.precono.org/recipes/) ·
  [interop](https://www.precono.org/interop/)

## Execution trust

Configured checks are repository-controlled code. Before you let a check run in
your repository or on behalf of an agent, three controls make that trust
boundary explicit:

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
> their project config. If your client needs those workspace tools, update its
> launch arguments and review `.precono/config.json` before you restart it.
> Stdio remains the default transport and all in-memory tools are unchanged.

The controls work together. The environment scrub stops a check process from
reading credentials it has no business reading; `--allow-exec` keeps an MCP
client from triggering configured checks it did not agree to run; and
`--trusted-config-sha256` pins the exact configuration those checks run from,
so a configuration edited between review and execution fails closed before
anything is started. `precono_apply_fix` is gated the same way, on writes
rather than execution: `--allow-write` must be set, only `safe` fixes are
applied, and the multi-file write is transactional — if a later file fails to
write, the earlier files are rolled back rather than left half-applied.

## Verified releases and supply chain

- Releases publish a `SHA256SUMS` asset covering every archive, MCPB bundle,
  Homebrew formula and Scoop manifest.
- The composite GitHub Action verifies `SHA256SUMS` and, when `gh` is
  available, build provenance attestations before running a downloaded binary,
  so you can verify an archive before you run it.
- CI runs `check-release-metadata.py` to catch version/tool-list drift across
  `Cargo.toml`, `Cargo.lock`, `server.json` and the MCPB manifests.
- The macOS `x86_64-apple-darwin` target builds on `macos-latest` to avoid the
  slow Intel runner queue that delayed the 0.1.5 release.
- Docs CI now pins the current released CLI and deploys successful `main`
  builds to `gh-pages` automatically.

## Redaction coverage and Action boundary controls

The redaction boundary is there so a diagnostic can leave a process without
carrying content it is not cleared to carry. In a hardening release the
coverage matters as much as the boundary: a classifier is only useful if it
covers the fields that actually hold text.

Classification redaction is now schema-preserving across all content-bearing
fields:

- `message`, `notes`, `description`, `metadata` and `attributes`;
- metadata/attribute **keys** as well as values become `[redacted]`;
- `related` diagnostic messages and `location.context` snippets are redacted;
- `fix` payloads (rationale, links and source replacement text) are removed.

A diagnostic with a redacted field is still a valid diagnostic; it simply says
`[redacted]` where the text was. The GitHub Action exposes
`max-classification` and `redaction-mode` inputs and applies the boundary
before annotations, summaries, SARIF and fix previews. Set
`max-classification` to the highest classification your workflow is cleared to
handle; content above that boundary is redacted or removed before it reaches
your logs.

## `precono-mcp`: prompts, precise schemas, structured errors and HTTP

- **Precise output schemas**: every one of the 15 tools now has a specific
  JSON Schema 2020-12 `outputSchema` instead of a generic object. A client can
  validate a tool result against the schema it was told about, and a tool
  that changes its output shape has to change the declaration with it.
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

The repair loop closes the gap between "a diagnostic has a safe fix" and "the
finding is gone". `precono fix --verify` now treats a new regression the same
way it treats a remaining diagnostic: it fails the command. `precono repair`
runs the loop to a fixed point over a named check — apply the safe fixes in
place transactionally, rerun the check, verify — for up to `--max-rounds`
rounds (three by default). When you run it, the JSON report records the rounds,
the applied and skipped fixes, the resolved, remaining and new counts with
their keys, the changed files and the per-round detail, and the command exits
`1` when diagnostics remain or a new regression appears.

Custom adapters keep the same loop available for a tool that Precono does not
know. A check entry with `"preset": "custom"` declares an `adapter` — `json`
(root array or an `items` dot-path), `jsonl`, or `regex` with named captures —
and maps its fields onto the diagnostic model: `code`, `message`, `severity`,
`file`, `line`, `column`, `end_line`, `end_column` and `notes`, with a
configurable source, code prefix, default severity and stream. No engine
change is needed to normalize a new tool.

## `preconod` delivery resilience

OTLP HTTP/JSON and protobuf sinks now support `--http-retries` (default 2)
with `--http-retry-delay-ms` backoff for connect/timeout errors and HTTP
429/5xx responses, plus repeatable `--http-header NAME=VALUE` for
authentication headers. Invalid header names or CR/LF values are rejected,
so a header value cannot inject a second request into the stream.

## Compatibility and limits

Schema 0.3.0 does not change, and existing documents stay valid. The execution
defaults do change: upgrade any `precono-mcp` client that relies on workspace
check tools to start the server with `--allow-exec`, and keep
`precono_apply_fix` writes behind `--allow-write`. The HTTP transport requires
a bearer token by default; `--allow-unauthenticated-http` is only for local
use, and you should terminate TLS at a reverse proxy in front of it. Repair
rounds, `precono fix --verify`, custom adapters and `precono-mcp` live in the
Rust runtime; the other language runtimes implement the core validation
contract. The repair loop only applies fixes marked `safe`, so an `unsafe` or
`manual` fix still needs your review.

## Conformance classes and governance

PS 0001 now defines additive conformance classes — `core`, `workflow`, `mcp`,
`lsp` and `collector` — and records the governance/change process: issues and
PRs in the owning repository, additive schema policy, shared vectors for core
changes, and matching specification updates for workflow/MCP/collector changes.

See the [adoption recipes](https://www.precono.org/recipes/) and [agent
guides](https://www.precono.org/llms-full.txt) for updated copy-paste
configurations.

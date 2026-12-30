---
title: "Precono 0.3.0 agent-native wave: MCP server, LSP 3.18, SARIF ingestion and a playground"
description: "A stateless MCP 2026-07-28 server with a universal MCPB bundle and registry entry, an LSP 3.18 language server, SARIF 2.1.0 ingestion across all five runtimes, a browser playground, Agent Skill, llms.txt and a living standards radar."
date: 2026-12-30
authors:
  - Precono contributors
---

Precono now meets agents, editors and existing linters where they already
work. The 0.3.0 contract stays additive — no schema bump — while the tooling
around it adds an MCP server, LSP 3.18 depth, SARIF ingestion and
zero-install ways to try it. Every runtime has a new patch release:

- **Ruby** — gem `precono` **0.1.6** (`gem install precono`)
- **Rust** — crate `precono` **0.1.4** (`cargo add precono`), with
  `precono`, `preconod`, `precono-lsp` and `precono-mcp` binaries and five
  prebuilt platform archives
- **Python** — package `precono` **0.1.4** (`pip install precono`)
- **TypeScript** — npm package `precono` **0.1.4** (`npm install precono`)
- **Go** — module `github.com/precono/precono-go` **v0.1.1**
  (`go get github.com/precono/precono-go`)
- **VS Code** — extension `precono-vscode` **0.1.0**, with the VSIX attached
  to the GitHub release

The shared conformance testsuite has grown to **440 cases across 18 vector
files**, and every runtime passes all of them.

## `precono-mcp`: MCP 2026-07-28 and legacy clients

`precono-mcp` is a stdio Model Context Protocol server for AI agents:

- **Modern MCP 2026-07-28**: stateless requests, `server/discover`,
  per-request `_meta["io.modelcontextprotocol/protocolVersion"]`,
  `resultType`, `ttlMs`/`cacheScope` on cacheable results and the `-32022`
  error for unsupported protocol versions. Legacy clients keep working with
  `initialize`, `notifications/initialized` and `ping`.
- **Nine tools** with JSON Schema 2020-12 input/output schemas and read-only
  annotations: `precono_validate`, `precono_canonicalize`,
  `precono_migrate`, `precono_fix`, `precono_agent_context`,
  `precono_negotiate_schema`, `precono_profile_trust`,
  `precono_ci_format` and `precono_schema`.
- **Schema resources**: `precono://schema/0.3/<target>` exposes every
  embedded schema, vocabulary and manifest document.
- **Distribution**: `precono-mcp` ships in release archives and crate
  installs, as the universal `precono-mcp-0.1.4.mcpb` bundle (macOS, Linux
  and Windows binaries behind a Node launcher) on GitHub Releases, and in the
  official MCP Registry as `io.github.precono/precono-mcp` (published with
  GitHub OIDC from `server.json` pointing at that MCPB asset). OCI images are
  also published to `ghcr.io/precono/precono-mcp`.

Add it to an MCP client:

```json
{
  "mcpServers": {
    "precono": {
      "command": "precono-mcp"
    }
  }
}
```

## `precono-lsp` 3.18

The reference language server now targets LSP 3.18:

- incremental UTF-16 document sync with multiple changes per notification;
- pull diagnostics (`textDocument/diagnostic` and `workspace/diagnostic`)
  for clients that advertise them, with `publishDiagnostics` push fallback;
- JSON-pointer source ranges, parse errors at their line/column, `code`
  equal to the schema keyword, `codeDescription` links to the schema
  reference and `data: {pointer, keyword}`;
- quickfix code actions from `Diagnostic.fix.edits`, with safe fixes marked
  `isPreferred`.

## SARIF in both directions

`to_sarif` already projected Precono diagnostics to SARIF 2.1.0. Now every
runtime — Ruby, Rust, Python, TypeScript and Go — also implements
`from_sarif(sarif)` / `fromSarif` / `FromSarif`:

- accepts a SARIF 2.1.0 log object or an array of logs;
- normalizes rule ids and driver names to Precono code/source patterns,
  preserving the original rule id in `metadata.sarif_rule_id`;
- maps severity and kind (`pass` / `notApplicable` skipped), locations and
  regions, suppressions (`status: "suppressed"`), related locations and the
  first SARIF fix (as an `unsafe` Precono fix);
- is pinned by the new `vectors/sarif_import.json` conformance file.

## Playground, Agent Skill, llms.txt and standards radar

- **Playground**: [www.precono.org/playground](https://www.precono.org/playground/)
  runs `precono/browser` entirely client-side — validate, canonicalize,
  migrate, apply fixes, render agent context, format CI outputs and import
  SARIF.
- **Agent Skill**: the new [precono-skills](https://github.com/precono/precono-skills)
  repository ships `skills/precono/SKILL.md` for agent platforms.
- **Agent guides**: `/llms.txt` and `/llms-full.txt` give agents a compact,
  linkable map of the contract and tools.
- **Standards radar**: [www.precono.org/radar/](https://www.precono.org/radar/)
  and `/radar.json` record how Precono tracks MCP 2026-07-28, the MCP
  Registry, LSP 3.18, SARIF 2.1.0/2.2, OpenTelemetry Logs/OTLP, GenAI and
  MCP semantic conventions, Agent Skills, llms.txt and ACP — what is adopted
  and what is still tracked.

## Conformance and docs

The specification **PS 0001** documents the MCP server, LSP 3.18 behavior
and the full SARIF ingestion contract at
[www.precono.org/docs](https://www.precono.org/docs/). The testsuite still
validates SARIF outputs against the official OASIS SARIF 2.1.0 schema,
benchmarks CLI budgets and runs the cross-runtime differential fuzzer.

## Getting started

```sh
gem install precono                      # Ruby 0.1.6
cargo add precono                        # Rust 0.1.4 (CLI, preconod, LSP, MCP)
pip install precono                      # Python 0.1.4
npm install precono                      # TypeScript 0.1.4
go get github.com/precono/precono-go     # Go v0.1.1
```

- Playground: [www.precono.org/playground](https://www.precono.org/playground/)
- Guide: [www.precono.org/guide](https://www.precono.org/guide/)
- Schema reference: [www.precono.org/schema](https://www.precono.org/schema/)
- Standards radar: [www.precono.org/radar](https://www.precono.org/radar/)
- Specification (PS 0001): [www.precono.org/docs](https://www.precono.org/docs/)
- Agent Skill: [github.com/precono/precono-skills](https://github.com/precono/precono-skills)
- Conformance testsuite: [github.com/precono/precono-testsuite](https://github.com/precono/precono-testsuite)

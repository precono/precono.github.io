---
title: "Precono runtimes align with engine 0.3.0"
description: "All Precono runtimes now release as 0.3.0: engine major.minor plus a runtime patch. How the scheme works, what changed and how to upgrade."
date: 2027-01-02
authors:
  - Precono contributors
---

You can now tell which schema a runtime implements from its package version.
Rust, Ruby, Python, TypeScript and Go have all been released as version
**0.3.0**, matching Precono engine 0.3 and schema `0.3.0`. If your build pins a
runtime version, that pin now tells you which engine line the package supports
without reading a compatibility table first.

## Why the old version numbers were confusing

Until today the runtimes carried independent versions that grew apart as each
binding fixed its own bugs: Rust 0.1.10, Ruby 0.1.12, Python 0.1.8, TypeScript
0.1.6 and Go 0.1.3 all implemented schema `0.3.0`, yet nothing in those numbers
said so. A user who installed `precono` 0.1.4 and a teammate who installed
0.1.8 both got schema 0.3.0, while a package from a future engine line would
look like just another 0.1 patch.

The engine and the runtimes change on different clocks. A schema change needs
every runtime, the shared vectors and the specification to move together. A
runtime release that fixes a platform gem or rebuilds a wheel does not change
the contract at all. One version number cannot tell those cases apart unless it
has a place for the engine line.

## How the version scheme works

Runtime package versions now follow the engine:

```
engine_major.engine_minor.runtime_patch
```

The first two components match the schema version the runtime implements
(`SCHEMA_VERSION`). With engine 0.3, every aligned runtime is **0.3.0**: runtime
patch `0` is the first aligned release. A later runtime-only fix may ship as
0.3.1 while schema `0.3.0` stays unchanged; each runtime increments its own
patch independently. When a future engine minor appears, for example 0.4.0,
the runtime patch line starts again at 0.4.0.

The runtime package version is not a `schema_version`. Messages still carry
`schema_version` (currently `0.3.0`) and always will; the package version lives
in the package manifest and in `precono version`, and it is never written into
a diagnostic, channel, log event or policy.

You can see the rule in the [guide](https://www.precono.org/guide/#versioning),
in [PS 0001](https://www.precono.org/docs/documents/precono-spec.html), and in
the schema repository's
[compatibility policy](https://github.com/precono/precono-schema/blob/main/COMPATIBILITY.md).

## What is in the 0.3.0 releases

The Rust reference crate and binaries are 0.3.0 on crates.io and GitHub
Releases, with the same eight platform archives as the previous release:
Linux glibc and musl on x86_64 and aarch64, macOS x86_64 and arm64, and Windows
x64 and ARM64. The release also carries the MCPB bundle, `install.sh` with musl
detection, the SBOM, provenance attestations, the Homebrew formula and the
Scoop manifest. The MCP Registry entry is 0.3.0 with the matching MCPB digest.

Ruby 0.3.0 publishes the source gem and eight platform gems for Ruby 3.1
through 4.1, built against core 0.3.0. Python 0.3.0 publishes twelve abi3
wheels and an sdist for the same platform matrix as 0.1.8, with the native
extension built against core 0.3.0. TypeScript 0.3.0 updates the npm package
and its Wasm core. Go v0.3.0 updates the module and rebuilds its five bundled
cgo static libraries from core 0.3.0, while the pure-Go fallback remains
available on other targets and with `CGO_ENABLED=0`.

The rest of the ecosystem follows the same engine line: the VS Code extension
is 0.3.0, the Agent Skill metadata is 0.3.0, and the Homebrew and Scoop
metadata point at the 0.3.0 Rust release. Bindings now depend on the published
`precono` 0.3.0 crate, so the parser, validator and canonical JSON rules match
across every runtime.

## Upgrading and checking versions

Package managers see 0.3.0 as newer than every 0.1.x release, so normal upgrades
select it. Install or upgrade the runtime you use:

```sh
cargo install precono --version 0.3.0
gem install precono -v 0.3.0
pip install precono==0.3.0
npm install precono@0.3.0
go get github.com/precono/precono-go@v0.3.0
```

Then verify what you installed:

```sh
precono version
ruby -r precono -e 'puts Precono::VERSION, Precono::SCHEMA_VERSION'
```

The CLI prints `0.3.0`; the Ruby check prints `0.3.0` and `0.3.0` because the
runtime version and the schema version happen to coincide on the first aligned
release. They will not always match: after a runtime-only patch the CLI may
print `0.3.1` while `Precono::SCHEMA_VERSION` stays `0.3.0`.

## Compatibility and limits

Schema 0.3.0 is unchanged, so existing messages, profiles, policies and
streams remain valid and no migration is needed. The Rust core API is the same
as 0.1.10; the 0.3.0 Rust release changes version metadata and builds, not
message shapes. Older 0.1.x runtimes still work, though package managers will
prefer 0.3.0 because its minor component is higher.

The runtime limits are unchanged. Ruby platform gems cover the eight targets
listed above; other platforms need the source gem and a Rust toolchain. Go's
bundled static libraries cover macOS, Linux glibc and Windows x86_64; Windows
ARM64 and musl builds use the pure-Go fallback, and the prebuilt Go CLI
archives are built with `CGO_ENABLED=0`. The Rust installer covers macOS and
Linux, not Windows. The VS Code extension still needs its marketplace
publishers configured before store publishing completes; the VSIX and release
attestations are on GitHub Releases.

This release does not declare 1.0 stability. The schema version stays in the
0.x line and the additive change policy continues to apply; a future engine
minor will restart runtime patches at the new major.minor. If you pin runtime
versions in CI, upgrade your pins to `0.3.0` and check the schema with your
tests as before. Which runtime are you upgrading first? Tell us in an issue on
the relevant [repository](https://github.com/precono), and read the
[release notes for 0.1.10](https://www.precono.org/blog/2027-01-02-precono-0-1-9-and-0-1-10/)
if you are coming from the previous distribution update.

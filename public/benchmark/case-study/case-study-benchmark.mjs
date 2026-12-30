#!/usr/bin/env node
// Reproducible case-study benchmark for Precono.
//
// Runs real toolchains (ruff, mypy, clang and cargo/rustc) against the small
// fixture under benchmark/case-study/fixture, normalizes their output with
// `precono run`, demonstrates SARIF ingestion, baseline/delta + changed-file
// scoping, budgeted agent context output (including deterministic replay), and
// the safe-fix preview/apply/verify loop.
//
// Usage:
//   PRECONO_BIN=/path/to/precono node public/benchmark/case-study/case-study-benchmark.mjs
//   PRECONO_BIN=/path/to/precono node public/benchmark/case-study/case-study-benchmark.mjs --json
//   PRECONO_BIN=/path/to/precono node public/benchmark/case-study/case-study-benchmark.mjs --json --out public/benchmark/case-study/results.json
//
// Requires the Rust reference CLI 0.1.5+ (`run`, `report`, `collect --from`,
// `fix --diff/--verify`). Tools that are not installed are reported as skipped;
// all included tools are real invocations with versions recorded in the output.

import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const FIXTURE = join(ROOT, "public", "benchmark", "case-study", "fixture");
const PRECONO_BIN = process.env.PRECONO_BIN || "precono";
const AGENT_BUDGET = 200;

const args = process.argv.slice(2);
const jsonOutput = args.includes("--json");
const outIndex = args.indexOf("--out");
const outPath = outIndex >= 0 ? args[outIndex + 1] : null;

function tokens(text) {
  // Deterministic approximation used by the Precono agent-context budget:
  // ceil(Unicode scalar count / 4). ASCII fixture output has one scalar per
  // UTF-16 code unit.
  return Math.ceil([...text].length / 4);
}

function sha256(text) {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

function run(command, commandArgs, options = {}) {
  const result = spawnSync(command, commandArgs, {
    cwd: options.cwd || ROOT,
    encoding: "utf8",
    env: { ...process.env, ...(options.env || {}) },
    maxBuffer: 64 * 1024 * 1024,
  });
  return {
    stdout: result.stdout || "",
    stderr: result.stderr || "",
    status: result.status,
    error: result.error || null,
  };
}

function precono(commandArgs, cwd) {
  const result = run(PRECONO_BIN, commandArgs, { cwd });
  if (result.error) {
    throw new Error(`cannot run precono (${PRECONO_BIN}): ${result.error.message}`);
  }
  return result;
}

function preconoJson(commandArgs, cwd, allowedStatuses = [0]) {
  const result = precono(commandArgs, cwd);
  if (!allowedStatuses.includes(result.status)) {
    throw new Error(
      `precono ${commandArgs.join(" ")} exited ${result.status}: ${result.stderr.trim()}`,
    );
  }
  try {
    return { result, json: JSON.parse(result.stdout) };
  } catch (error) {
    throw new Error(
      `precono ${commandArgs.join(" ")} returned invalid JSON: ${error.message}\n${result.stdout.slice(0, 400)}`,
    );
  }
}

function toolVersion(command, versionArgs) {
  const result = run(command, versionArgs);
  if (result.error && result.error.code === "ENOENT") return null;
  if (result.error) return null;
  const text = (result.stdout || result.stderr).trim();
  if (!text) return null;
  return text.split("\n")[0].trim();
}

const TOOL_SPECS = [
  {
    id: "ruff",
    preset: "ruff",
    command: ["ruff", "check", "--output-format", "json", "src"],
    cwd: ".",
    version: ["ruff", "--version"],
    versionArgs: ["--version"],
  },
  {
    id: "mypy",
    preset: "mypy",
    command: ["mypy", "--output", "json", "--no-error-summary", "src/typed.py"],
    cwd: ".",
    version: ["mypy", "--version"],
    versionArgs: ["--version"],
  },
  {
    id: "clang",
    preset: "clang",
    command: ["clang", "-Wall", "-Wextra", "-fsyntax-only", "src/widget.c"],
    cwd: ".",
    version: ["clang", "--version"],
    versionArgs: ["--version"],
  },
  {
    id: "cargo",
    preset: "cargo-json",
    command: ["cargo", "check", "--message-format=json", "--offline", "--quiet"],
    cwd: "rust",
    version: ["cargo", "--version"],
    versionArgs: ["--version"],
  },
];

function detectTools() {
  const available = [];
  const skipped = [];
  for (const spec of TOOL_SPECS) {
    const version = toolVersion(spec.version[0], spec.versionArgs);
    if (version === null) {
      skipped.push({ id: spec.id, reason: `${spec.version[0]} not found on PATH` });
    } else {
      available.push({ ...spec, versionText: version });
    }
  }
  return { available, skipped };
}

function freshRepo(name) {
  const dir = mkdtempSync(join(tmpdir(), `precono-case-study-${name}-`));
  cpSync(FIXTURE, dir, { recursive: true });
  mkdirSync(join(dir, ".precono"), { recursive: true });
  return dir;
}

function runToolSuite(repo, tools) {
  const diagnostics = [];
  const rawOutputs = [];
  const perTool = [];
  for (const tool of tools) {
    const toolCwd = join(repo, tool.cwd);
    const raw = run(tool.command[0], tool.command.slice(1), { cwd: toolCwd });
    const rawText = raw.stdout + raw.stderr;
    rawOutputs.push(rawText);
    const { json } = preconoJson(
      ["run", "--preset", tool.preset, "--", ...tool.command],
      toolCwd,
      [0, 1],
    );
    const items = json.diagnostics || [];
    diagnostics.push(...items);
    perTool.push({
      tool: tool.id,
      preset: tool.preset,
      raw_exit_code: raw.status,
      raw_output_tokens: tokens(rawText),
      diagnostics: items.length,
      sources: [...new Set(items.map((item) => item.source))],
      codes: items.map((item) => item.code),
    });
  }
  return {
    diagnostics,
    rawText: rawOutputs.join("\n"),
    perTool,
  };
}

function payload(diagnostics) {
  return { schema_version: "0.3.0", diagnostics };
}

function writeJson(path, value) {
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
}

function percentReduction(before, after) {
  if (before === 0) return 0;
  return Number((((before - after) / before) * 100).toFixed(1));
}

function main() {
  const preconoVersionResult = precono(["--version"], ROOT);
  const preconoVersion = (preconoVersionResult.stdout || preconoVersionResult.stderr)
    .trim()
    .split("\n")[0]
    .trim();
  if (preconoVersionResult.status !== 0) {
    throw new Error(`precono --version failed: ${preconoVersionResult.stderr.trim()}`);
  }

  const { available, skipped } = detectTools();
  if (!available.some((tool) => tool.id === "ruff")) {
    throw new Error("ruff is required for the case-study benchmark");
  }

  const environments = {
    precono: preconoVersion,
    node: process.version,
    tools: Object.fromEntries(available.map((tool) => [tool.id, tool.versionText])),
  };

  const created = [];
  let results;
  try {
    // 1. Normalization of real toolchain output.
    const baseRepo = freshRepo("base");
    created.push(baseRepo);
    const base = runToolSuite(baseRepo, available);
    const basePayloadPath = join(baseRepo, ".precono", "base.json");
    writeJson(basePayloadPath, payload(base.diagnostics));

    const normalization = {
      tools_normalized: available.length,
      diagnostics: base.diagnostics.length,
      raw_output_tokens: tokens(base.rawText),
      normalized_json_tokens: tokens(JSON.stringify(payload(base.diagnostics))),
      per_tool: base.perTool,
      skipped_tools: skipped,
    };

    // SARIF ingestion path (ruff supports SARIF output).
    let sarifIngestion = null;
    if (available.some((tool) => tool.id === "ruff")) {
      const sarifRun = run(
        "ruff",
        ["check", "--output-format", "sarif", "src"],
        { cwd: baseRepo },
      );
      const sarifPath = join(baseRepo, ".precono", "ruff.sarif");
      writeFileSync(sarifPath, sarifRun.stdout);
      const { json } = preconoJson(
        ["collect", "--from", "sarif", ".precono/ruff.sarif"],
        baseRepo,
        [0],
      );
      const imported = json.diagnostics || [];
      sarifIngestion = {
        tool: "ruff",
        format: "sarif",
        imported_diagnostics: imported.length,
        codes: imported.map((item) => item.code),
        normalized_source: imported[0]?.source || null,
      };
    }

    // 2. Baseline/delta and changed-file scoping.
    const baselineRepo = freshRepo("baseline");
    created.push(baselineRepo);
    const beforeChange = runToolSuite(baselineRepo, available);
    const beforePath = join(baselineRepo, ".precono", "before.json");
    writeJson(beforePath, payload(beforeChange.diagnostics));
    const baselineRecords = preconoJson(
      [
        "collect",
        "--merge",
        "--baseline",
        ".precono/baseline.json",
        "--update-baseline",
        ".precono/baseline.json",
        ".precono/before.json",
      ],
      baselineRepo,
      [0],
    );
    if (baselineRecords.json.diagnostics.length !== beforeChange.diagnostics.length) {
      throw new Error("baseline update did not preserve the initial diagnostic set");
    }

    // A realistic change: add one new file with two new findings.
    writeFileSync(
      join(baselineRepo, "src", "changed.py"),
      "import sys\n\nprint(undefined_in_changed)\n",
    );
    const afterChange = runToolSuite(baselineRepo, available);
    const afterPath = join(baselineRepo, ".precono", "after.json");
    writeJson(afterPath, payload(afterChange.diagnostics));
    writeFileSync(join(baselineRepo, ".precono", "changed.txt"), "src/changed.py\n");

    const delta = preconoJson(
      [
        "collect",
        "--merge",
        "--baseline",
        ".precono/baseline.json",
        "--changed-files",
        ".precono/changed.txt",
        "--diff-out",
        ".precono/diff.json",
        ".precono/after.json",
      ],
      baselineRepo,
      [0],
    );
    const diff = JSON.parse(readFileSync(join(baselineRepo, ".precono", "diff.json"), "utf8"));
    const changedOnly = preconoJson(
      ["collect", "--merge", "--changed-files", ".precono/changed.txt", ".precono/after.json"],
      baselineRepo,
      [0],
    );
    const baseline = {
      raw_diagnostics: afterChange.diagnostics.length,
      baseline_new_diagnostics: delta.json.diagnostics.length,
      changed_files_only_diagnostics: changedOnly.json.diagnostics.length,
      diff: {
        new: diff.new.length,
        resolved: diff.resolved.length,
        unchanged: diff.unchanged.length,
      },
      raw_output_tokens: tokens(afterChange.rawText),
      new_output_tokens: tokens(JSON.stringify(delta.json)),
    };

    // 3. Agent context at a fixed token budget, with deterministic replay.
    const agentFirst = precono(
      ["report", "--format", "agent", "--budget", String(AGENT_BUDGET), ".precono/after.json"],
      baselineRepo,
    );
    if (agentFirst.status !== 0) {
      throw new Error(`agent report failed: ${agentFirst.stderr.trim()}`);
    }
    const agentSecond = precono(
      ["report", "--format", "agent", "--budget", String(AGENT_BUDGET), ".precono/after.json"],
      baselineRepo,
    );
    if (agentSecond.status !== 0) {
      throw new Error(`agent report replay failed: ${agentSecond.stderr.trim()}`);
    }
    const shownMatch = agentFirst.stdout.match(/^precono diagnostics: (\d+) of (\d+)/m);
    const agent = {
      budget_tokens: AGENT_BUDGET,
      raw_tool_output_tokens: tokens(afterChange.rawText),
      normalized_diagnostics_json_tokens: tokens(
        JSON.stringify(payload(afterChange.diagnostics)),
      ),
      agent_output_tokens: tokens(agentFirst.stdout),
      reduction_percent: percentReduction(
        tokens(afterChange.rawText),
        tokens(agentFirst.stdout),
      ),
      diagnostics_shown: shownMatch ? Number(shownMatch[1]) : null,
      diagnostics_total: shownMatch ? Number(shownMatch[2]) : afterChange.diagnostics.length,
      deterministic_replay: agentFirst.stdout === agentSecond.stdout,
      agent_output_sha256: sha256(agentFirst.stdout),
      counting_method: "ceil(Unicode scalar count / 4); raw output is stdout + stderr of each tool invocation",
    };

    // 4. Safe fix preview, apply and verification.
    const fixRepo = freshRepo("fix");
    created.push(fixRepo);
    const fixRun = preconoJson(
      [
        "run",
        "--preset",
        "ruff",
        "--",
        "ruff",
        "check",
        "--output-format",
        "json",
        "src",
      ],
      fixRepo,
      [0, 1],
    );
    const fixDiagnosticsPath = join(fixRepo, ".precono", "ruff.json");
    writeJson(fixDiagnosticsPath, fixRun.json);
    const beforeFixFile = readFileSync(join(fixRepo, "src", "app.py"), "utf8");
    const preview = precono(
      ["fix", "--diff", ".precono/ruff.json", "src/app.py"],
      fixRepo,
    );
    if (preview.status !== 0) {
      throw new Error(`fix --diff failed: ${preview.stderr.trim()}`);
    }
    const afterPreviewFile = readFileSync(join(fixRepo, "src", "app.py"), "utf8");
    const applied = precono(
      [
        "fix",
        "--in-place",
        "--verify",
        "ruff",
        "--config",
        ".precono/config.json",
        ".precono/ruff.json",
        "src/app.py",
      ],
      fixRepo,
    );
    if (applied.status !== 1) {
      throw new Error(
        `fix --verify expected exit 1 with remaining lint diagnostics, got ${applied.status}: ${applied.stderr.trim()}`,
      );
    }
    const appliedJson = JSON.parse(applied.stdout);
    const afterFixFile = readFileSync(join(fixRepo, "src", "app.py"), "utf8");
    const fixLoop = {
      pre_fix_diagnostics: fixRun.json.diagnostics.length,
      preview_changed_without_writing:
        beforeFixFile === afterPreviewFile && preview.stdout.includes("-import os"),
      preview_diff_tokens: tokens(preview.stdout),
      applied: appliedJson.applied,
      skipped: appliedJson.skipped,
      file_changed: beforeFixFile !== afterFixFile,
      verification: {
        check: appliedJson.verification.check,
        resolved: appliedJson.verification.resolved,
        remaining: appliedJson.verification.remaining,
        new: appliedJson.verification.new,
        exit_code: applied.status,
      },
      remaining_diagnostic_codes: (fixRun.json.diagnostics || [])
        .filter((diagnostic) => diagnostic.code !== "RUFF_F401")
        .map((diagnostic) => diagnostic.code),
    };

    const finalDiagnostics = preconoJson(
      [
        "run",
        "--preset",
        "ruff",
        "--",
        "ruff",
        "check",
        "--output-format",
        "json",
        "src/app.py",
      ],
      fixRepo,
      [0, 1],
    );
    fixLoop.post_fix_app_py_diagnostics = finalDiagnostics.json.diagnostics.length;

    results = {
      methodology: {
        fixture: "public/benchmark/case-study/fixture",
        token_counting: agent.counting_method,
        tools_skipped_are_reported: true,
        diagnostics_counted: "Precono Diagnostics payload items after normalization, baseline and changed-file filtering",
      },
      environment: environments,
      normalization,
      sarif_ingestion: sarifIngestion,
      baseline,
      agent,
      fix_loop: fixLoop,
    };
  } finally {
    // Remove only the temporary directories created by this run.
    for (const dir of created) {
      if (dir.startsWith(tmpdir()) && existsSync(dir)) {
        rmSync(dir, { recursive: true, force: true });
      }
    }
  }

  const text = `${JSON.stringify(results, null, 2)}\n`;
  if (outPath) {
    writeFileSync(resolve(process.cwd(), outPath), text);
  }
  if (jsonOutput) {
    process.stdout.write(text);
  } else {
    const lines = [
      "# Precono case-study benchmark",
      "",
      `Precono: ${results.environment.precono}`,
      `Tools: ${Object.entries(results.environment.tools)
        .map(([name, version]) => `${name} (${version})`)
        .join(", ") || "none"}`,
      "",
      "Normalization: " +
        `${results.normalization.tools_normalized} tools, ` +
        `${results.normalization.diagnostics} diagnostics, ` +
        `${results.normalization.raw_output_tokens} raw tokens vs ` +
        `${results.normalization.normalized_json_tokens} normalized JSON tokens` +
        (results.normalization.skipped_tools.length
          ? `, skipped: ${results.normalization.skipped_tools.map((tool) => tool.id).join(", ")}`
          : ""),
      `Baseline: ${results.baseline.raw_diagnostics} raw diagnostics -> ` +
        `${results.baseline.baseline_new_diagnostics} new after baseline ` +
        `(${results.baseline.changed_files_only_diagnostics} scoped to changed files)`,
      `Agent context: ${results.agent.raw_tool_output_tokens} raw tokens -> ` +
        `${results.agent.agent_output_tokens} tokens at budget ${results.agent.budget_tokens} ` +
        `(${results.agent.reduction_percent}% reduction, deterministic replay: ${results.agent.deterministic_replay})`,
      `Fix loop: resolved ${results.fix_loop.verification.resolved}, ` +
        `remaining ${results.fix_loop.verification.remaining}, ` +
        `new ${results.fix_loop.verification.new}, ` +
        `exit ${results.fix_loop.verification.exit_code}`,
      "",
      outPath ? `JSON written to ${outPath}` : "Run with --json for machine-readable results.",
    ];
    process.stdout.write(`${lines.join("\n")}\n`);
  }
}

main();

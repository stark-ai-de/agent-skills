#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { redact as redactOutput } from "./run-summary-files.mjs";

const parseArgs = function parseArgs(argv) {
  const args = { json: false, authMode: "codex-cli", timeout: 240_000 };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];

    if (arg === "--help" || arg === "-h") {
      printUsage();
      process.exit(0);
    } else if (arg === "--json") {
      args.json = true;
    } else if (arg === "--auth-mode") {
      i += 1;
      args.authMode = argv[i];
    } else if (arg === "--timeout-ms") {
      i += 1;
      args.timeout = Number(argv[i]);
    } else {
      fail(`Unknown argument: ${arg}`);
    }
  }

  return args;
};

const printUsage = function printUsage() {
  console.log(`Usage: node probe-codex-cli.mjs [options]

Options:
  --auth-mode <codex-cli>
  --timeout-ms <number>
  --json
  --help`);
};

const fail = function fail(message) {
  console.error(message);
  process.exit(2);
};

const redact = function redact(text) {
  return redactOutput(text).replaceAll(
    /[A-Za-z0-9_./-]*(?:auth|token|credential)[A-Za-z0-9_./-]*/giu,
    "[redacted-auth-reference]",
  );
};

const commandExists = function commandExists(command) {
  const result =
    process.platform === "win32"
      ? spawnSync("where", [command], { encoding: "utf-8" })
      : spawnSync("sh", ["-lc", `command -v ${command}`], { encoding: "utf-8" });

  return result.status === 0;
};

const writeDiagnostic = function writeDiagnostic(result) {
  fs.mkdirSync(readinessDir, { recursive: true });

  const diagnostic = [
    `status: ${result.status ?? `signal:${  result.signal}`}`,
    "stdout:",
    redact(result.stdout || ""),
    "stderr:",
    redact(result.stderr || ""),
  ].join("\n");

  fs.writeFileSync(outputPath, diagnostic.slice(0, 8000), "utf-8");
};

const runCodexExec = function runCodexExec(timeout) {
  const prompt = "Return exactly CODEX_READY. Do not inspect files.";

  return spawnSync(
    "codex",
    [
      "exec",
      "--skip-git-repo-check",
      "--color",
      "never",
      "--sandbox",
      "read-only",
      "--output-last-message",
      finalPath,
      prompt,
    ],
    {
      cwd: root,
      encoding: "utf-8",
      timeout,
    },
  );
};

const root = process.cwd();
const readinessDir = path.join(root, ".agents/skillopt-work/_readiness");
const finalPath = path.join(readinessDir, "codex-probe-final.txt");
const outputPath = path.join(readinessDir, "codex-probe-output.txt");















const args = parseArgs(process.argv.slice(2));

fs.mkdirSync(readinessDir, { recursive: true });

fs.rmSync(finalPath, { force: true });

const warnings = [];

if (args.authMode === "codex-cli" && process.env.OPENAI_API_KEY) {
  warnings.push(
    "OPENAI_API_KEY is set while --auth-mode codex-cli was selected; verify the run uses the intended local auth path.",
  );
}

const result = {
  ok: false,
  codex_installed: false,
  codex_version: null,
  final_path: path.relative(root, finalPath).replaceAll("\\", "/"),
  diagnostic_path: path.relative(root, outputPath).replaceAll("\\", "/"),
  warnings,
  error: null,
};

if (commandExists("codex")) {
  result.codex_installed = true;

  const version = spawnSync("codex", ["--version"], {
    cwd: root,
    encoding: "utf-8",
    timeout: 30_000,
  });

  result.codex_version = redact((version.stdout || version.stderr || "").trim());

  const probe = runCodexExec(args.timeout);
  writeDiagnostic(probe);

  const final = fs.existsSync(finalPath) ? fs.readFileSync(finalPath, "utf-8").trim() : "";

  if (probe.status === 0 && final === "CODEX_READY") {
    result.ok = true;
  } else {
    result.error = `Codex probe did not return CODEX_READY; final response was ${JSON.stringify(redact(final))}.`;
  }
} else {
  result.error = "codex executable not found";
}

if (args.json) {
  console.log(JSON.stringify(result, null, 2));
} else {
  console.log(`Codex CLI installed: ${result.codex_installed ? "yes" : "no"}`);

  if (result.codex_version) {console.log(`Codex CLI version: ${result.codex_version}`);}

  console.log(`Probe: ${result.ok ? "pass" : "fail"}`);

  if (result.error) {console.log(`Error: ${result.error}`);}

  if (warnings.length) {console.log(`Warnings: ${warnings.join("; ")}`);}
}

process.exit(result.ok ? 0 : 1);

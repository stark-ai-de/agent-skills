import { truncateDiagnostic } from "./diagnostics.mjs";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { isWindowsPath, WINDOWS_EXECUTABLE_RE } from "./drawio-command-paths.mjs";
import { validatePng } from "./render-png.mjs";
import { validateSvg } from "./render-svg.mjs";
import {
  safeDiagnostic,
  capabilityRedaction,
  commandOutput,
  MAX_COMMAND_OUTPUT_CHARS,
} from "./render-command-diagnostics.mjs";

export const displayCommand = function displayCommand(value) {
  const text = String(value || "");

  if (isWindowsPath(text) || WINDOWS_EXECUTABLE_RE.test(text)) {
    return "<windows-drawio>";
  }

  const name = path.basename(text);

  return /^[A-Za-z0-9._+-]+$/u.test(name) ? name : "<drawio-cli>";
};

export const displayArtifact = function displayArtifact(value) {
  const name = path.basename(String(value || ""));

  return /^[A-Za-z0-9._+-]+$/u.test(name) ? name : "<artifact>";
};

const commandFailure = function commandFailure(drawio, args, result) {
  const stderr = truncateDiagnostic(result.stderr?.trim(), MAX_COMMAND_OUTPUT_CHARS);
  const stdout = truncateDiagnostic(result.stdout?.trim(), MAX_COMMAND_OUTPUT_CHARS);

  return new Error(
    [
      `draw.io export failed: ${displayCommand(drawio)} ${args.map((arg) => displayCommand(arg)).join(" ")}`,
      result.error?.code
        ? `spawn failed (${result.error.code})`
        : safeDiagnostic(result.error?.message),
      stderr,
      stdout,
    ]
      .filter(Boolean)
      .join("\n"),
  );
};

export const runDrawio = function runDrawio(drawio, args, directoryHandles = []) {
  const result = spawnSync(drawio, args, {
    encoding: "utf-8",
    maxBuffer: MAX_COMMAND_OUTPUT_CHARS,
    stdio: ["ignore", "pipe", "pipe", ...directoryHandles],
  });

  if (result.error || result.status !== 0) {
    throw commandFailure(drawio, args, result);
  }

  return result;
};

export const withCommandOutput = function withCommandOutput(error, result) {
  const output = safeDiagnostic(
    [result?.stderr?.trim(), result?.stdout?.trim()].filter(Boolean).join("\n"),
  );

  return new Error([safeDiagnostic(error.message), output].filter(Boolean).join("\n"));
};

const DRAWIO_FORMATS = Object.freeze(["png", "svg", "pdf", "jpg", "xml", "html"]);

const drawioHelp = function drawioHelp(command, env, maxBuffer) {
  if (!command) {
    return { text: "", status: null, diagnostics: ["no draw.io candidate"] };
  }

  const result = spawnSync(command, ["--help"], {
    encoding: "utf-8",
    env,
    timeout: 3000,
    maxBuffer,
  });

  let diagnostics = [];

  if (result.error) {
    diagnostics = [truncateDiagnostic(result.error.message)];
  } else if (result.status !== 0) {
    diagnostics = [`help probe exited ${result.status}`];
  }

  return {
    text: commandOutput(result, MAX_COMMAND_OUTPUT_CHARS, { stdoutFirst: true }),
    status: result.error ? null : result.status,
    diagnostics,
  };
};

const formatCapabilities = function formatCapabilities(helpText, known = true) {
  const text = String(helpText || "").toLowerCase();

  const formats = Object.fromEntries(
    DRAWIO_FORMATS.map((format) => [
      format,
      known ? new RegExp(`\\b${format}\\b`, "u").test(text) : null,
    ]),
  );

  const theme = known ? /(?:--theme|--svg-theme)/u.test(text) : null;
  const pages = known ? /(?:--page-index|--all-pages|--page-range)/u.test(text) : null;

  return {
    formats,
    formatList: DRAWIO_FORMATS.filter((format) => formats[format]),
    theme,
    pageSelection: pages,
    evidence: capabilityRedaction.redactDiagnostic(helpText),
  };
};

const MAX_SMOKE_ARTIFACT_BYTES = 16 * 1024 * 1024;

const validateSmokeArtifact = function validateSmokeArtifact(file, format) {
  let stat;

  try {
    stat = fs.lstatSync(file);
  } catch (error) {
    if (error?.code === "ENOENT") {
      throw new Error(`${format} smoke export created no artifact`, { cause: error });
    }

    throw error;
  }

  const failure = [
    [stat.isSymbolicLink(), "is a symbolic link"],
    [!stat.isFile() || stat.size === 0, "is empty or not a regular file"],
    [stat.size > MAX_SMOKE_ARTIFACT_BYTES, "exceeds the bounded size limit"],
  ].find(([invalid]) => invalid);

  if (failure) {
    throw new Error(`${format} smoke output ${failure[1]}`);
  }

  if (format === "png") {
    validatePng(file);
  } else {
    validateSvg(file);
  }
};

export const drawioCapabilities = Object.freeze({
  drawioHelp,
  formatCapabilities,
  formats: DRAWIO_FORMATS,
  validateSmokeArtifact,
});

import { asciiLower } from "./command-safety-pipelines.mjs";
import { fencedBlocks } from "./markdown-fences.mjs";

const posixPreamble = [
  'case "$codegraph_dir" in',
  '""|"."',
  "exit 1",
  'project_root="<approved-project-root>"',
  'codegraph_bin="$project_root/node_modules/.bin/codegraph"',
  "-x",
];

const windowsPreamble = [
  "IsNullOrWhiteSpace($codegraphDir)",
  '$projectRoot = "<approved-project-root>"',
  '$codegraphBin = Join-Path $projectRoot "node_modules\\.bin\\codegraph.cmd"',
  "Test-Path",
  "$env:CODEGRAPH_DIR = $codegraphDir",
  '$env:CODEGRAPH_TELEMETRY = "0"',
];

const posixOperation =
  /(?:"\$(?:\{codegraph_bin\}|codegraph_bin)"|\$(?:\{codegraph_bin\}|codegraph_bin))\s+(?<operation>init|status)\b/gu;

const windowsOperation = /&\s+\$codegraphbin\s+(?<operation>init|status)\b/gu;

const containsAll = (text, snippets) => snippets.every((snippet) => text.includes(snippet));

const hasPosixGuards = (body, index, operation) =>
  containsAll(body.slice(0, index), posixPreamble) &&
  new RegExp(
    `CODEGRAPH_TELEMETRY=0 CODEGRAPH_DIR="\\$codegraph_dir"[\\s\\S]{0,120}"\\$codegraph_bin" ${operation}`,
    "u",
  ).test(body);

const hasWindowsGuards = (body, index) =>
  containsAll(body.slice(0, index), windowsPreamble) &&
  body.slice(index).includes("$LASTEXITCODE -ne 0");

const operationErrors = (label, body, posix, windows) => {
  const errors = [];

  for (const match of body.matchAll(posixOperation)) {
    const { operation } = match.groups;
    posix.push(operation);

    if (!hasPosixGuards(body, match.index, operation)) {
      errors.push(
        `${label} project-local ${operation} must validate state/shim and pass the exact environment before execution`,
      );
    }
  }

  for (const match of asciiLower(body).matchAll(windowsOperation)) {
    const { operation } = match.groups;
    windows.push(operation);

    if (!hasWindowsGuards(body, match.index)) {
      const shown = body.slice(match.index, match.index + match[0].length).slice(-operation.length);
      errors.push(
        `${label} Windows project-local ${shown} must validate state/shim, set the exact environment, and check exit status`,
      );
    }
  }

  return errors;
};

const hasExactPair = (operations) =>
  operations.length === 2 && operations.includes("init") && operations.includes("status");

export const projectLocalExampleErrors = (path, setup) => {
  const posix = [];
  const windows = [];

  const errors = fencedBlocks(setup).flatMap(({ body }, index) =>
    operationErrors(`${path}: code block ${index + 1}`, body, posix, windows),
  );

  if (!hasExactPair(posix) || !hasExactPair(windows)) {
    errors.push(
      `${path}: expected exactly one guarded init and one guarded status example for both POSIX and Windows`,
    );
  }

  return errors;
};

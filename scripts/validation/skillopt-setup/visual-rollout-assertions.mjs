import path from "node:path";

const validateStdout = function validateStdout(outcome, fail) {
  if (
    !outcome.stdout.includes("[redacted-prompt]") ||
    !outcome.stdout.includes("child-stdout-prefix") ||
    !outcome.stdout.includes("child-stdout-suffix") ||
    outcome.stdout.includes("[output truncated; retained tail]")
  ) {
    fail(`target rollout stdout redaction destroyed retained diagnostics: ${outcome.stdout}`);
  }
};

const validateStderr = function validateStderr(outcome, fail) {
  if (
    !outcome.stderr.includes("[redacted-prompt]") ||
    !outcome.stderr.includes("child-stderr-suffix") ||
    !outcome.stderr.includes("[output truncated; retained tail]") ||
    outcome.stderr.includes("child-stderr-prefix")
  ) {
    fail(`target rollout stderr did not retain the bounded tail: ${outcome.stderr}`);
  }
};

export const validateVisualOutcome = function validateVisualOutcome(
  smoke,
  { promptMarker, smokeStarted, fail },
) {
  if (smoke.status !== 0) {
    fail(
      `visual rollout read-isolation smoke failed: ${smoke.status}\n${smoke.stdout}\n${smoke.stderr}`,
    );
  }

  if (`${smoke.stdout || ""}\n${smoke.stderr || ""}`.includes(promptMarker)) {
    fail("target rollout prompt leaked into subprocess logs");
  }

  if (Date.now() - smokeStarted > 5000) {
    fail("successful visual rollout waited for an inherited helper pipe timeout");
  }

  const parsed = JSON.parse(smoke.stdout);
  const { outcome } = parsed;

  if (outcome.returncode !== 0 || outcome.response.trim() !== "VISUAL_ISOLATION_READY") {
    fail(`visual rollout fake Codex failed: ${JSON.stringify(outcome)}`);
  }

  validateStdout(outcome, fail);
  validateStderr(outcome, fail);

  return parsed;
};

const validateTransport = function validateTransport(parsed, childReport, { promptMarker, fail }) {
  const codexArgs = childReport.args;
  const { outcome } = parsed;

  if (codexArgs.at(-1) !== "-") {
    fail("target rollout Codex invocation did not select stdin with a trailing '-' argument");
  }

  if (codexArgs.some((arg) => arg.includes(promptMarker))) {
    fail("target rollout Codex invocation leaked its prompt into argv");
  }

  if (!childReport.stdin_has_marker || childReport.stdin_bytes <= 128 * 1024) {
    fail(`target rollout Codex stdin did not carry a >128 KiB prompt: ${outcome.stdout}`);
  }

  if (
    childReport.stdin_bytes !== parsed.transport.stdin_bytes ||
    childReport.stdin_sha256 !== parsed.transport.stdin_sha256
  ) {
    fail("target rollout Codex stdin changed or truncated the exact UTF-8 prompt");
  }
};

const validateIsolationFlags = function validateIsolationFlags(codexArgs, fail) {
  for (const expected of [
    "--strict-config",
    'default_permissions="skillopt_visual_rollout"',
    "permissions.skillopt_visual_rollout.network.enabled=false",
    'shell_environment_policy.inherit="none"',
  ]) {
    if (!codexArgs.includes(expected)) {
      fail(`visual rollout missing strict read-isolation argument ${expected}`);
    }
  }
};

const validateChildControls = function validateChildControls(childReport, fail) {
  const codexArgs = childReport.args;

  if (codexArgs.includes("--sandbox") || codexArgs.includes("--search")) {
    fail("visual rollout retained a legacy sandbox or web-search argument");
  }

  if (childReport.environment_keys.includes("SKILLOPT_SENTINEL_SECRET")) {
    fail("visual rollout inherited an unrelated trainer secret into the Codex child");
  }

  const outputIndex = codexArgs.indexOf("--output-last-message");

  if (outputIndex === -1 || !codexArgs[outputIndex + 1]?.endsWith("/.skillopt-control/final.md")) {
    fail("visual rollout did not protect its final-output control path");
  }
};

const validateFilesystemIsolation = function validateFilesystemIsolation(
  childReport,
  { codexPackage, fail },
) {
  const codexArgs = childReport.args;

  const filesystemArg = codexArgs.find((arg) =>
    arg.startsWith("permissions.skillopt_visual_rollout.filesystem="),
  );

  for (const expected of [
    '":minimal"="read"',
    '":workspace_roots"={"."="write",".skillopt-control"="deny"}',
    `${JSON.stringify(path.resolve(codexPackage))}="read"`,
  ]) {
    if (!filesystemArg?.includes(expected)) {
      fail(`visual rollout filesystem profile omitted ${expected}: ${filesystemArg}`);
    }
  }

  validateChildControls(childReport, fail);
};

export const validateVisualChildReport = function validateVisualChildReport(
  parsed,
  childReport,
  context,
) {
  const { stdout, fail } = context;

  validateTransport(parsed, childReport, context);
  validateIsolationFlags(childReport.args, fail);
  validateFilesystemIsolation(childReport, context);

  if (JSON.stringify(parsed.artifact_paths) !== JSON.stringify(["genuine.svg"])) {
    fail(`visual rollout artifact collection followed a symlink: ${stdout}`);
  }
};

import fs from "node:fs";
import path from "node:path";

import { waitForProcessExit } from "./gateway-fixture-wait.mjs";

const validateRequiredIsolation = function validateRequiredIsolation(
  kind,
  report,
  expectedArguments,
  fail,
) {
  for (const expected of expectedArguments) {
    if (!report.args.some((arg) => arg.includes(expected))) {
      fail(`${kind} Codex invocation omitted isolation argument ${expected}`);
    }
  }
};

const validateIsolationArguments = function validateIsolationArguments(
  kind,
  report,
  { promptMarker, fail },
) {
  validateRequiredIsolation(
    kind,
    report,
    [
      "--strict-config",
      "permissions.skillopt_",
      "network.enabled=false",
      'shell_environment_policy.inherit="none"',
    ],
    fail,
  );

  if (report.args.includes("--sandbox")) {
    fail(`${kind} Codex invocation retained a host-readable legacy sandbox`);
  }

  if (report.args.at(-1) !== "-") {
    fail(`${kind} Codex invocation did not select stdin with a trailing '-' argument`);
  }

  if (report.args.some((arg) => arg.includes(promptMarker))) {
    fail(`${kind} Codex invocation leaked its prompt into argv`);
  }
};

const validateInputTransport = function validateInputTransport(
  kind,
  report,
  { expectations, fail },
) {
  if (!report.stdin_has_marker || report.stdin_bytes <= 0) {
    fail(`${kind} Codex invocation did not receive its prompt through stdin`);
  }

  if (
    report.stdin_bytes !== expectations[kind].stdin_bytes ||
    report.stdin_sha256 !== expectations[kind].stdin_sha256
  ) {
    fail(`${kind} Codex stdin changed or truncated the exact UTF-8 prompt`);
  }

  if (kind === "judge" && report.stdin_bytes <= 128 * 1024) {
    fail(`judge Codex stdin regression did not exceed 128 KiB: ${report.stdin_bytes}`);
  }

  if (report.environment_keys.includes("SKILLOPT_SENTINEL_SECRET")) {
    fail(`${kind} Codex invocation inherited an unrelated trainer secret`);
  }
};

export const validateGatewayInvocation = function validateGatewayInvocation(invocation, fail) {
  validateRequiredIsolation(
    "gateway",
    invocation,
    [
      "--strict-config",
      'default_permissions="codex_gateway_text"',
      "permissions.codex_gateway_text.network.enabled=false",
      'shell_environment_policy.inherit="none"',
    ],
    fail,
  );

  const gatewayFilesystem = invocation.args.find((arg) =>
    arg.startsWith("permissions.codex_gateway_text.filesystem="),
  );

  if (
    !gatewayFilesystem?.includes('":minimal"="read"') ||
    !gatewayFilesystem?.includes('":workspace_roots"={"."="deny"}')
  ) {
    fail(`gateway Codex invocation did not deny workspace reads: ${gatewayFilesystem}`);
  }

  if (invocation.args.includes("--sandbox")) {
    fail("gateway Codex invocation retained a host-readable legacy sandbox");
  }

  if (invocation.environment_keys.includes("SKILLOPT_SENTINEL_SECRET")) {
    fail("gateway Codex child inherited an unrelated server secret");
  }
};

export const validateCodexAnalysisReport = async function validateCodexAnalysisReport(
  kind,
  context,
) {
  const { reportDir, fail } = context;
  const report = JSON.parse(fs.readFileSync(path.join(reportDir, `${kind}.json`), "utf-8"));

  validateIsolationArguments(kind, report, context);
  validateInputTransport(kind, report, context);

  if (!(await waitForProcessExit(Number(report.child_pid)))) {
    fail(`${kind} Codex invocation left descendant process ${report.child_pid} alive`);
  }
};

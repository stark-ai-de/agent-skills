import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const schemaName = "probe-output-schema-never-created.json";
const probe = "strict_config_parse_with_invalid_control_before_deliberate_missing_schema_failure";

const createProbe = function createProbe(command, probeRoot) {
  const codexHome = path.join(probeRoot, "codex-home");
  const workspace = path.join(probeRoot, "workspace");
  fs.mkdirSync(codexHome, { mode: 0o700 });
  fs.mkdirSync(workspace, { mode: 0o700 });
  const missingSchema = path.join(workspace, schemaName);

  const env = Object.fromEntries(
    ["PATH", "HOME", "USER", "LOGNAME", "LANG", "LC_ALL", "LC_CTYPE"].flatMap((name) =>
      process.env[name] ? [[name, process.env[name]]] : [],
    ),
  );

  env.CODEX_HOME = codexHome;
  env.NO_COLOR = "1";
  env.TERM = "dumb";

  const baseArgs = [
    "exec",
    "--ignore-user-config",
    "--ignore-rules",
    "--strict-config",
    "--skip-git-repo-check",
    "--ephemeral",
    "--color",
    "never",
    "--cd",
    workspace,
    "--output-schema",
    missingSchema,
  ];

  return (permissionOverrides) =>
    spawnSync(
      command,
      [
        ...baseArgs,
        "-c",
        'default_permissions="skillopt_capability_probe"',
        ...permissionOverrides.flatMap((value) => ["-c", value]),
        "bounded local configuration capability probe",
      ],
      {
        cwd: workspace,
        encoding: "utf-8",
        timeout: 5000,
        env,
        input: "",
      },
    );
};

const probeDiagnostic = function probeDiagnostic(codes, output, sessionStarted, invalidControlRejected) {
  if (codes.includes("ENOENT")) {
    return "command_unavailable";
  }

  if (codes.includes("ETIMEDOUT")) {
    return "probe_timed_out";
  }

  if (/unknown configuration field|strict-config.*not supported/iu.test(output)) {
    return "strict_config_rejected";
  }

  if (sessionStarted) {
    return "probe_crossed_model_boundary";
  }

  return invalidControlRejected ? "unexpected_probe_result" : "strict_config_negative_control_failed";
};

const missingSchemaRejected = function missingSchemaRejected(status, output) {
  return status !== 0 &&
    output.includes("Failed to read output schema file") &&
    output.includes(schemaName);
};

const invalidPermissionsRejected = function invalidPermissionsRejected(status, output) {
  return status !== 0 &&
    /Error loading config\.toml:[\s\S]*invalid type/iu.test(output) &&
    /permissions/iu.test(output) &&
    !output.includes("Failed to read output schema file");
};

const probeOutput = function probeOutput(result) {
  return `${result.stdout || ""}\n${result.stderr || ""}`;
};

const evaluateProbe = function evaluateProbe(command, validResult, invalidControl) {
  const validOutput = probeOutput(validResult);
  const invalidOutput = probeOutput(invalidControl);
  const deliberatePreflightFailure = missingSchemaRejected(validResult.status, validOutput);
  const invalidControlRejected = invalidPermissionsRejected(invalidControl.status, invalidOutput);
  const output = `${validOutput}\n${invalidOutput}`;
  const sessionStarted = /(?:session id:|responses_websocket|Reconnecting\.\.\.)/iu.test(output);
  const supported = deliberatePreflightFailure && invalidControlRejected && !sessionStarted;
  const codes = [validResult.error?.code, invalidControl.error?.code];

  return {
    status: supported ? "supported" : "unsupported",
    command: path.basename(command),
    strict_config: supported,
    permission_config: supported,
    probe,
    negative_control_rejected: invalidControlRejected,
    model_or_network_started: sessionStarted,
    diagnostic: supported ? null : probeDiagnostic(codes, output, sessionStarted, invalidControlRejected),
  };
};

const runProbe = function runProbe(command, probeRoot) {
  const invoke = createProbe(command, probeRoot);

  const validResult = invoke([
    'permissions.skillopt_capability_probe.filesystem={":minimal"="read",":workspace_roots"={"."="write"}}',
    "permissions.skillopt_capability_probe.network.enabled=false",
  ]);

  const invalidControl = invoke([
    "permissions.skillopt_capability_probe.filesystem=7",
    "permissions.skillopt_capability_probe.network.enabled=false",
  ]);

  return evaluateProbe(command, validResult, invalidControl);
};

export const codexPermissionCapability = function codexPermissionCapability(configInfo) {
  const command = configInfo.values.codex_exec_path || "codex";
  let probeRoot = null;

  try {
    probeRoot = fs.mkdtempSync(path.join(os.tmpdir(), "skillopt-codex-capability-"));

    return runProbe(command, probeRoot);
  } catch {
    return {
      status: "unsupported",
      command: path.basename(command),
      strict_config: false,
      permission_config: false,
      probe,
      negative_control_rejected: false,
      model_or_network_started: false,
      diagnostic: "probe_setup_failed",
    };
  } finally {
    if (probeRoot) {
      fs.rmSync(probeRoot, { recursive: true, force: true });
    }
  }
};

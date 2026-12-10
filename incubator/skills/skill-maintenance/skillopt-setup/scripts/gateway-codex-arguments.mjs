import {
  gatewayFilesystemPermissions,
  gatewayShellEnvironment,
} from "./gateway-process-environment.mjs";
import { writeOutputSchema } from "./gateway-response-schema.mjs";

const gatewayPermissionProfile = "codex_gateway_text";

export const buildCodexArgs = function buildCodexArgs(config, invocation, context) {
  const { payload, finalPath, tempDir, GatewayError } = context;

  const args = [
    "exec",
    ...(config.codex.ignore_user_config ? ["--ignore-user-config"] : []),
    ...(config.codex.ignore_rules ? ["--ignore-rules"] : []),
    "--cd",
    invocation.cwd,
    "--strict-config",
    "-c",
    `default_permissions=${JSON.stringify(gatewayPermissionProfile)}`,
    "-c",
    `permissions.${gatewayPermissionProfile}.filesystem=${gatewayFilesystemPermissions(config.codex.binary)}`,
    "-c",
    `permissions.${gatewayPermissionProfile}.network.enabled=false`,
    "-c",
    'shell_environment_policy.inherit="none"',
    "-c",
    `shell_environment_policy.set=${gatewayShellEnvironment(invocation)}`,
    ...(config.codex.skip_git_repo_check ? ["--skip-git-repo-check"] : []),
    "--color",
    "never",
    "--json",
    "--output-last-message",
    finalPath,
    "--model",
    invocation.codexModel,
    "--ephemeral",
  ];

  if (config.codex.approval_policy) {
    args.push("-c", `approval_policy=${JSON.stringify(config.codex.approval_policy)}`);
  }

  if (invocation.reasoningEffort) {
    args.push("-c", `model_reasoning_effort=${JSON.stringify(invocation.reasoningEffort)}`);
  }

  const schemaPath = writeOutputSchema(config, payload, tempDir, GatewayError);

  if (schemaPath) {
    args.push("--output-schema", schemaPath);
  }

  args.push("-");

  return args;
};

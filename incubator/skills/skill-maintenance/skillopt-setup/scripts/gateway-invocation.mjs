import fs from "node:fs";
import path from "node:path";

import { isJsonObject } from "./gateway-config-values.mjs";

const resolveWorkspaceName = function resolveWorkspaceName(
  model,
  requestedWorkspace,
  GatewayError,
) {
  if (!requestedWorkspace) {
    return model.workspace;
  }

  const allowedWorkspaces = new Set([model.workspace, ...(model.allowed_workspaces || [])]);

  if (!allowedWorkspaces.has(requestedWorkspace)) {
    throw new GatewayError(
      400,
      "metadata.codex.workspace is not allowlisted for this model",
      "invalid_workspace",
      "metadata",
    );
  }

  return requestedWorkspace;
};

const resolveSandbox = function resolveSandbox(modelSandbox, requestedSandbox, workspace, context) {
  const { GatewayError, safeSandboxes } = context;
  const sandbox = requestedSandbox || modelSandbox;

  if (!safeSandboxes.has(sandbox)) {
    throw new GatewayError(400, "Unsupported sandbox", "invalid_sandbox", "metadata");
  }

  if (requestedSandbox === "workspace-write" && modelSandbox !== "workspace-write") {
    throw new GatewayError(
      400,
      "metadata.codex.sandbox may not be less restrictive than model default",
      "invalid_sandbox",
      "metadata",
    );
  }

  if (sandbox === "workspace-write" && !workspace.allow_write) {
    throw new GatewayError(
      400,
      "selected workspace does not allow writes",
      "invalid_sandbox",
      "metadata",
    );
  }

  return sandbox;
};

const resolveWorkspaceCwd = function resolveWorkspaceCwd(workspacePath, cwdSubdir, GatewayError) {
  if (!cwdSubdir) {
    return workspacePath;
  }

  if (path.isAbsolute(cwdSubdir)) {
    throw new GatewayError(
      400,
      "cwd_subdir must be relative",
      "invalid_workspace_path",
      "metadata",
    );
  }

  let candidate = null;

  try {
    candidate = fs.realpathSync(path.resolve(workspacePath, cwdSubdir));
  } catch {
    throw new GatewayError(400, "cwd_subdir does not exist", "invalid_workspace_path", "metadata");
  }

  const relative = path.relative(workspacePath, candidate);

  if (relative.startsWith("..") || path.isAbsolute(relative)) {
    throw new GatewayError(
      400,
      "cwd_subdir escapes the workspace",
      "invalid_workspace_path",
      "metadata",
    );
  }

  return candidate;
};

const resolveTimeout = function resolveTimeout(config, timeoutSeconds, GatewayError) {
  const fallback = config.codex.default_timeout_seconds;

  if (timeoutSeconds === undefined) {
    return fallback;
  }

  if (!Number.isInteger(timeoutSeconds) || timeoutSeconds <= 0) {
    throw new GatewayError(
      400,
      "timeout_seconds must be a positive integer",
      "invalid_timeout",
      "metadata",
    );
  }

  return Math.min(timeoutSeconds, config.codex.max_timeout_seconds);
};

const validateInvocationMetadata = function validateInvocationMetadata(metadata, GatewayError) {
  if (metadata && !isJsonObject(metadata)) {
    throw new GatewayError(400, "metadata.codex must be an object", "invalid_metadata", "metadata");
  }

  const allowedMetadata = new Set([
    "workspace",
    "timeout_seconds",
    "sandbox",
    "reasoning_effort",
    "cwd_subdir",
  ]);

  for (const key of Object.keys(metadata)) {
    if (!allowedMetadata.has(key)) {
      throw new GatewayError(
        400,
        `Unsupported metadata.codex option: ${key}`,
        "unsupported_metadata",
        "metadata",
      );
    }
  }
};

export const resolveInvocation = function resolveInvocation(config, payload, context) {
  const { GatewayError } = context;
  const model = config.models[payload.model];
  const metadata = payload.metadata?.codex ?? {};

  validateInvocationMetadata(metadata, GatewayError);

  const workspaceName = resolveWorkspaceName(model, metadata.workspace, GatewayError);
  const workspace = config.workspaces[workspaceName];

  if (!workspace) {
    throw new GatewayError(
      400,
      `Unknown workspace: ${workspaceName}`,
      "invalid_workspace",
      "metadata",
    );
  }

  const sandbox = resolveSandbox(model.sandbox, metadata.sandbox, workspace, context);
  const cwd = resolveWorkspaceCwd(workspace.path, metadata.cwd_subdir, GatewayError);
  const timeoutSeconds = resolveTimeout(config, metadata.timeout_seconds, GatewayError);

  return {
    alias: payload.model,
    codexModel: model.codex_model,
    cwd,
    reasoningEffort: metadata.reasoning_effort || model.reasoning_effort || "",
    sandbox,
    timeoutMs: timeoutSeconds * 1000,
    workspaceName,
  };
};

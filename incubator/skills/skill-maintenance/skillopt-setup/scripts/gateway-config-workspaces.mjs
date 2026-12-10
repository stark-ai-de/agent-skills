import fs from "node:fs";
import path from "node:path";

import { isNonemptyString } from "./gateway-config-values.mjs";

export const normalizeGatewayWorkspaces = function normalizeGatewayWorkspaces(
  config,
  ensureBoolean,
) {
  const normalizedWorkspaces = {};

  for (const [name, workspace] of Object.entries(config.workspaces || {})) {
    const workspacePath = workspace?.path;

    if (!isNonemptyString(workspacePath)) {
      throw new Error(`workspace ${name} must define a path`);
    }

    const resolved = fs.realpathSync(path.resolve(workspacePath));

    const allowWrite = ensureBoolean(
      workspace.allow_write,
      `workspaces.${name}.allow_write`,
      false,
    );

    if (allowWrite) {
      throw new Error(
        `workspaces.${name}.allow_write=true is unsupported without an external OS/container write boundary`,
      );
    }

    normalizedWorkspaces[name] = { path: resolved, allow_write: false };
  }

  config.workspaces = normalizedWorkspaces;
};

const validateModelWorkspaces = function validateModelWorkspaces(name, model, workspaces) {
  if (!isNonemptyString(model.codex_model)) {
    throw new Error(`model ${name} must define codex_model`);
  }

  if (!model.workspace || !Object.hasOwn(workspaces, model.workspace)) {
    throw new Error(
      `model ${name} references unknown workspace ${JSON.stringify(model.workspace)}`,
    );
  }

  if (!Array.isArray(model.allowed_workspaces)) {
    model.allowed_workspaces = [];
  }

  for (const workspaceName of model.allowed_workspaces) {
    if (!Object.hasOwn(workspaces, workspaceName)) {
      throw new Error(
        `model ${name} allowed_workspaces references unknown workspace ${JSON.stringify(workspaceName)}`,
      );
    }
  }
};

const validateModelSandbox = function validateModelSandbox(name, model, workspaces, safeSandboxes) {
  model.sandbox ||= "read-only";

  if (!safeSandboxes.has(model.sandbox)) {
    if (model.sandbox === "workspace-write") {
      throw new Error(`model ${name} uses workspace-write, which the strict gateway rejects`);
    }

    throw new Error(`model ${name} uses unsupported sandbox ${JSON.stringify(model.sandbox)}`);
  }

  if (model.sandbox === "workspace-write" && !workspaces[model.workspace].allow_write) {
    throw new Error(
      `model ${name} uses workspace-write but workspace ${model.workspace} does not allow writes`,
    );
  }

  if (model.profile) {
    throw new Error(`model ${name} profiles are unsupported for the strict gateway`);
  }

  model.profile = "";
};

export const normalizeGatewayModels = function normalizeGatewayModels(config, safeSandboxes) {
  for (const [name, model] of Object.entries(config.models || {})) {
    validateModelWorkspaces(name, model, config.workspaces);
    validateModelSandbox(name, model, config.workspaces, safeSandboxes);
  }
};

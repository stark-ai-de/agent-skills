import path from "node:path";
import { providerRoleConfig } from "./readiness-provider-role.mjs";

const runOpenAiCompatibleEndpointProbe = function runOpenAiCompatibleEndpointProbe(
  spec,
  { skillRoot, commandResult },
) {
  if (!spec.model) {
    return {
      ok: false,
      status: "blocked",
      error: `${spec.role} model pin is missing`,
    };
  }

  const script = path.join(skillRoot, "scripts/probe-openai-compatible-endpoint.mjs");

  const result = commandResult(process.execPath, [script, "--json"], {
    timeout: 70_000,
    env: {
      ...process.env,
      SKILLOPT_OPENAI_BASE_URL: spec.endpoint,
      SKILLOPT_OPENAI_API_KEY: spec.apiKey,
      SKILLOPT_TARGET_MODEL: spec.model,
      OPENAI_BASE_URL: spec.endpoint,
      OPENAI_API_KEY: spec.apiKey,
    },
  });

  if (!result.ok) {
    return {
      ok: false,
      status: "failed",
      error: `${spec.role} chat-completion preflight failed`,
    };
  }

  try {
    const parsed = JSON.parse(result.stdout);

    return {
      ok: parsed.ok === true,
      status: parsed.ok === true ? "passed" : "failed",
      error: parsed.ok === true ? null : `${spec.role} chat-completion preflight failed`,
    };
  } catch {
    return {
      ok: false,
      status: "failed",
      error: `${spec.role} endpoint probe returned invalid JSON`,
    };
  }
};

const roleEndpointProbe = function roleEndpointProbe(spec, required, context) {
  const result = required
    ? runOpenAiCompatibleEndpointProbe(spec, context)
    : { ok: false, status: "not_run", error: null };

  return { role: spec.role, required, ...result };
};

export const providerReadiness = function providerReadiness(args, configInfo, context) {
  if (args.mode === "codex-cli-all") {
    return { configured: true, roles: [], blockers: [], endpoint_probes: [] };
  }

  const requiredRoles = ["optimizer"];

  if (args.mode === "native-provider") {
    requiredRoles.push("target");
  }

  const roles = [];
  const endpointProbes = [];
  const blockers = [];

  for (const role of requiredRoles) {
    const backend =
      role === "optimizer" ? configInfo.values.optimizer_backend : configInfo.values.target_backend;

    const check = providerRoleConfig(role, backend, configInfo, context.commandExists);
    roles.push(check.publicStatus);
    blockers.push(...check.publicStatus.blockers);

    if (!check.endpointProbe) {
      continue;
    }

    const probe = roleEndpointProbe(check.endpointProbe, args.strictTrainingReady, context);

    endpointProbes.push(probe);

    if (probe.required && !probe.ok) {
      blockers.push(probe.error);
    }
  }

  return {
    configured: blockers.length === 0,
    roles,
    blockers: [...new Set(blockers.filter(Boolean))],
    endpoint_probes: endpointProbes,
  };
};

export const providerPresence = function providerPresence() {
  const names = [
    "AZURE_OPENAI_ENDPOINT",
    "AZURE_OPENAI_API_KEY",
    "AZURE_OPENAI_AUTH_MODE",
    "AZURE_OPENAI_MANAGED_IDENTITY_CLIENT_ID",
    "OPTIMIZER_AZURE_OPENAI_ENDPOINT",
    "OPTIMIZER_AZURE_OPENAI_API_KEY",
    "OPTIMIZER_AZURE_OPENAI_AUTH_MODE",
    "OPTIMIZER_AZURE_OPENAI_MANAGED_IDENTITY_CLIENT_ID",
    "AZURE_OPENAI_OPTIMIZER_ENDPOINT",
    "AZURE_OPENAI_OPTIMIZER_API_KEY",
    "AZURE_OPENAI_OPTIMIZER_AUTH_MODE",
    "AZURE_OPENAI_OPTIMIZER_MANAGED_IDENTITY_CLIENT_ID",
    "TARGET_AZURE_OPENAI_ENDPOINT",
    "TARGET_AZURE_OPENAI_API_KEY",
    "TARGET_AZURE_OPENAI_AUTH_MODE",
    "TARGET_AZURE_OPENAI_MANAGED_IDENTITY_CLIENT_ID",
    "AZURE_OPENAI_TARGET_ENDPOINT",
    "AZURE_OPENAI_TARGET_API_KEY",
    "AZURE_OPENAI_TARGET_AUTH_MODE",
    "AZURE_OPENAI_TARGET_MANAGED_IDENTITY_CLIENT_ID",
    "OPENAI_API_KEY",
    "QWEN_CHAT_BASE_URL",
    "QWEN_CHAT_MODEL",
    "QWEN_CHAT_API_KEY",
    "OPTIMIZER_QWEN_CHAT_BASE_URL",
    "OPTIMIZER_QWEN_CHAT_MODEL",
    "OPTIMIZER_QWEN_CHAT_API_KEY",
    "TARGET_QWEN_CHAT_BASE_URL",
    "TARGET_QWEN_CHAT_MODEL",
    "TARGET_QWEN_CHAT_API_KEY",
    "MINIMAX_API_KEY",
    "MINIMAX_BASE_URL",
    "MINIMAX_MODEL",
    "SKILLOPT_OPTIMIZER_MODEL",
    "SKILLOPT_TARGET_MODEL",
    "SKILLOPT_JUDGE_MODEL",
  ];

  return Object.fromEntries(names.map((name) => [name, Boolean(process.env[name])]));
};

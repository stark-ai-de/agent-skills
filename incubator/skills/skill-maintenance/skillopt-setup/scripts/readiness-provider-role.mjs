import { cleanEnv, openAiRole } from "./readiness-provider-azure.mjs";

const qwenRole = function qwenRole(status) {
  const { role, blockers } = status;
  const upper = role.toUpperCase();
  const baseUrl = cleanEnv(`${upper}_QWEN_CHAT_BASE_URL`) || cleanEnv("QWEN_CHAT_BASE_URL");
  const model = cleanEnv(`${upper}_QWEN_CHAT_MODEL`) || cleanEnv("QWEN_CHAT_MODEL");
  const apiKey = cleanEnv(`${upper}_QWEN_CHAT_API_KEY`) || cleanEnv("QWEN_CHAT_API_KEY");

  status.endpoint_present = Boolean(baseUrl);
  status.credential_present = Boolean(apiKey);

  for (const [value, label] of [
    [baseUrl, "base URL"],
    [model, "model"],
    [apiKey, "API key"],
  ]) {
    if (!value) {
      blockers.push(`${role} qwen_chat ${label} is missing`);
    }
  }
};

const minimaxRole = function minimaxRole(status) {
  const { role, blockers } = status;

  status.endpoint_present = Boolean(cleanEnv("MINIMAX_BASE_URL"));
  status.credential_present = Boolean(cleanEnv("MINIMAX_API_KEY"));

  if (role === "optimizer") {
    blockers.push(
      "optimizer minimax_chat is unsupported because installed SkillOpt implements MiniMax for target chat only",
    );
  }

  if (!status.credential_present) {
    blockers.push(`${role} minimax_chat API key is missing`);
  }
};

const otherRole = function otherRole(status) {
  const { role, backend, blockers } = status;

  switch (backend) {
    case "codex_exec": {
      if (role !== "target") {
        blockers.push(`${role} codex_exec is unsupported for provider optimizer work`);
      }

      break;
    }

    case "claude_code_exec": {
      blockers.push(`${role} claude_code_exec is unsupported by the Agent Skills rollout adapter`);
      status.auth_mode = "unsupported_local_cli";
      break;
    }

    case "claude_chat": {
      status.auth_mode = "unsupported_local_cli";
      blockers.push(
        `${role} claude_chat is unsupported because installed SkillOpt routes it through a local Claude CLI without a verified read-isolated execution boundary`,
      );
      break;
    }

    case "qwen_chat": {
      qwenRole(status);
      break;
    }

    case "minimax_chat": {
      minimaxRole(status);
      break;
    }

    default: {
      blockers.push(`${role} provider backend ${backend || "<missing>"} is unsupported`);
    }
  }
};

export const providerRoleConfig = function providerRoleConfig(
  role,
  backend,
  configInfo,
  commandExists,
) {
  const normalizedBackend = String(backend || "openai_chat")
    .trim()
    .toLowerCase();

  const blockers = [];

  const publicStatus = {
    role,
    backend: normalizedBackend,
    configured: false,
    endpoint_present: false,
    credential_present: false,
    auth_mode: null,
    blockers,
  };

  let endpointProbe = null;

  if (normalizedBackend === "openai_chat") {
    endpointProbe = openAiRole(publicStatus, configInfo, commandExists);
  } else {
    otherRole(publicStatus);
  }

  publicStatus.configured = blockers.length === 0;

  return { publicStatus, endpointProbe };
};

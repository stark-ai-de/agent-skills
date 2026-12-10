const OPENAI_COMPATIBLE_AUTH_MODES = new Set(["openai_compatible", "compat", "openai"]);
const TOKENLESS_AZURE_AUTH_MODES = new Set(["azure_cli", "managed_identity"]);

export const cleanEnv = function cleanEnv(name) {
  return String(process.env[name] || "").trim();
};

const azureEnv = function azureEnv(role, name) {
  const upper = role.toUpperCase();
  const alternate = role === "optimizer" ? "OPTIMIZER" : "TARGET";

  return (
    cleanEnv(`${upper}_AZURE_OPENAI_${name}`) ||
    cleanEnv(`AZURE_OPENAI_${alternate}_${name}`) ||
    cleanEnv(`AZURE_OPENAI_${name}`)
  );
};

const roleAzureConfig = function roleAzureConfig(role) {
  return {
    endpoint: azureEnv(role, "ENDPOINT"),
    apiKey: azureEnv(role, "API_KEY"),
    authMode: (azureEnv(role, "AUTH_MODE") || "azure_cli").toLowerCase(),
  };
};

const resolvedModelPin = function resolvedModelPin(role, configInfo) {
  const state = configInfo.modelPins[role];

  if (!state) {
    return "";
  }

  if (state.env) {
    return cleanEnv(state.env);
  }

  return state.status === "pinned" ? state.value : "";
};

const addAuthBlocker = function addAuthBlocker(status, auth, commandExists) {
  const { role, blockers } = status;
  const { apiKeyMode, apiKey, authMode, supportedAuth } = auth;

  if (apiKeyMode && !apiKey) {
    blockers.push(`${role} openai_chat API key is missing`);
  } else if (authMode === "azure_cli" && !commandExists("az")) {
    blockers.push(`${role} openai_chat requires Azure CLI for azure_cli auth`);
  } else if (!supportedAuth) {
    blockers.push(`${role} openai_chat auth mode is unsupported`);
  }
};

export const openAiRole = function openAiRole(status, configInfo, commandExists) {
  const { role, blockers } = status;
  const azure = roleAzureConfig(role);
  const apiKeyMode = ["api_key", "key"].includes(azure.authMode);
  const compatibleMode = OPENAI_COMPATIBLE_AUTH_MODES.has(azure.authMode);

  const supportedAuth =
    apiKeyMode || TOKENLESS_AZURE_AUTH_MODES.has(azure.authMode) || compatibleMode;

  status.endpoint_present = Boolean(azure.endpoint);
  status.credential_present = Boolean(azure.apiKey);
  status.auth_mode = supportedAuth ? azure.authMode : "unsupported";

  if (!azure.endpoint) {
    blockers.push(`${role} openai_chat endpoint is missing`);
  }

  addAuthBlocker(status, { ...azure, apiKeyMode, supportedAuth }, commandExists);

  if (azure.endpoint && compatibleMode) {
    return {
      role,
      endpoint: azure.endpoint,
      apiKey: azure.apiKey,
      model: resolvedModelPin(role, configInfo),
    };
  }

  return null;
};

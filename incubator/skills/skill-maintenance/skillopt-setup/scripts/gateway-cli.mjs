export const printUsage = function printUsage() {
  console.log(`Usage: node codex-local-openai-chat-gateway.mjs [options]

Starts a local OpenAI-compatible Chat Completions subset that invokes codex exec.

Options:
  --config <path>      JSON or limited YAML config file
  --host <host>        Bind host, default CODEX_GATEWAY_HOST or 127.0.0.1
  --port <port>        Bind port, default CODEX_GATEWAY_PORT or 5050
  --api-key <token>    Bearer token. Also supported: CODEX_GATEWAY_API_KEY
                       or CODEX_OPENAI_GATEWAY_KEY
  --auth-disabled      Disable auth for explicit local-only development
  --codex-bin <path>   Codex binary, default CODEX_BIN or codex
  --model <name>       Codex model for the default "codex" alias
  --workspace <path>   Workspace path for the default workspace alias
  --help               Show this help

Key env vars:
  CODEX_GATEWAY_CONFIG, CODEX_GATEWAY_HOST, CODEX_GATEWAY_PORT
  CODEX_GATEWAY_API_KEY, CODEX_OPENAI_GATEWAY_KEY, CODEX_GATEWAY_AUTH=disabled
  CODEX_GATEWAY_REQUEST_LOGGING=1
  CODEX_BIN, CODEX_MODEL, CODEX_GATEWAY_WORKSPACE
`);
};

export const parseArgs = function parseArgs(argv, GatewayError) {
  const args = {};

  const valueAfter = (index, option) => {
    const value = argv[index + 1];

    if (!value || value.startsWith("--")) {
      throw new GatewayError(2, `${option} requires a value`, "invalid_cli_argument");
    }

    return value;
  };

  const valueOptions = new Map([
    ["--config", "config"],
    ["--host", "host"],
    ["--port", "port"],
    ["--api-key", "apiKey"],
    ["--codex-bin", "codexBin"],
    ["--model", "model"],
    ["--workspace", "workspace"],
  ]);

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];

    if (arg === "--help" || arg === "-h") {
      args.help = true;
      continue;
    }

    if (arg === "--auth-disabled") {
      args.authDisabled = true;
      continue;
    }

    const key = valueOptions.get(arg);

    if (!key) {
      throw new GatewayError(2, `Unknown argument: ${arg}`, "invalid_cli_argument");
    }

    const value = valueAfter(index, arg);
    args[key] = key === "port" ? Number(value) : value;
    index += 1;
  }

  return args;
};


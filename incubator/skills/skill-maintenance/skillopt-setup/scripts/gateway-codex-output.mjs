import { stripAnsi } from "./gateway-response-text.mjs";

const appendLimited = function appendLimited(current, chunk, maxBytes) {
  const next = current + chunk;

  if (Buffer.byteLength(next) <= maxBytes) {
    return next;
  }

  return next.slice(Math.max(0, next.length - maxBytes));
};

const readUsage = function readUsage(usage) {
  const promptTokens = Number(usage.input_tokens || 0);
  const completionTokens = Number(usage.output_tokens || 0);

  return {
    prompt_tokens: promptTokens,
    completion_tokens: completionTokens,
    total_tokens: promptTokens + completionTokens,
  };
};

const applyEvent = function applyEvent(event, state) {
  if (event.type === "item.completed" && event.item?.type === "agent_message") {
    state.fallbackText = String(event.item.text || state.fallbackText);
  }

  if (event.type === "turn.completed" && event.usage) {
    state.usage = readUsage(event.usage);
  }
};

const parseEvent = function parseEvent(rawLine, state) {
  const line = stripAnsi(rawLine.trim());

  if (!line.startsWith("{")) {
    return;
  }

  try {
    const event = JSON.parse(line);

    applyEvent(event, state);
  } catch {
    // Unknown or malformed JSON event; ignore for gateway output.
  }
};

const collectStdout = function collectStdout(chunk, state, maxBytes) {
  const text = chunk.toString("utf-8");

  state.stdout = appendLimited(state.stdout, text, maxBytes);
  state.pending += text;
  const lines = state.pending.split(/\r?\n/u);

  state.pending = lines.pop() || "";

  for (const rawLine of lines) {
    parseEvent(rawLine, state);
  }
};

export const createCodexOutputCollector = function createCodexOutputCollector(config) {
  const state = { stdout: "", stderr: "", pending: "", fallbackText: "", usage: null };

  return {
    state,
    appendStdout: (chunk) => collectStdout(chunk, state, config.max_stdout_bytes),
    appendStderr: (chunk) => {
      state.stderr = appendLimited(state.stderr, chunk.toString("utf-8"), config.max_stderr_bytes);
    },
    finish: () => {
      if (state.pending.trim()) {
        parseEvent(state.pending, state);
      }

      state.pending = "";
    },
  };
};

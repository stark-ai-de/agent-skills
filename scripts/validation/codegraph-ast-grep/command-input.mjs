const decodeEscapes = (text) =>
  text
    .replaceAll(/\\[uU](?<hex>[0-9a-fA-F]{4})/gu, (_match, hex) =>
      String.fromCodePoint(Number.parseInt(hex, 16)),
    )
    .replaceAll("\\/", "/");

export const normalizeCommandText = (text, decodeSerializedEscapes) => {
  const normalized = decodeSerializedEscapes ? decodeEscapes(text) : text;

  return normalized
    .replaceAll(/\\\r?\n[ \t]*/gu, " ")
    .replaceAll(/`\r?\n[ \t]*/gu, " ")
    .replaceAll("|&", "|")
    .replaceAll(/\|[ \t]*\r?\n[ \t]*/gu, "| ");
};

const startsWithJson = (text) => {
  if (!text.startsWith("{") && !text.startsWith("[")) {
    return false;
  }

  try {
    JSON.parse(text);

    return true;
  } catch {
    return false;
  }
};

export const looksLikeSerializedConfig = (text) =>
  startsWithJson(text.trim()) ||
  /^\s*["']?(?:command|args|env|mcpServers?|mcp_servers)["']?\s*[:=]/mu.test(text);

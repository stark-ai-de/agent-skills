import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  PINNED_AGENT_PLUGINS_SCHEMA_PATH,
  PINNED_AGENT_PLUGINS_MCP_SCHEMA_PATH,
} from "./release-descriptor-paths.mjs";

const mcpId = "https://agent-plugins.org/schemas/1.0.0/mcp.schema.json";

const validMcpPin = (pin) => {
  const { path: schemaPath, url, sha256, verifiedOn } = pin ?? {};

  return (
    schemaPath === PINNED_AGENT_PLUGINS_MCP_SCHEMA_PATH &&
    url === mcpId &&
    /^[a-f0-9]{64}$/u.test(sha256 ?? "") &&
    /^\d{4}-\d{2}-\d{2}$/u.test(verifiedOn ?? "")
  );
};

export const checkPluginPins = (snapshot, relative, { resolvedRoot, pinnedSchema }, errors) => {
  const fileHash = crypto.createHash("sha256").update(fs.readFileSync(pinnedSchema)).digest("hex");

  if (snapshot.source.checksum.value !== fileHash) {
    errors.push(`[FOUND-001] ${relative} checksum must match ${PINNED_AGENT_PLUGINS_SCHEMA_PATH}`);
  }

  const mcpPin = snapshot.facts.mcpSchema;

  try {
    if (!validMcpPin(mcpPin)) {
      throw new Error("MCP schema provenance pin is missing or invalid");
    }

    const bytes = fs.readFileSync(path.join(resolvedRoot, PINNED_AGENT_PLUGINS_MCP_SCHEMA_PATH));

    if (
      crypto.createHash("sha256").update(bytes).digest("hex") !== mcpPin.sha256 ||
      JSON.parse(bytes).$id !== mcpId
    ) {
      throw new Error("MCP schema checksum or schema ID mismatch");
    }
  } catch (error) {
    errors.push(`[FOUND-001] ${relative}: ${error.message}`);
  }
};

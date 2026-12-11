import fs from "node:fs";
import path from "node:path";

import { isJsonObject } from "./gateway-config-values.mjs";

export const writeOutputSchema = function writeOutputSchema(
  config,
  payload,
  tempDir,
  GatewayError,
) {
  if (payload.response_format?.type !== "json_schema") {
    return null;
  }

  if (!config.features.response_format_json_schema) {
    throw new GatewayError(
      400,
      "json_schema response_format is disabled",
      "unsupported_feature",
      "response_format",
    );
  }

  const schema = payload.response_format.json_schema?.schema;

  if (!isJsonObject(schema)) {
    throw new GatewayError(
      400,
      "response_format.json_schema.schema must be an object",
      "invalid_response_format",
      "response_format",
    );
  }

  const schemaPath = path.join(tempDir, "output-schema.json");

  fs.writeFileSync(schemaPath, JSON.stringify(schema), "utf-8");

  return schemaPath;
};

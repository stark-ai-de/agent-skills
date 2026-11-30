import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const binary = fileURLToPath(new URL("../bin/oxlint", import.meta.resolve("oxlint")));

// Omit --config: this metadata query is also imported by oxlint.config.mjs.
const registered = JSON.parse(
  execFileSync(process.execPath, [binary, "--rules", "--format", "json"], { encoding: "utf-8" }),
);

export const typeRules = new Set(
  registered
    .filter(({ type_aware: typeAware }) => typeAware)
    .map(({ scope, value }) => `${scope}/${value}`),
);

import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { typeAwareFiles, typeAwareRoots } from "./scope.mjs";
import { typeRules } from "./type-rules.mjs";

const binary = fileURLToPath(new URL("../bin/oxlint", import.meta.resolve("oxlint")));

const enabled = (rules) =>
  Object.fromEntries(Object.entries(rules).filter(([rule]) => typeRules.has(rule)));

// Select from the original configs: --print-config does not round-trip rule options.
const typeConfig = (config) => ({
  ...config,
  plugins: ["typescript"],
  jsPlugins: [],
  extends: config.extends?.map(typeConfig),
  rules: enabled(config.rules ?? {}),
  overrides: config.overrides?.map((override) => ({
    ...override,
    plugins: ["typescript"],
    rules: enabled(override.rules ?? {}),
  })),
});

const { default: config } = await import(pathToFileURL(path.resolve("oxlint.config.mjs")).href);

// Native overrides and ignores are relative to the configuration file's directory.
const configPath = path.resolve(`.oxlint-type-aware-${randomUUID()}.mjs`);

writeFileSync(
  configPath,
  `export default ${JSON.stringify({
    ...typeConfig(config),
    // The full lint pass checks directives against all rules applicable to each file.
    options: { ...config.options, reportUnusedDisableDirectives: "allow" },
  })};\n`,
  { flag: "wx", mode: 0o600 },
);

try {
  const result = spawnSync(
    process.execPath,
    [
      binary,
      "--config",
      configPath,
      "--disable-nested-config",
      "--type-aware",
      "--deny-warnings",
      "--",
      ...typeAwareRoots,
      ...typeAwareFiles,
    ],
    { stdio: "inherit" },
  );

  if (result.error) {
    throw result.error;
  }

  process.exitCode = result.status ?? 1;
} finally {
  rmSync(configPath, { force: true });
}

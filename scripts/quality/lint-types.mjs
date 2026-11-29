import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const binary = fileURLToPath(new URL("../bin/oxlint", import.meta.resolve("oxlint")));
const args = ["--config", "oxlint.config.mjs"];

const readOxlint = (...flags) =>
  JSON.parse(execFileSync(process.execPath, [binary, ...args, ...flags], { encoding: "utf-8" }));

const typeRules = new Set(
  readOxlint("--rules", "--format", "json")
    .filter(({ type_aware: typeAware }) => typeAware)
    .map(({ scope, value }) => `${scope}/${value}`),
);

const enabled = (rules) =>
  Object.fromEntries(Object.entries(rules).filter(([rule]) => typeRules.has(rule)));

const config = readOxlint("--print-config");
const directory = mkdtempSync(path.join(tmpdir(), "agent-skills-type-lint-"));
const configPath = path.join(directory, "type-aware.json");

try {
  writeFileSync(
    configPath,
    JSON.stringify({
      ...config,
      plugins: ["typescript"],
      rules: enabled(config.rules),
      overrides: config.overrides.map((override) => ({
        ...override,
        rules: enabled(override.rules ?? {}),
      })),
    }),
  );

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
      "site/src",
      "docs/listing/openai/review-video/src",
    ],
    { stdio: "inherit" },
  );

  if (result.error) {
    throw result.error;
  }

  process.exitCode = result.status ?? 1;
} finally {
  rmSync(directory, { force: true, recursive: true });
}

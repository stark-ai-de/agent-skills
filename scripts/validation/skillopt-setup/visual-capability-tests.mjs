import fs from "node:fs";
import path from "node:path";

import { withPreparedSplit } from "./prepared-split.mjs";
import { providerTestEnv } from "./readiness-command.mjs";

import {
  writeSupportedExecutable,
  writeUnsupportedExecutables,
} from "./visual-capability-executables.mjs";

const evalCase = (name, visual) => `# ${name}

## Should Trigger

Yes.

## Prompt

Prepare ${name}.

## Expected Behavior

- Produce a result.

## Deterministic Assertions

- contains: result
${visual ? "\n## Visual Assertions\n\n- artifact_exists: *.png\n" : ""}`;

const writeFixture = (tempRepo, skillName, writeFile) => {
  writeFile(path.join(tempRepo, "package.json"), "{}\n");
  writeFile(path.join(tempRepo, ".gitignore"), ".agents/\n");
  writeFile(
    path.join(tempRepo, "incubator/skills", skillName, "SKILL.md"),
    `---
name: ${skillName}
description: Temporary visual-capability skill used only by the SkillOpt validator.
---

# Visual Capability Skill
`,
  );
  writeFile(
    path.join(tempRepo, "skill-evals", skillName, "cases/text.md"),
    evalCase("Text", false),
  );
  writeFile(
    path.join(tempRepo, "skill-evals", skillName, "cases/visual.md"),
    evalCase("Visual", true),
  );
};

const createCodexConfigs = ({ tempRepo, skillName, assetRoot, fakeCodex }) => {
  const configPath = path.join(
    tempRepo,
    ".agents/skillopt-work",
    skillName,
    "configs/agent-skills.codex-cli-all.yaml",
  );

  const baseConfig = fs
    .readFileSync(path.join(assetRoot, "config.codex-cli-all.yaml"), "utf-8")
    .replaceAll("<skill>", skillName)
    .replaceAll("<run-name>", "run-001")
    .replaceAll("<run-profile>", "exploratory")
    .replaceAll("codex_exec_path: codex", `codex_exec_path: ${fakeCodex}`);

  const config = (policy, split) =>
    baseConfig
      .replaceAll("<split-dir>", `.agents/skillopt-work/${skillName}/${split}`)
      .replaceAll("<visual-eval-policy>", policy);

  return {
    configPath,
    fullConfig: config("full", "data"),
    textOnlyConfig: config("text-only", "data-text-only"),
  };
};

const checkWithoutPermissionSupport = (inspect, { fullConfig, textOnlyConfig }) => {
  const full = inspect(fullConfig);

  if (
    full?.status !== "unsupported_codex_permission_profile" ||
    full.codexPermissionProfile?.status !== "unsupported"
  ) {
    throw new Error(
      `full visual readiness ignored missing custom permission support: ${JSON.stringify(full)}`,
    );
  }

  const text = inspect(textOnlyConfig);

  if (text?.status !== "unsupported_codex_permission_profile") {
    throw new Error(
      `text-only Codex rollout ignored missing isolation capability: ${JSON.stringify(text)}`,
    );
  }
};

const checkCodex = ({
  tempRepo,
  skillName,
  writeFile,
  runReadinessJson,
  binDir,
  fakeCodex,
  assetRoot,
}) => {
  writeUnsupportedExecutables({ fakeCodex, binDir, writeFile });

  const { configPath, fullConfig, textOnlyConfig } = createCodexConfigs({
    tempRepo,
    skillName,
    assetRoot,
    fakeCodex,
  });

  const testEnv = providerTestEnv({
    PATH: `${binDir}${path.delimiter}${process.env.PATH || ""}`,
  });

  const inspect = (config, env) => {
    writeFile(configPath, config);

    return runReadinessJson(tempRepo, skillName, "codex-cli-all", { env }).parsed
      .visualArtifactReadiness;
  };

  checkWithoutPermissionSupport((config) => inspect(config, testEnv), {
    fullConfig,
    textOnlyConfig,
  });

  writeSupportedExecutable({ fakeCodex, binDir, writeFile });

  const supportedEnv = providerTestEnv({
    PATH: `${binDir}${path.delimiter}/bin${path.delimiter}/usr/bin`,
  });

  const textReady = inspect(textOnlyConfig, supportedEnv);

  if (
    textReady?.status !== "text_only_ready" ||
    textReady.codexPermissionProfile?.status !== "supported"
  ) {
    throw new Error(
      `text-only split did not bypass only the renderer gate: ${JSON.stringify(textReady)}`,
    );
  }

  const fullReady = inspect(fullConfig, supportedEnv);

  if (fullReady?.status !== "missing_drawio_cli") {
    throw new Error(`full visual split did not require a renderer: ${JSON.stringify(fullReady)}`);
  }
};

const checkNative = ({ tempRepo, skillName, writeFile, runReadinessJson, assetRoot }) => {
  const nativeConfigPath = path.join(
    tempRepo,
    ".agents/skillopt-work",
    skillName,
    "configs/agent-skills.native-provider.yaml",
  );

  const nativeBase = fs
    .readFileSync(path.join(assetRoot, "config.native-provider.yaml"), "utf-8")
    .replaceAll("<skill>", skillName)
    .replaceAll("<run-name>", "run-001")
    .replaceAll("<run-profile>", "official-parity");

  writeFile(
    nativeConfigPath,
    nativeBase
      .replaceAll("<split-dir>", `.agents/skillopt-work/${skillName}/data`)
      .replaceAll("<visual-eval-policy>", "full"),
  );

  let visual = runReadinessJson(tempRepo, skillName, "native-provider", { env: providerTestEnv() })
    .parsed.visualArtifactReadiness;

  if (visual?.status !== "unsupported_visual_target_backend") {
    throw new Error(`provider-backed full visual split was not blocked: ${JSON.stringify(visual)}`);
  }

  writeFile(
    nativeConfigPath,
    nativeBase
      .replaceAll("<split-dir>", `.agents/skillopt-work/${skillName}/data-text-only`)
      .replaceAll("<visual-eval-policy>", "text-only"),
  );
  visual = runReadinessJson(tempRepo, skillName, "native-provider", { env: providerTestEnv() })
    .parsed.visualArtifactReadiness;

  if (visual?.status !== "text_only_ready") {
    throw new Error(
      `provider-backed text-only split did not bypass artifact tooling: ${JSON.stringify(visual)}`,
    );
  }
};

export const validateVisualPermissionCapabilityGate = (context) => {
  const skillName = "visual-capability-skill";

  withPreparedSplit(context, {
    prefix: "skillopt-visual-capability-",
    skillName,
    label: "visual capability",
    writeFixture,
    check({ work }) {
      const tempRepo = path.resolve(work, "../../..");
      const binDir = path.join(tempRepo, "bin");
      const fakeCodex = path.join(binDir, "codex-without-permissions");
      const fixture = { ...context, tempRepo, skillName, binDir, fakeCodex };

      checkCodex(fixture);
      checkNative(fixture);
    },
  });
};

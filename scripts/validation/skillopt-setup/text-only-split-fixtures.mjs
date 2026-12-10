import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  writeNonVisualCases,
  writeUpstreamStub,
  writeVisualCase,
} from "./text-only-fixture-data.mjs";

const skillName = "no-visual-skill";

const run = ({ tempRepo, skillRoot }, script, args, options = {}) =>
  spawnSync(
    process.execPath,
    [path.join(skillRoot, "scripts", script), "--skill", skillName, ...args, "--json"],
    {
      cwd: tempRepo,
      encoding: "utf-8",
      timeout: 30_000,
      ...options,
    },
  );

const assertSuccess = (label, result) => {
  if (result.status !== 0) {
    throw new Error(`${label} failed: ${result.status}\n${result.stdout}\n${result.stderr}`);
  }
};

const prepareSplit = (context, label) => {
  const split = run(context, "prepare-skillopt-split.mjs", ["--seed", "42"]);
  assertSuccess(label, split);

  return split;
};

const checkFiles = (split, { tempRepo, assertFile }) => {
  const splitResult = JSON.parse(split.stdout);

  if (splitResult.text_only?.excluded_visual_positive_cases !== 0) {
    throw new Error(
      `non-visual text-only split expected zero excluded visual cases, got ${splitResult.text_only?.excluded_visual_positive_cases}`,
    );
  }

  for (const splitName of ["train", "val", "test"]) {
    assertFile(
      path.join(
        tempRepo,
        ".agents/skillopt-work",
        skillName,
        "data-text-only",
        splitName,
        "items.json",
      ),
    );
  }
};

const checkExplicitTextOnly = (adapter, { tempRepo, skillOptPath, assertIncludes }) => {
  assertSuccess("non-visual text-only adapter smoke", adapter);

  const manifest = JSON.parse(adapter.stdout);

  if (manifest.visualSplit?.effective_policy !== "text-only") {
    throw new Error(
      `expected explicit text-only policy in manifest, got ${manifest.visualSplit?.effective_policy}`,
    );
  }

  if (!manifest.visualSplit?.text_only?.exists) {
    throw new Error("explicit text-only adapter did not find a generated data-text-only split");
  }

  const configText = fs.readFileSync(
    path.join(
      tempRepo,
      ".agents/skillopt-work",
      skillName,
      "configs/agent-skills.hybrid-codex-target.yaml",
    ),
    "utf-8",
  );

  assertIncludes(
    "non-visual text-only generated config",
    configText,
    `.agents/skillopt-work/${skillName}/data-text-only`,
  );
  const patchedConfigText = fs.readFileSync(path.join(skillOptPath, "skillopt/config.py"), "utf-8");

  for (const needle of [
    '"SKILLOPT_OPTIMIZER_MODEL"',
    '"SKILLOPT_TARGET_MODEL"',
    '"SKILLOPT_JUDGE_MODEL"',
    '"SKILLOPT_REFLECTION_MODEL"',
    "def _expand_safe_env_placeholders",
    "cfg = _expand_safe_env_placeholders(cfg)",
  ]) {
    assertIncludes("partial SkillOpt env placeholder patch repair", patchedConfigText, needle);
  }
};

const checkNativeAuto = (nativeAuto, { tempRepo, assertIncludes }) => {
  const nativeManifest = JSON.parse(nativeAuto.stdout);

  if (
    nativeManifest.visualSplit?.effective_policy !== "text-only" ||
    !nativeManifest.visualSplit?.reason?.includes("provider chat targets")
  ) {
    throw new Error(
      `native-provider auto policy selected an artifact split despite drawio availability: ${JSON.stringify(nativeManifest.visualSplit)}`,
    );
  }

  const nativeConfig = fs.readFileSync(
    path.join(
      tempRepo,
      ".agents/skillopt-work",
      skillName,
      "configs/agent-skills.native-provider.yaml",
    ),
    "utf-8",
  );

  assertIncludes(
    "native-provider auto generated config",
    nativeConfig,
    `.agents/skillopt-work/${skillName}/data-text-only`,
  );
};

const prepareAdapter = (context, mode, policy, options = {}) =>
  run(
    context,
    "prepare-local-skillopt-adapter.mjs",
    ["--skillopt", ".agents/tools/SkillOpt", "--mode", mode, "--visual-eval-policy", policy],
    options,
  );

export const validateTextOnlySplitExistsWithoutVisualAssertions = (input) => {
  const tempRepo = fs.mkdtempSync(path.join(os.tmpdir(), "skillopt-text-only-no-visual-"));
  const skillOptPath = path.join(tempRepo, ".agents/tools/SkillOpt");
  const context = { ...input, tempRepo, skillOptPath };

  try {
    writeNonVisualCases(tempRepo, skillName, input.writeFile);

    const split = prepareSplit(context, "non-visual text-only split smoke");
    checkFiles(split, context);
    writeUpstreamStub(skillOptPath, input.writeFile);

    const adapter = prepareAdapter(context, "hybrid-codex-target", "text-only");
    checkExplicitTextOnly(adapter, context);
    writeVisualCase(tempRepo, skillName, input.writeFile);
    prepareSplit(context, "provider auto text-only split preparation");

    const fakeBin = path.join(tempRepo, "fake-bin");
    const drawio = path.join(fakeBin, "drawio");
    input.writeFile(drawio, "#!/bin/sh\nexit 0\n");
    fs.chmodSync(drawio, 0o755);

    const nativeAuto = prepareAdapter(context, "native-provider", "auto", {
      env: { ...process.env, PATH: `${fakeBin}${path.delimiter}${process.env.PATH || ""}` },
    });

    assertSuccess("native-provider auto split smoke", nativeAuto);
    checkNativeAuto(nativeAuto, context);
  } finally {
    fs.rmSync(tempRepo, { recursive: true, force: true });
  }
};

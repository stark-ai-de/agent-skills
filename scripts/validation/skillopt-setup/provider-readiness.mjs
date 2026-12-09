import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { providerTestEnv } from "./readiness-command.mjs";
import { withUnavailableEndpoint } from "./unavailable-endpoint.mjs";

const skillName = "provider-readiness-skill";
const mode = "native-provider";
const roles = ["optimizer", "target"];

const configFor = (assetRoot) =>
  fs
    .readFileSync(path.join(assetRoot, "config.native-provider.yaml"), "utf-8")
    .replaceAll("<skill>", skillName)
    .replaceAll("<run-name>", "run-001")
    .replaceAll("<run-profile>", "official-parity")
    .replaceAll("<split-dir>", `.agents/skillopt-work/${skillName}/data`)
    .replaceAll("<visual-eval-policy>", "text-only");

const initFixture = (tempRepo, writeFile) => {
  writeFile(path.join(tempRepo, "package.json"), "{}\n");
  writeFile(path.join(tempRepo, ".gitignore"), ".agents/\n");
  writeFile(
    path.join(tempRepo, "incubator/skills", skillName, "SKILL.md"),
    `---
name: ${skillName}
description: Temporary provider-readiness skill used only by the SkillOpt validator.
---

# Provider Readiness Skill
`,
  );
  writeFile(path.join(tempRepo, "skill-evals", skillName, "README.md"), "# Eval proof\n");
};

const roleStatus = (parsed, role) =>
  parsed.providerReadiness?.roles?.find((item) => item.role === role);

const assertRejectedRoles = (parsed, expectedBlocker, message) => {
  for (const role of roles) {
    const status = roleStatus(parsed, role);

    if (
      status?.configured !== false ||
      !status.blockers?.some((blocker) => blocker.includes(expectedBlocker))
    ) {
      throw new Error(message.replace("<role>", role));
    }
  }
};

const assertProbeFailure = ({ parsed, result }, endpoint, apiKey) => {
  if (result.status === 0) {
    throw new Error("strict readiness accepted an unreachable OpenAI-compatible endpoint");
  }

  const probes = parsed.providerReadiness?.endpoint_probes ?? [];

  if (probes.length !== 2 || probes.some((probe) => probe.ok || probe.status !== "failed")) {
    throw new Error(
      `strict readiness did not record failed endpoint probes: ${JSON.stringify(probes)}`,
    );
  }

  const publicOutput = `${result.stdout}${result.stderr}`;

  if (publicOutput.includes(apiKey) || publicOutput.includes(endpoint)) {
    throw new Error("strict provider readiness leaked an endpoint or API key in diagnostics");
  }
};

const validateStrictReadiness = async (tempRepo, runReadinessJsonAsync) => {
  const apiKey = "dead-endpoint-key-must-not-leak";

  await withUnavailableEndpoint(async (endpoint) => {
    const strict = await runReadinessJsonAsync({
      tempRepo,
      skillName,
      mode,
      extraArgs: ["--strict-training-ready"],
      env: providerTestEnv({
        AZURE_OPENAI_ENDPOINT: endpoint,
        AZURE_OPENAI_AUTH_MODE: "openai_compatible",
        AZURE_OPENAI_API_KEY: apiKey,
        SKILLOPT_OPTIMIZER_MODEL: "optimizer-test-model",
        SKILLOPT_TARGET_MODEL: "target-test-model",
      }),
    });

    assertProbeFailure(strict, endpoint, apiKey);
  });
};

const validateAlternativeProviders = (readiness, config, writeConfig) => {
  writeConfig(config.replaceAll("openai_chat", "qwen_chat"));

  const qwen = readiness({
    QWEN_CHAT_BASE_URL: "https://example.invalid/v1",
    QWEN_CHAT_MODEL: "qwen-test-model",
  });

  assertRejectedRoles(
    qwen,
    "qwen_chat API key is missing",
    "qwen_chat readiness accepted <role> without its API key",
  );

  writeConfig(config.replaceAll("openai_chat", "claude_chat"));
  const claude = readiness({ ANTHROPIC_API_KEY: "must-not-authorize-local-cli" });
  assertRejectedRoles(
    claude,
    "local Claude CLI",
    "claude_chat readiness exposed an unisolated local CLI for <role>",
  );

  writeConfig(config.replaceAll("openai_chat", "minimax_chat"));

  const minimax = readiness({
    MINIMAX_BASE_URL: "https://api.example.invalid/v1",
    MINIMAX_API_KEY: "minimax-test-key",
  });

  const optimizer = roleStatus(minimax, "optimizer");
  const target = roleStatus(minimax, "target");

  if (
    optimizer?.configured !== false ||
    !optimizer.blockers?.some((blocker) => blocker.includes("target chat only")) ||
    target?.configured !== true
  ) {
    throw new Error("MiniMax readiness did not enforce its target-only backend contract");
  }
};

export const validateProviderSpecificReadiness = async (
  assetRoot,
  { runReadinessJson, runReadinessJsonAsync, writeFile },
) => {
  const tempRepo = fs.mkdtempSync(path.join(os.tmpdir(), "skillopt-provider-readiness-"));

  const configPath = path.join(
    tempRepo,
    ".agents/skillopt-work",
    skillName,
    "configs/agent-skills.native-provider.yaml",
  );

  const writeConfig = (text) => writeFile(configPath, text);

  const readiness = (env) =>
    runReadinessJson(tempRepo, skillName, mode, { env: providerTestEnv(env) }).parsed;

  try {
    initFixture(tempRepo, writeFile);
    const config = configFor(assetRoot);
    writeConfig(config);

    const generic = readiness({ OPENAI_API_KEY: "generic-key-must-not-authorize" });
    assertRejectedRoles(
      generic,
      "openai_chat endpoint is missing",
      "generic OPENAI_API_KEY incorrectly authorized <role> openai_chat readiness",
    );
    await validateStrictReadiness(tempRepo, runReadinessJsonAsync);
    validateAlternativeProviders(readiness, config, writeConfig);

    writeConfig(config.replace("judge_backend: provider", "judge_backend: heuristic"));
    const heuristic = readiness();

    if (!heuristic.proofBlockers?.some((blocker) => blocker.includes("semantic judge_backend"))) {
      throw new Error("official-parity readiness accepted literal-substring heuristic judging");
    }
  } finally {
    fs.rmSync(tempRepo, { recursive: true, force: true });
  }
};

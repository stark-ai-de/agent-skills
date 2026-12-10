import path from "node:path";
import { load } from "js-yaml";
import { commandFixtureErrors, runtimeCommandErrors } from "./command-fixture-checks.mjs";
import { fencedBlocks, fencedCode } from "./markdown-fences.mjs";
import { projectLocalExampleErrors } from "./project-local-examples.mjs";
import { runtimeAllowlistErrors } from "./validator-input-checks.mjs";
import { checkDocumentation } from "./documentation-contract.mjs";
import { starterPromptFindings } from "./starter-prompt-contract.mjs";
import { validateRoutingCapture } from "./validate-routing-capture.mjs";
import { contractContext } from "./contract-validation-context.mjs";
import { historicalContractSummary } from "./historical-contract-suite.mjs";
import { historicalBehaviorSummary } from "./historical-behavior-suite.mjs";
import { scenarioInventory } from "./scenario-lineage-contract.mjs";

const { currentContractCases, currentContractPassed, currentContractFailed } =
  historicalContractSummary;

const { capturedBehaviorCases, capturedBehaviorAssertions } = historicalBehaviorSummary;
const { requiredEvalCases, legacyCaseLineage } = scenarioInventory;

const {
  root,
  skillDir,
  errors,
  fail,
  requireFile,
  requireJson,
  requirePattern,
  forbidPattern,
  requireNear,
} = contractContext;

const runtimePaths = [
  "skills/engineering-workflows/codegraph-ast-grep/SKILL.md",
  "skills/engineering-workflows/codegraph-ast-grep/agents/openai.yaml",
  "skills/engineering-workflows/codegraph-ast-grep/references/setup-and-mcp-config.md",
  "skills/engineering-workflows/codegraph-ast-grep/references/update-and-provenance.md",
  "skills/engineering-workflows/codegraph-ast-grep/references/codegraph-capability-guide.md",
  "skills/engineering-workflows/codegraph-ast-grep/references/usage-playbook.md",
  "skills/engineering-workflows/codegraph-ast-grep/references/ast-grep-rule-recipes.md",
  "skills/engineering-workflows/codegraph-ast-grep/references/extensions-and-escalation.md",
  "skills/engineering-workflows/codegraph-ast-grep/references/troubleshooting.md",
];

const runtimeAssetPaths = [
  "skills/engineering-workflows/codegraph-ast-grep/assets/openai-icon.png",
];

const runtime = new Map(
  runtimePaths.map((relativePath) => [relativePath, requireFile(relativePath)]),
);

const combinedRuntime = [...runtime.values()].join("\n");
const executableSnippets = [...runtime.values()].flatMap((text) => fencedBlocks(text));
const commands = executableSnippets.map((block) => block.body).join("\n");

const [
  skillPath,
  openAiPath,
  setupPath,
  updatePath,
  capabilityPath,
  usagePath,
  astGrepPath,
  extensionPath,
] = runtimePaths;

const skill = runtime.get(skillPath);
const setup = runtime.get(setupPath);
const update = runtime.get(updatePath);
const capability = runtime.get(capabilityPath);
const usage = runtime.get(usagePath);
const astGrep = runtime.get(astGrepPath);
const extensions = runtime.get(extensionPath);
const visualizationPath = usagePath;
const visualization = runtime.get(visualizationPath);

for (const [pattern, reason] of [
  [/current host instructions and callable interfaces/iu, "discover current host capability"],
  [/equivalent chat result/iu, "provide equivalent textual result"],
  [/genuine host-delivered click/iu, "require a host-delivered user action"],
  [/doctor.*non-repairing/iu, "preserve doctor boundary"],
  [/do not retry automatically/iu, "avoid automatic retries"],
  [/complete bounded action as text/iu, "provide action fallback"],
]) {
  requirePattern(visualizationPath, visualization, pattern, reason);
}

const openAi = runtime.get(openAiPath);

requirePattern(skillPath, skill, /version:\s*"0\.4\.0"/u, "metadata.version must be 0.4.0");

const workflowSection = /## Workflow selection(?<body>[\s\S]*?)(?=\n## Inputs to inspect)/u.exec(
  skill,
);

const expectedWorkflows = ["setup", "update", "doctor"];

const listedWorkflows = workflowSection
  ? [...workflowSection.groups.body.matchAll(/^- `(?<name>[^`]+)`:/gmu)].map(
      (match) => match.groups.name,
    )
  : [];

if (JSON.stringify(listedWorkflows) !== JSON.stringify(expectedWorkflows)) {
  fail(`${skillPath}: workflow selection must contain exactly setup, update, and doctor in order`);
}

checkDocumentation(
  {
    skill: [skillPath, skill],
    setup: [setupPath, setup],
    setupCommands: [`${setupPath} command blocks`, fencedCode(setup)],
    update: [updatePath, update],
    updateCode: [updatePath, fencedCode(update)],
    updateCommands: [`${updatePath} command blocks`, fencedCode(update)],
    capability: [capabilityPath, capability],
    usage: [usagePath, usage],
    astGrep: [astGrepPath, astGrep],
    extensions: [extensionPath, extensions],
  },
  {
    requirePattern,
    forbidPattern,
    requireNear,
    projectLocalExampleErrors: (file, text) =>
      errors.push(...projectLocalExampleErrors(file, text)),
  },
);

let openAiMetadata;

try {
  openAiMetadata = load(openAi);
} catch (error) {
  fail(`${openAiPath}: invalid YAML (${error.message})`);
}

for (const finding of starterPromptFindings(openAiMetadata?.interface?.default_prompt)) {
  fail(`${openAiPath}: ${finding}`);
}

const priorPromptPath =
  "skill-evals/codegraph-ast-grep/validator-fixtures/unconditional-starter-prompt.txt";

if (starterPromptFindings(requireFile(priorPromptPath).trim()).length === 0) {
  fail(`${priorPromptPath}: previous unconditional starter prompt must fail validation`);
}

requirePattern(
  openAiPath,
  openAi,
  /products:\s*\n\s+- CODEX/mu,
  "OpenAI metadata must declare Codex routing",
);

requirePattern(
  openAiPath,
  openAi,
  /allow_implicit_invocation:\s*false/mu,
  "OpenAI metadata must keep invocation explicit",
);

forbidPattern(
  openAiPath,
  openAi,
  /^dependencies:/mu,
  "OpenAI metadata must omit dependencies when no external tools are required",
);

forbidPattern(
  openAiPath,
  openAi,
  /Serena|Codemod|Semgrep|OpenRewrite/u,
  "default UI metadata must not imply an optional tool dependency",
);

const commandFixturePath = "skill-evals/codegraph-ast-grep/validator-fixtures/command-safety.json";

errors.push(
  ...runtimeCommandErrors(executableSnippets),
  ...commandFixtureErrors(commandFixturePath, requireJson(commandFixturePath)),
);

forbidPattern(
  "runtime command blocks",
  commands,
  /\bcodegraph_trace\b/u,
  "stale CodeGraph MCP tools must not appear as executable commands",
);

forbidPattern(
  "runtime command blocks",
  commands,
  /\.codegraph\/config\.json/u,
  "invented CodeGraph config paths must not appear in commands",
);

forbidPattern(
  "runtime command blocks",
  commands,
  /ast-grep\s+test[^\n]*(?:\s-U\b|--update-all\b)/u,
  "snapshot update-all must not appear in executable examples",
);

forbidPattern(
  "runtime payload",
  combinedRuntime,
  /Microsoft SkillOpt|SkillOpt run/iu,
  "SkillOpt optimization must remain outside this skill",
);

requirePattern(
  runtimePaths[2],
  runtime.get(runtimePaths[2]),
  /set -euo pipefail[\s\S]*mktemp -d[\s\S]*sha256sum -c -[\s\S]*tar -tzf/u,
  "standalone checksum example must fail closed in a temporary directory",
);

errors.push(...runtimeAllowlistErrors(root, skillDir, [...runtimePaths, ...runtimeAssetPaths]));

for (const marker of [
  "For clear direct intent, state only the selected workflow, rationale",
  "an explicit options request",
  "An options request alone does not authorize execution",
]) {
  if (!skill.includes(marker)) {
    fail(`${skillPath}: missing conditional disclosure contract ${marker}`);
  }
}

if (/Always expose|state all three workflows/iu.test(skill)) {
  fail(`${skillPath}: unconditional menu disclosure conflicts with the active contract`);
}

const rubricPath = "skill-evals/codegraph-ast-grep/rubric.md";
const rubric = requireFile(rubricPath);

requirePattern(
  rubricPath,
  rubric,
  /stable channels once/iu,
  "rubric must grade update-check frequency",
);

requirePattern(
  rubricPath,
  rubric,
  /installer provenance/iu,
  "rubric must grade provenance preservation",
);

requirePattern(
  rubricPath,
  rubric,
  /exact root/iu,
  "rubric must grade doctor project-opening authority",
);

requirePattern(rubricPath, rubric, /installed help/iu, "rubric must grade capability discovery");

requirePattern(rubricPath, rubric, /native LSP/iu, "rubric must grade native LSP fallback");

requirePattern(rubricPath, rubric, /positive and negative/iu, "rubric must grade rule fixtures");

const packagePath = "package.json";
const packageText = requireFile(packagePath);

requirePattern(
  packagePath,
  packageText,
  /"validate:codegraph-ast-grep":\s*"bun --bun scripts\/validation\/codegraph-ast-grep\/validate-contract\.mjs"/u,
  "missing dedicated contract-validation script",
);

requirePattern(
  packagePath,
  packageText,
  /"validate"[^\n]*validate:codegraph-ast-grep/u,
  "pnpm run validate must execute the contract validator",
);

const routingCapture = validateRoutingCapture(root);

errors.push(...routingCapture.errors);

export const validationErrors = [...new Set(errors)].toSorted();
export const validationSummary = `Validated CodeGraph + ast-grep runtime contract, ${routingCapture.passed}/${routingCapture.total} assertions across ${routingCapture.cases} historical v0.3.4 routing captures, ${requiredEvalCases.length} scenario schemas, ${legacyCaseLineage.summary.cases} legacy-case dispositions covering ${legacyCaseLineage.summary.sourceUnits} material units, ${currentContractPassed}/${currentContractPassed + currentContractFailed} assertions across ${currentContractCases} historical hash-bound v0.3.3 local nonbehavioral refresh captures (not current behavioral proof), and ${capturedBehaviorAssertions} assertions across ${capturedBehaviorCases} historical captured v0.2 cases.`;

const entrypoint = process.argv[1] ? path.resolve(process.argv[1]) : "";
const isMain = entrypoint === path.resolve(import.meta.filename);

if (isMain) {
  if (validationErrors.length > 0) {
    console.error("CodeGraph + ast-grep contract validation failed:");

    for (const error of validationErrors) {
      console.error(`- ${error}`);
    }

    process.exit(1);
  }

  console.log(validationSummary);
}

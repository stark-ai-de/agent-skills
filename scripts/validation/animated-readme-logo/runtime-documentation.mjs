import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const readToolingDocuments = ({
  skillMarkdown,
  localToolingReference,
  assetPipelineReference,
  exportRecipeReference,
  outputContractReference,
}) => {
  const skill = readFileSync(skillMarkdown, "utf-8");
  const localTooling = readFileSync(localToolingReference, "utf-8");
  const assetPipeline = readFileSync(assetPipelineReference, "utf-8");
  const exportRecipe = readFileSync(exportRecipeReference, "utf-8");
  const outputContract = readFileSync(outputContractReference, "utf-8");

  assert.match(skill, /required exporter or inspector command is missing/u);
  assert.match(skill, /Keep provider approval and local-tool installation approval as separate/u);
  assert.match(localTooling, /Ask for explicit approval of that exact installation/u);
  assert.match(
    localTooling,
    /Verify executable versions and the requested encoder, muxer, and filter support/u,
  );
  assert.match(localTooling, /agent-browser skills get core/u);
  assert.match(localTooling, /Only when no compatible local browser exists/u);
  assert.match(assetPipeline, /required exporter or inspector command/u);

  return { skill, assetPipeline, exportRecipe, outputContract };
};

const checkInstallationAndWorkflowOrder = ({
  skill,
  assetPipeline,
  exportRecipe,
  outputContract,
}) => {
  assert.match(
    assetPipeline,
    /run the bundled exporter with `--check` before the mutating export/u,
  );
  assert.match(skill, /The exporter modifies only absent declared outputs unless `--replace`/u);
  assert.match(exportRecipe, /trusted executable repository code/u);
  assert.match(exportRecipe, /`--check` is not a sandbox/u);
  assert.match(exportRecipe, /preserves existing outputs when generation fails/u);
  assert.match(
    outputContract,
    /Local-tool approval: pending \| approved \| declined \| not-required/u,
  );
  assert.match(skill, /audit.*create.*transform.*animate/su);
  assert.match(skill, /There is no `auto` workflow and no public export workflow/u);
  const auditStep = skill.indexOf("2. For `audit`");
  const auditReturn = skill.indexOf("Return immediately after the audit report");
  const mutationStep = skill.indexOf("3. For a mutating workflow");
  assert.ok(auditStep !== -1, "audit workflow step is missing");

  return { auditStep, auditReturn, mutationStep };
};

const checkDeliveryDocumentation = ({
  skill,
  assetPipeline,
  outputContract,
  auditStep,
  auditReturn,
  mutationStep,
}) => {
  assert.ok(auditReturn > auditStep, "audit must return after its report");
  assert.ok(mutationStep > auditReturn, "audit return must precede every mutating workflow step");
  assert.match(skill, /<slug>-logo-animation\.mjs/u);
  assert.match(skill, /Selection: <task evidence and rationale>/u);
  assert.match(skill, /Write scope and protected originals: <scope>/u);
  assert.match(
    assetPipeline,
    /Successful `create`, `transform`, and `animate` routes produce all five files/u,
  );
  assert.match(outputContract, /`Motion readiness`/u);
  assert.match(outputContract, /`Animation delivery`/u);
  assert.match(outputContract, /`Selection`/u);
  assert.match(outputContract, /`Write scope and protected originals`/u);
};

const localToolInstallationAndBrowserFallbackContract = ({
  skillMarkdown,
  localToolingReference,
  assetPipelineReference,
  exportRecipeReference,
  outputContractReference,
}) => {
  const { skill, assetPipeline, exportRecipe, outputContract } = readToolingDocuments({
    skillMarkdown,
    localToolingReference,
    assetPipelineReference,
    exportRecipeReference,
    outputContractReference,
  });

  const { auditStep, auditReturn, mutationStep } = checkInstallationAndWorkflowOrder({
    skill,
    assetPipeline,
    exportRecipe,
    outputContract,
  });

  checkDeliveryDocumentation({
    skill,
    assetPipeline,
    outputContract,
    auditStep,
    auditReturn,
    mutationStep,
  });
};

const checkExporterHelp = ({ expectRun, exporterCli }) => {
  expectRun(
    "README logo exporter help",
    process.execPath,
    [exporterCli, "--help"],
    [0, /trusted, repository-owned JavaScript recipe/u],
  );
};

export const checkDocumentation = (context) => {
  context.check("local-tool installation and browser fallback contract", () =>
    localToolInstallationAndBrowserFallbackContract(context),
  );
  checkExporterHelp(context);
};

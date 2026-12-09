import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { checkDocumentation } from "./runtime-documentation.mjs";
import { checkRecovery } from "./transaction-recovery.mjs";
import { checkConcurrentReplacement } from "./transaction-concurrent-replacement.mjs";
import { checkCollisions } from "./transaction-collisions.mjs";
import { checkBackupInode } from "./transaction-backup-inode.mjs";
import { checkInodeWitnesses } from "./transaction-inode-witnesses.mjs";
import { checkBackupVerification } from "./transaction-backup-verification.mjs";
import { checkPathIdentity } from "./transaction-path-identity.mjs";
import { checkAnchoredRename } from "./transaction-anchored-rename.mjs";
import { checkStageCleanup } from "./transaction-stage-cleanup.mjs";
import { prepareExporter } from "./exporter-setup.mjs";
import { checkSvgInputs } from "./exporter-svg-input.mjs";
import { checkXmlContract } from "./exporter-xml-contract.mjs";
import { checkSvgReferences } from "./exporter-svg-references.mjs";
import { checkInputValidation } from "./exporter-input-validation.mjs";
import { checkDiagnostics } from "./exporter-diagnostics.mjs";
import { checkDeterminism } from "./exporter-determinism.mjs";
import { checkRendering } from "./exporter-rendering.mjs";
import { checkQuantization } from "./exporter-quantization.mjs";
import { checkPreservedOutputs } from "./exporter-preserved-outputs.mjs";
import { checkAnchoredDestinations } from "./exporter-anchored-destinations.mjs";
import { checkOutputDirectories } from "./exporter-output-directories.mjs";
import { checkPathBoundary } from "./exporter-path-boundary.mjs";
import { checkFrameValidity } from "./exporter-frame-validity.mjs";
import { checkFormatRecognition } from "./animation-format-recognition.mjs";
import { checkApngFrameOrder } from "./apng-frame-order.mjs";
import { checkEmbeddedContent } from "./animation-embedded-content.mjs";
import { checkAnimationCliBoundary } from "./animation-cli-boundary.mjs";
import { checkValidSvg } from "./svg-valid-input.mjs";
import { checkSvgFindings } from "./svg-finding-limits.mjs";
import { checkSvgEncoding } from "./svg-encoding-and-size.mjs";
import { prepareAudit } from "./audit-setup.mjs";
import { checkAuditPaths } from "./audit-path-boundary.mjs";
import { checkResponsiveImages } from "./audit-responsive-images.mjs";
import { checkAuditMarkup } from "./audit-markdown-and-html.mjs";
import { checkAuditDelivery } from "./audit-delivery.mjs";
import { checkAuditDiagnostics } from "./audit-diagnostics.mjs";
import { checkSnippet } from "./snippet-checks.mjs";

const check = function check(name, assertContract) {
  try {
    assertContract();
    checkCount += 1;
  } catch (error) {
    error.message = `${name}: ${error.message}`;
    throw error;
  }
};

const mappedRegularFileStats = function mappedRegularFileStats(files, file) {
  if (!files.has(file)) {
    const error = new Error("missing fake file");
    error.code = "ENOENT";
    throw error;
  }

  const value = files.get(file);
  const content = value?.content ?? value;

  return {
    dev: 1,
    ino: value?.inode ?? value,
    size: Buffer.byteLength(content),
    isFile: () => true,
    isSymbolicLink: () => false,
  };
};

const mappedRegularFileBytes = function mappedRegularFileBytes(files, file) {
  mappedRegularFileStats(files, file);
  const value = files.get(file);

  return Buffer.from(value?.content ?? value);
};

const run = function run(executable, args, options = {}) {
  const result = spawnSync(executable, args, {
    cwd: options.cwd ?? root,
    encoding: "utf-8",
    env: options.env ?? process.env,
    timeout: 15_000,
  });

  if (result.error) {
    throw result.error;
  }

  return { ...result, output: `${result.stdout || ""}${result.stderr || ""}` };
};

const expectRun = function expectRun(name, executable, args, [status, outputPart]) {
  check(name, () => {
    const result = run(executable, args);
    assert.equal(result.status, status, result.output);

    if (outputPart) {
      assert.match(result.output, outputPart);
    }
  });
};

const fixture = function fixture(name, data) {
  const file = path.join(temp, name);
  writeFileSync(file, data);

  return file;
};

const snippetArgs = function snippetArgs(assetPath) {
  return [
    snippetCli,
    "--fallback",
    assetPath,
    "--alt",
    "Fixture logo",
    "--width",
    "64",
    "--height",
    "64",
    "--mode",
    "static-only",
  ];
};

const isIncompleteRollback = (failure) =>
  failure.code === "OUTPUT_ROLLBACK_INCOMPLETE" && failure.preserveStageDirectories === true;

const root = path.resolve(import.meta.dirname, "../../..");

const publishedSkillRoot = path.join(root, "skills/engineering-workflows/animated-readme-logo");

const skillRoot = [
  publishedSkillRoot,
  path.join(root, "incubator/skills/engineering-workflows/animated-readme-logo"),
].find((candidate) => existsSync(candidate));

if (!skillRoot) {
  throw new Error("animated-readme-logo skill directory was not found");
}

const svgValidator = path.join(skillRoot, "scripts/validate_logo_svg.py");
const animatedCli = path.join(skillRoot, "scripts/inspect-animated-image.mjs");
const exporterCli = path.join(skillRoot, "scripts/export-readme-logo-animation.mjs");

const { removeAnchoredStageDirectory, replaceOutputsAtomically } =
  skillRoot === publishedSkillRoot
    ? await import("../../../skills/engineering-workflows/animated-readme-logo/scripts/lib/transactional-output.mjs")
    : await import("../../../incubator/skills/engineering-workflows/animated-readme-logo/scripts/lib/transactional-output.mjs");

const auditCli = path.join(skillRoot, "scripts/audit-readme-logo-assets.mjs");
const snippetCli = path.join(skillRoot, "scripts/generate-readme-logo-snippet.mjs");
const skillMarkdown = path.join(skillRoot, "SKILL.md");
const localToolingReference = path.join(skillRoot, "references/local-tooling.md");
const assetPipelineReference = path.join(skillRoot, "references/asset-pipeline.md");
const exportRecipeReference = path.join(skillRoot, "references/export-recipe.md");
const outputContractReference = path.join(skillRoot, "references/output-contract.md");
const temp = mkdtempSync(path.join(tmpdir(), "animated-readme-logo-validator-"));
let checkCount = 0;

const context = {
  check,
  mappedRegularFileStats,
  mappedRegularFileBytes,
  run,
  expectRun,
  fixture,
  snippetArgs,
  isIncompleteRollback,
  svgValidator,
  animatedCli,
  exporterCli,
  removeAnchoredStageDirectory,
  replaceOutputsAtomically,
  auditCli,
  skillMarkdown,
  localToolingReference,
  assetPipelineReference,
  exportRecipeReference,
  outputContractReference,
  temp,
};

try {
  checkDocumentation(context);
  checkRecovery(context);
  checkConcurrentReplacement(context);
  checkCollisions(context);
  checkInodeWitnesses(context);
  checkBackupInode(context);
  checkBackupVerification(context);
  checkPathIdentity(context);
  checkAnchoredRename(context);
  checkStageCleanup(context);
  prepareExporter(context);
  checkSvgInputs(context);
  checkXmlContract(context);
  checkSvgReferences(context);
  checkInputValidation(context);
  checkDiagnostics(context);
  checkRendering(context);
  checkDeterminism(context);
  checkQuantization(context);
  checkPreservedOutputs(context);
  checkAnchoredDestinations(context);
  checkOutputDirectories(context);
  checkPathBoundary(context);
  checkFrameValidity(context);
  checkFormatRecognition(context);
  checkApngFrameOrder(context);
  checkEmbeddedContent(context);
  checkAnimationCliBoundary(context);
  checkValidSvg(context);
  checkSvgFindings(context);
  checkSvgEncoding(context);
  prepareAudit(context);
  checkAuditPaths(context);
  checkResponsiveImages(context);
  checkAuditMarkup(context);
  checkAuditDelivery(context);
  checkAuditDiagnostics(context);
  checkSnippet(context);
  console.log(`animated-readme-logo validators: ${checkCount} checks passed`);
} finally {
  rmSync(temp, { recursive: true, force: true });
}

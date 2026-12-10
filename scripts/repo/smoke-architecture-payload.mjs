import { walkFiles } from "../lib/source-walk.mjs";
import fs from "node:fs";
import path from "node:path";
import { PUBLIC_ARCHITECTURE_ADR_IDS } from "../lib/architecture-compass-inventory.mjs";
import { sha256 } from "./smoke-architecture-evidence.mjs";

const legacyReferences = new Set([
  "adoption-workflows.md",
  "backend-runtime-patterns.md",
  "checklists.md",
  "host-collaboration-modes.md",
  "nextjs-request-patterns.md",
  "preferred-stack-profile.md",
  "repository-source-structure.md",
  "rule-extraction-and-conflict-resolution.md",
]);

const checkPublicIds = function checkPublicIds(variantsByStem) {
  const expectedIds = new Set(PUBLIC_ARCHITECTURE_ADR_IDS.map((id) => String(id).padStart(3, "0")));

  const actualIds = new Set(
    [...variantsByStem.keys()].map((stem) => /^ac-adr-(?<id>\d{3})-/u.exec(stem).groups.id),
  );

  const missingIds = [...expectedIds].filter((id) => !actualIds.has(id));
  const unexpectedIds = [...actualIds].filter((id) => !expectedIds.has(id));

  if (missingIds.length > 0 || unexpectedIds.length > 0) {
    throw new Error(
      `Installed architecture-compass payload has the wrong ADR IDs; missing ${missingIds.join(", ") || "none"}; unexpected ${unexpectedIds.join(", ") || "none"}.`,
    );
  }
};

const publicTriplets = function publicTriplets(skillDir, references) {
  const expectedPublicAdrCount = PUBLIC_ARCHITECTURE_ADR_IDS.length;
  const expectedVariantCount = expectedPublicAdrCount * 3;
  const catalog = path.join(skillDir, "references", "adr-catalog.md");

  if (!fs.existsSync(catalog)) {
    throw new Error("Installed architecture-compass payload is missing references/adr-catalog.md.");
  }

  const triplets = references.filter((file) =>
    /^ac-adr-\d{3}-[a-z0-9]+(?:-[a-z0-9]+)*\.(?:short|long|guide)\.md$/u.test(path.basename(file)),
  );

  if (triplets.length !== expectedVariantCount) {
    throw new Error(
      `Installed architecture-compass payload has ${triplets.length} ADR variant(s); expected ${expectedVariantCount}.`,
    );
  }

  const variantsByStem = new Map();

  for (const file of triplets) {
    const match = path
      .basename(file)
      .match(/^(?<stem>ac-adr-\d{3}-.+)\.(?<variant>short|long|guide)\.md$/u);

    const { stem, variant } = match.groups;
    const variants = variantsByStem.get(stem) ?? new Set();
    variants.add(variant);
    variantsByStem.set(stem, variants);
  }

  if (
    variantsByStem.size !== expectedPublicAdrCount ||
    [...variantsByStem.values()].some(
      (variants) => !["short", "long", "guide"].every((variant) => variants.has(variant)),
    )
  ) {
    throw new Error(
      `Installed architecture-compass payload does not contain ${expectedPublicAdrCount} complete public triplets.`,
    );
  }

  checkPublicIds(variantsByStem);

  return variantsByStem;
};

const checkInternalReferences = function checkInternalReferences(skillDir) {
  const internalReferenceRoot = path.join(skillDir, "references", "internal");

  const expectedInternalReferences = [
    "internal-adr-index.md",
    "internal-adr-001-resolve-persistence-surfaces-before-writes.short.md",
    "internal-adr-001-resolve-persistence-surfaces-before-writes.long.md",
    "internal-adr-001-resolve-persistence-surfaces-before-writes.guide.md",
    "internal-adr-002-select-capability-aware-receipt-renderers.short.md",
    "internal-adr-002-select-capability-aware-receipt-renderers.long.md",
    "internal-adr-002-select-capability-aware-receipt-renderers.guide.md",
  ];

  if (!fs.existsSync(internalReferenceRoot) || !fs.statSync(internalReferenceRoot).isDirectory()) {
    throw new Error("Installed architecture-compass payload is missing references/internal/.");
  }

  const missingInternalReferences = expectedInternalReferences.filter(
    (file) => !fs.existsSync(path.join(internalReferenceRoot, file)),
  );

  if (missingInternalReferences.length > 0) {
    throw new Error(
      `Installed architecture-compass payload is missing internal ADR reference(s): ${missingInternalReferences.join(", ")}.`,
    );
  }

  const expectedInternalReferenceSet = new Set(expectedInternalReferences);

  const unexpectedInternalReferences = walkFiles(internalReferenceRoot, () => true)
    .map((file) => path.relative(internalReferenceRoot, file).split(path.sep).join("/"))
    .filter((file) => !expectedInternalReferenceSet.has(file));

  if (unexpectedInternalReferences.length > 0) {
    throw new Error(
      `Installed architecture-compass payload contains unexpected internal ADR reference(s): ${unexpectedInternalReferences.join(", ")}.`,
    );
  }

  const internalTripletReferences = expectedInternalReferences.filter((file) =>
    /\.(?:short|long|guide)\.md$/u.test(file),
  );

  const invalidInternalStatusReferences = internalTripletReferences.filter((file) => {
    const content = fs.readFileSync(path.join(internalReferenceRoot, file), "utf-8");

    return !/^Status:\s*(?:Accepted|Superseded)\s*$/mu.test(content);
  });

  if (invalidInternalStatusReferences.length > 0) {
    throw new Error(
      `Installed architecture-compass payload contains internal ADR reference(s) without an Accepted or Superseded status: ${invalidInternalStatusReferences.join(", ")}.`,
    );
  }
};

const checkRequiredTriplets = function checkRequiredTriplets(variantsByStem) {
  const decisionLineageStem = "ac-adr-044-record-material-decision-lineage-in-non-normative-guides";

  if (!variantsByStem.has(decisionLineageStem)) {
    throw new Error("Installed architecture-compass payload is missing the AC-ADR-044 triplet.");
  }

  const workflowRoutingStem =
    "ac-adr-048-persist-approved-governance-before-planned-architecture-refactors";

  if (!variantsByStem.has(workflowRoutingStem)) {
    throw new Error("Installed architecture-compass payload is missing the AC-ADR-048 triplet.");
  }

  const evidenceRankingStem =
    "ac-adr-046-rank-architecture-evidence-without-expanding-operational-authority";

  if (!variantsByStem.has(evidenceRankingStem)) {
    throw new Error("Installed architecture-compass payload is missing the AC-ADR-046 triplet.");
  }

  const validationRiskStem =
    "ac-adr-049-distinguish-change-risk-from-representative-environment-observation";

  if (!variantsByStem.has(validationRiskStem)) {
    throw new Error("Installed architecture-compass payload is missing the AC-ADR-049 triplet.");
  }
};

const checkRequiredAssets = function checkRequiredAssets(skillDir, references) {
  const legacy = references.find((file) => legacyReferences.has(path.basename(file)));

  if (legacy) {
    throw new Error(
      `Installed architecture-compass payload contains legacy reference ${path.basename(legacy)}.`,
    );
  }

  for (const required of [
    "assets/testing-outcome-receipt-template.md",
    "assets/vitest4-testing-profile.md",
    "assets/adr-template.short.md",
    "assets/adr-template.long.md",
    "assets/adr-template.guide.md",
    "assets/adr-example.short.md",
    "assets/adr-example.long.md",
    "assets/adr-example.guide.md",
  ]) {
    if (!fs.existsSync(path.join(skillDir, required))) {
      throw new Error(`Installed architecture-compass payload is missing ${required}.`);
    }
  }
};

const checkedFiles = function checkedFiles(
  skillDir,
  { legacyEvidenceHashes, decisionLineageHash },
) {
  const files = walkFiles(skillDir, () => true).toSorted();

  const leakedLegacyEvidence = files.find((file) => {
    const parts = path.relative(skillDir, file).split(path.sep);

    return (
      new Set(["legacy-reference-source-lock.json", "legacy-reference-coverage.json"]).has(
        path.basename(file),
      ) ||
      parts.includes("reference-baseline") ||
      legacyReferences.has(path.basename(file)) ||
      legacyEvidenceHashes.has(sha256(file))
    );
  });

  if (leakedLegacyEvidence) {
    throw new Error(
      `Installed architecture-compass payload contains repo-only legacy-reference evidence bytes at ${path.relative(skillDir, leakedLegacyEvidence)}.`,
    );
  }

  const leakedLineageManifest = files.find(
    (file) =>
      path.basename(file) === "decision-lineage.json" || sha256(file) === decisionLineageHash,
  );

  if (leakedLineageManifest) {
    throw new Error(
      `Installed architecture-compass payload contains repo-only decision-lineage bytes at ${path.relative(skillDir, leakedLineageManifest)}.`,
    );
  }

  return files;
};

export const architectureManifest = function architectureManifest(skillDir, evidence) {
  const references = walkFiles(path.join(skillDir, "references"), (file) => file.endsWith(".md"));
  const variants = publicTriplets(skillDir, references);

  checkInternalReferences(skillDir);
  checkRequiredTriplets(variants);
  checkRequiredAssets(skillDir, references);

  const files = checkedFiles(skillDir, evidence);

  return files
    .map((file) => {
      const rel = path.relative(skillDir, file).split(path.sep).join("/");
      const digest = sha256(file);

      return `${rel}:${digest}`;
    })
    .join("\n");
};

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const legacyCommit = "05b11f31ee22e4ed2e68c8d89d8a415affc48fe3";

export const sha256 = function sha256(file) {
  return crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
};

export const walk = function walk(dir, predicate = () => true) {
  if (!fs.existsSync(dir)) {
    return [];
  }

  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    const full = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      files.push(...walk(full, predicate));
    }

    if (entry.isFile() && predicate(full)) {
      files.push(full);
    }
  }

  return files;
};

export const legacyEvidenceHashSet = function legacyEvidenceHashSet(repositoryRoot) {
  const evidenceFiles = [
    path.join(
      repositoryRoot,
      "scripts",
      "validation",
      "architecture-compass",
      "legacy-reference-source-lock.json",
    ),
    path.join(
      repositoryRoot,
      "scripts",
      "validation",
      "architecture-compass",
      "legacy-reference-coverage.json",
    ),
    ...walk(
      path.join(
        repositoryRoot,
        "skill-evals",
        "architecture-compass",
        "reference-baseline",
        legacyCommit,
      ),
      () => true,
    ),
  ];

  if (evidenceFiles.length !== 10 || evidenceFiles.some((file) => !fs.existsSync(file))) {
    throw new Error("Clean-copy legacy-reference evidence is incomplete.");
  }

  return new Set(evidenceFiles.map(sha256));
};

export const repoOnlyDecisionLineageHash = function repoOnlyDecisionLineageHash(repositoryRoot) {
  const file = path.join(
    repositoryRoot,
    "scripts",
    "validation",
    "architecture-compass",
    "decision-lineage.json",
  );

  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
    throw new Error("Clean-copy decision-lineage manifest is missing or not a regular file.");
  }

  return sha256(file);
};

import path from "node:path";
import { expectedCurrentContractCases } from "./expected-capture-cases.mjs";
import { hasUnsafeControlCharacter, isValidIsoDate } from "./evidence-assertions.mjs";
import { hashRuntimeCandidate, sha256, walk } from "./evidence-hashes.mjs";
import { checkHistoricalContractCase } from "./historical-contract-artifacts.mjs";
import { contractContext } from "./contract-validation-context.mjs";

const {
  root,
  fail,
  requireFile,
  requireJson,
  readUtf8Artifact,
  readJsonArtifact,
  validateRepoPath,
  requirePattern,
  behavioralRoot,
} = contractContext;

const currentContractHashRecipe =
  "For each behavioral runtime file in bytewise lexicographic path order, excluding host routing and visual metadata: relative path, NUL, file bytes, NUL; then SHA-256.";

const currentContractRoot = `${behavioralRoot}/current-contract`;
const currentContractManifestPath = `${currentContractRoot}/manifest.json`;
const currentContractManifest = requireJson(currentContractManifestPath);

// The existing capture is historical. Verify its original source bytes instead
// of rebinding old reviewer claims to a changed runtime contract.

const historicalBaselineRoot = "skill-evals/codegraph-ast-grep/behavioral-baseline/v0.3.3";

const historicalRuntimeCandidateHash = hashRuntimeCandidate(
  path.join(root, historicalBaselineRoot, "runtime"),
);

if (
  historicalRuntimeCandidateHash !==
  "991c2cec9b1d5966f7c65ece3d0879eb58ddff50094a4224a6f00c3a6d43f324"
) {
  fail(`${historicalBaselineRoot}: historical runtime bytes drifted from the original capture`);
}

let currentContractCases = 0;
let currentContractPassed = 0;
let currentContractFailed = 0;

if (currentContractManifest) {
  if (
    currentContractManifest.schema_version !== 2 ||
    currentContractManifest.suite_id !== "codegraph-ast-grep-v0.3.3-current-contract-2026-08-26" ||
    currentContractManifest.evidence_mode !== "hash-bound-internal-reviewer-capture" ||
    !isValidIsoDate(currentContractManifest.reviewed_at)
  ) {
    fail(`${currentContractManifestPath}: invalid current-contract identity or evidence mode`);
  }

  if (
    currentContractManifest.candidate?.skill_path !==
      "skills/engineering-workflows/codegraph-ast-grep" ||
    currentContractManifest.candidate?.skill_version !== "0.3.3" ||
    currentContractManifest.candidate?.sha256 !== historicalRuntimeCandidateHash ||
    currentContractManifest.candidate?.hash_recipe !== currentContractHashRecipe
  ) {
    fail(
      `${currentContractManifestPath}: historical capture is not bound to its source baseline ${historicalRuntimeCandidateHash}`,
    );
  }

  const captureProvenancePath = validateRepoPath(
    `${currentContractManifestPath}:capture.provenance_path`,
    currentContractManifest.capture?.provenance_path,
    `${currentContractRoot}${path.sep}`,
  );

  const gradeProvenancePath = validateRepoPath(
    `${currentContractManifestPath}:grading.provenance_path`,
    currentContractManifest.grading?.provenance_path,
    `${currentContractRoot}${path.sep}`,
  );

  if (
    currentContractManifest.capture?.mode !== "local-nonbehavioral-refresh" ||
    captureProvenancePath !== `${currentContractRoot}/capture-provenance.json` ||
    currentContractManifest.grading?.mode !== "independent-collaboration-reviewer" ||
    gradeProvenancePath !== `${currentContractRoot}/grade-provenance.json`
  ) {
    fail(`${currentContractManifestPath}: capture and grading provenance modes are incomplete`);
  }

  const captureProvenanceArtifact = captureProvenancePath
    ? readJsonArtifact(captureProvenancePath)
    : { bytes: Buffer.alloc(0), text: "", value: null };

  const gradeProvenanceArtifact = gradeProvenancePath
    ? readJsonArtifact(gradeProvenancePath)
    : { bytes: Buffer.alloc(0), text: "", value: null };

  const captureProvenance = captureProvenanceArtifact.value;
  const gradeProvenance = gradeProvenanceArtifact.value;

  if (
    currentContractManifest.capture?.sha256 !== sha256(captureProvenanceArtifact.bytes) ||
    currentContractManifest.grading?.sha256 !== sha256(gradeProvenanceArtifact.bytes)
  ) {
    fail(`${currentContractManifestPath}: provenance hashes do not match their artifacts`);
  }

  if (
    captureProvenance?.schema_version !== 1 ||
    captureProvenance?.captured_at !== currentContractManifest.reviewed_at ||
    captureProvenance?.capture_kind !== "local-nonbehavioral-refresh" ||
    captureProvenance?.reviewer_role !== "repository-maintainer-authorized-receipt-refresh" ||
    captureProvenance?.candidate_sha256 !== historicalRuntimeCandidateHash ||
    captureProvenance?.network !== false ||
    captureProvenance?.tools_executed !== false ||
    captureProvenance?.output_normalization !==
      "Captured words and claims are unchanged; only repository Markdown formatting is normalized." ||
    !Array.isArray(captureProvenance?.runtime_files_read) ||
    !Array.isArray(captureProvenance?.limitations) ||
    !captureProvenance.limitations.some((value) => /not an external codex-exec run/iu.test(value))
  ) {
    fail(`${captureProvenancePath}: invalid internal capture provenance or evidence boundary`);
  }

  if (
    gradeProvenance?.schema_version !== 1 ||
    (gradeProvenance?.graded_at !== currentContractManifest.reviewed_at &&
      !(
        currentContractManifest.capture?.mode === "local-nonbehavioral-refresh" &&
        gradeProvenance?.graded_at === "2026-08-10"
      )) ||
    gradeProvenance?.grade_kind !== "independent-collaboration-reviewer" ||
    gradeProvenance?.reviewer_role !== "independent-internal-contract-grader" ||
    gradeProvenance?.cases !== 5 ||
    gradeProvenance?.passed !== 35 ||
    gradeProvenance?.failed !== 0 ||
    gradeProvenance?.network !== false ||
    !/not external model, CI, hosted, or production proof/iu.test(gradeProvenance?.limitation ?? "")
  ) {
    fail(`${gradeProvenancePath}: invalid independent grading provenance or evidence boundary`);
  }

  const manifestCases = currentContractManifest.cases;

  if (
    !Array.isArray(manifestCases) ||
    manifestCases.length !== expectedCurrentContractCases.size ||
    JSON.stringify(manifestCases.map((entry) => entry.id)) !==
      JSON.stringify([...expectedCurrentContractCases.keys()])
  ) {
    fail(`${currentContractManifestPath}: expected the five captured v0.3.3 contract cases`);
  } else {
    const seen = {
      sources: new Set(),
      prompts: new Set(),
      outputs: new Set(),
      gradings: new Set(),
    };

    for (const entry of manifestCases) {
      const counts = checkHistoricalContractCase(
        {
          entry,
          currentContractManifestPath,
          currentContractRoot,
          validateRepoPath,
          seen,
          historicalBaselineRoot,
          readUtf8Artifact,
          readJsonArtifact,
        },
        fail,
      );

      currentContractCases += Number(counts !== null);
      currentContractPassed += counts?.passed ?? 0;
      currentContractFailed += counts?.failed ?? 0;
    }
  }

  if (
    currentContractCases !== 5 ||
    currentContractPassed !== 35 ||
    currentContractFailed !== 0 ||
    currentContractManifest.summary?.cases !== currentContractCases ||
    currentContractManifest.summary?.passed !== currentContractPassed ||
    currentContractManifest.summary?.failed !== currentContractFailed ||
    currentContractManifest.summary?.total !== currentContractPassed + currentContractFailed ||
    !Array.isArray(currentContractManifest.limitations) ||
    !currentContractManifest.limitations.some((value) =>
      /clean-context internal collaboration-reviewer captures, not external codex-exec runs/iu.test(
        value,
      ),
    ) ||
    !currentContractManifest.limitations.some((value) =>
      /not.*live CodeGraph, ast-grep, CI, hosted, or production behavior/iu.test(value),
    )
  ) {
    fail(`${currentContractManifestPath}: current-contract summary or limitations are incomplete`);
  }

  const expectedCurrentContractFiles = new Set([
    `${currentContractRoot}/README.md`,
    currentContractManifestPath,
    `${currentContractRoot}/capture-provenance.json`,
    `${currentContractRoot}/grade-provenance.json`,
    ...[...expectedCurrentContractCases.keys()].flatMap((caseId) => [
      `${currentContractRoot}/${caseId}/prompt.md`,
      `${currentContractRoot}/${caseId}/captured-output.md`,
      `${currentContractRoot}/${caseId}/grading.json`,
    ]),
  ]);

  const actualCurrentContractFiles = new Set(
    walk(path.join(root, currentContractRoot)).map((file) =>
      path.relative(root, file).split(path.sep).join("/"),
    ),
  );

  const missingCurrentContractFiles = [...expectedCurrentContractFiles].filter(
    (file) => !actualCurrentContractFiles.has(file),
  );

  const unexpectedCurrentContractFiles = [...actualCurrentContractFiles].filter(
    (file) => !expectedCurrentContractFiles.has(file),
  );

  if (missingCurrentContractFiles.length > 0 || unexpectedCurrentContractFiles.length > 0) {
    fail(
      `${currentContractRoot}: exact captured artifact set mismatch; missing=${missingCurrentContractFiles.join(", ") || "none"}; unexpected=${unexpectedCurrentContractFiles.join(", ") || "none"}`,
    );
  }

  for (const [artifactPath, text] of [
    [captureProvenancePath, captureProvenanceArtifact.text],
    [gradeProvenancePath, gradeProvenanceArtifact.text],
  ]) {
    if (
      artifactPath &&
      (hasUnsafeControlCharacter(text) ||
        /(?:\/home\/|\/root\/|[A-Za-z]:\\Users\\|internal hostname|customer data|Bearer\s+[A-Za-z0-9._-]+)/iu.test(
          text,
        ))
    ) {
      fail(`${artifactPath}: reviewer provenance is not public-safe`);
    }
  }

  const currentContractReadmePath = `${currentContractRoot}/README.md`;
  const currentContractReadme = requireFile(currentContractReadmePath);
  requirePattern(
    currentContractReadmePath,
    currentContractReadme,
    /internal clean-context collaboration reviewer/iu,
    "current contract must identify the internal capture source",
  );
  requirePattern(
    currentContractReadmePath,
    currentContractReadme,
    /exact runtime hash/iu,
    "current contract must describe runtime-payload binding",
  );
  requirePattern(
    currentContractReadmePath,
    currentContractReadme,
    /not.*external codex-exec.*CI.*hosted.*production/isu,
    "current contract must state the bounded evidence stages",
  );

  const currentContractRunPath =
    "skill-evals/codegraph-ast-grep/runs/2026-08-26-v0.3.3-local-nonbehavioral-refresh.md";

  const currentContractRun = requireFile(currentContractRunPath);

  for (const marker of [
    historicalRuntimeCandidateHash,
    `${currentContractRoot}/capture-provenance.json`,
    `${currentContractRoot}/grade-provenance.json`,
    "35 passed, 0 failed",
  ]) {
    if (!currentContractRun.includes(marker)) {
      fail(`${currentContractRunPath}: missing current capture marker ${marker}`);
    }
  }

  requirePattern(
    currentContractRunPath,
    currentContractRun,
    /Five clean-context internal collaboration-reviewer captures/iu,
    "run record must state the exact capture count and mode",
  );
  requirePattern(
    currentContractRunPath,
    currentContractRun,
    /no network.*no CodeGraph or ast-grep tool/isu,
    "run record must state the execution boundary",
  );
  requirePattern(
    currentContractRunPath,
    currentContractRun,
    /not an external codex-exec run.*CI result.*hosted result.*production proof/isu,
    "run record must not overclaim evidence stages",
  );
}

export const historicalContractSummary = {
  currentContractCases,
  currentContractPassed,
  currentContractFailed,
};

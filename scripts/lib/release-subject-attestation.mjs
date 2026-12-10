import { execFileSync } from "node:child_process";
import fs from "node:fs";

import { isMultiProfileReleaseTag } from "./release-assets.mjs";

export const OPTIONAL_RELEASE_PIPELINE = "scripts/release/optional-plugin-subjects.mjs";

const commandOptions = {
  encoding: "utf-8",
  maxBuffer: 8 * 1024 * 1024,
  stdio: ["ignore", "pipe", "pipe"],
};

const validateSourceRevision = (sourceRevision) => {
  if (!/^[0-9a-f]{40}$/u.test(sourceRevision ?? "")) {
    throw new Error("Release SHA must be a full lowercase 40-hex commit");
  }
};

// Membership proof is a property of the immutable source, never the downloaded
// schema version: otherwise replacing schema 3 with schema 2 would bypass it.
export const requiresReleaseSubjectAttestation = (sourceRevision, cwd = process.cwd()) => {
  validateSourceRevision(sourceRevision);

  const files = execFileSync(
    "git",
    ["ls-tree", "--name-only", `${sourceRevision}^{commit}`, "--", OPTIONAL_RELEASE_PIPELINE],
    { ...commandOptions, cwd },
  ).trim();

  if (files && files !== OPTIONAL_RELEASE_PIPELINE) {
    throw new Error("Unexpected optional release pipeline source identity");
  }

  return files === OPTIONAL_RELEASE_PIPELINE;
};

const validateMembership = (document) => {
  const selected = Object.keys(document.optionalPlugins ?? {});
  const expected = ["openai", "openaiSkillsOnly", "portable", ...selected].toSorted();

  if (
    (document.schemaVersion === 2 && selected.length > 0) ||
    selected.some(
      (key) =>
        !/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/u.test(key) ||
        document.subjects?.[key]?.name !== `${key}-plugin.zip`,
    ) ||
    JSON.stringify(Object.keys(document.subjects ?? {}).toSorted()) !== JSON.stringify(expected)
  ) {
    throw new Error("Attested release subject membership mismatch");
  }
};

const validateMetadataIdentity = (document, sourceRevision, tag) => {
  if (![2, 3].includes(document?.schemaVersion)) {
    throw new Error("Unsupported attested release subject schema");
  }

  const source = document.sourceRevision;

  if (
    !source ||
    document.status !== "pass" ||
    source.commit !== sourceRevision ||
    source.state !== "clean" ||
    document.releaseVersion !== tag.slice(1)
  ) {
    throw new Error("Attested release subject identity mismatch");
  }

  validateMembership(document);
};

const attestationArguments = (file, repository, sourceRevision) => [
  "attestation",
  "verify",
  file,
  "--signer-workflow",
  `${repository}/.github/workflows/publish-release.yml`,
  "--signer-digest",
  sourceRevision,
  "--repo",
  repository,
  "--source-digest",
  sourceRevision,
  "--source-ref",
  "refs/heads/main",
  "--format",
  "json",
];

export const verifyReleaseSubjectAttestation = (
  { file, repository, sourceRevision, tag },
  run = execFileSync,
) => {
  validateSourceRevision(sourceRevision);

  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/u.test(repository ?? "")) {
    throw new Error("Invalid release repository");
  }

  if (!/^v\d+\.\d+\.\d+$/u.test(tag ?? "")) {
    throw new Error("Invalid release tag");
  }

  const bytes = fs.readFileSync(file);
  run("gh", attestationArguments(file, repository, sourceRevision), commandOptions);

  if (!bytes.equals(fs.readFileSync(file))) {
    throw new Error("Release subject changed during attestation verification");
  }

  const document = JSON.parse(bytes.toString("utf-8"));
  validateMetadataIdentity(document, sourceRevision, tag);

  return document;
};

export const attestationFailureKind = (result) => {
  const detail = `${result.stderr ?? ""}\n${result.stdout ?? ""}`;

  // An unattested subject returns 404 before Publish Release creates its proof.
  if (/(?:HTTP\s+404\b|status\s+code\s+404\b|no attestations found)/iu.test(detail)) {
    return "missing";
  }

  if (
    /(?:timed?\s*out|connection|network|rate.?limit|authentication|unauthorized|forbidden|HTTP\s+(?:4(?!04)\d{2}|5\d{2})|API request failed)/iu.test(
      detail,
    )
  ) {
    return "error";
  }

  return "missing";
};

export const verifyPublishAttestations = (
  { repository, releaseSha, tag, subjectPaths, sourceDirectory = process.cwd() },
  commandResult,
) => {
  let status = "valid";

  const attestMetadata =
    isMultiProfileReleaseTag(tag) && requiresReleaseSubjectAttestation(releaseSha, sourceDirectory);

  const subjects = Object.entries(subjectPaths).filter(
    ([name]) => name.endsWith(".zip") || (attestMetadata && name === "release-subject.json"),
  );

  for (const [, file] of subjects) {
    const result = commandResult("gh", attestationArguments(file, repository, releaseSha), {
      allowFailure: true,
    });

    if (result.status !== 0) {
      const failure = attestationFailureKind(result);

      if (failure === "error") {
        return "error";
      }

      status = "missing";
    }
  }

  return status;
};

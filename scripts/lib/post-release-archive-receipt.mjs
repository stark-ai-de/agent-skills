import process from "node:process";
import { isMultiProfileReleaseTag } from "./release-assets.mjs";

const LEGACY_ARCHIVE_SUBJECTS = [
  {
    name: "openai.zip",
    sha256: "OPENAI_SHA",
    bytes: "OPENAI_BYTES",
    publishedSha256: "PUBLISHED_OPENAI_SHA",
  },
  {
    name: "portable.zip",
    sha256: "PORTABLE_SHA",
    bytes: "PORTABLE_BYTES",
    publishedSha256: "PUBLISHED_PORTABLE_SHA",
  },
];

const MULTI_PROFILE_ARCHIVE_SUBJECTS = [
  {
    name: "openai-skills-only.zip",
    sha256: "SKILLS_ONLY_SHA",
    bytes: "SKILLS_ONLY_BYTES",
    publishedSha256: "PUBLISHED_SKILLS_ONLY_SHA",
  },
  {
    name: "openai-tools.zip",
    sha256: "OPENAI_SHA",
    bytes: "OPENAI_BYTES",
    publishedSha256: "PUBLISHED_OPENAI_SHA",
  },
  LEGACY_ARCHIVE_SUBJECTS[1],
];

export const envValue = function envValue(name, fallback = "") {
  const value = process.env[name];

  return value === undefined || value === "" ? fallback : value;
};

const envInteger = function envInteger(name, fallback = 0) {
  const value = Number(/^[+-]?[0-9]+/u.exec(envValue(name).trimStart())?.[0]);

  return Number.isInteger(value) ? value : fallback;
};

const baseReceipt = function baseReceipt(receiptType, status, evidenceClass) {
  return {
    schemaVersion: "1",
    receiptType,
    status,
    evidenceClass,
    generatedAt: envValue("GENERATED_AT", new Date().toISOString()),
  };
};

const archiveArtifacts = function archiveArtifacts(packageStatus, role = "generated") {
  if (!["pass", "not_applicable"].includes(packageStatus)) {
    return [];
  }

  const subjects = isMultiProfileReleaseTag(envValue("RECEIPT_TAG"))
    ? MULTI_PROFILE_ARCHIVE_SUBJECTS
    : LEGACY_ARCHIVE_SUBJECTS;

  const required = subjects.map(({ name, sha256, bytes, publishedSha256 }) => {
    const publishedDigest = envValue(publishedSha256);

    return {
      name,
      role,
      sha256: envValue(sha256),
      bytes: envInteger(bytes),
      ...(publishedDigest && { publishedSha256: publishedDigest }),
    };
  });

  const optional = JSON.parse(envValue("OPTIONAL_PLUGIN_RECEIPTS", "[]"));

  return [...required, ...optional.map((subject) => ({ ...subject, role }))];
};

const archiveSubjects = function archiveSubjects(artifacts) {
  return artifacts.map(({ name, sha256 }) => ({ name, sha256 }));
};

const archiveRelease = function archiveRelease(archiveSubjectsStatus) {
  return {
    tag: envValue("RECEIPT_TAG"),
    sourceCommit: envValue("SOURCE_COMMIT"),
    sourceState: "clean",
    event: envValue("EVENT_NAME"),
    archiveSubjectsStatus,
  };
};

const archiveAttestation = function archiveAttestation(status, artifacts) {
  const attestation = {
    status,
    subjects: status === "verified" ? archiveSubjects(artifacts) : [],
  };

  if (status === "verified") {
    Object.assign(attestation, {
      repository: envValue("REPOSITORY"),
      sourceDigest: envValue("SOURCE_COMMIT"),
      sourceRef: envValue("SOURCE_REF"),
      signerWorkflow: envValue("SIGNER_WORKFLOW"),
      signerDigest: envValue("SIGNER_DIGEST"),
      predicateType: "https://slsa.dev/provenance/v1",
    });
  }

  return attestation;
};

export const archiveReceipt = function archiveReceipt({
  receiptType,
  status,
  evidenceClass,
  packageStatus,
  archiveSubjectsStatus,
  attestationStatus,
  client,
  tests,
  lifecycle: lifecycleValue,
  blockers,
  reason,
  artifactRole = "generated",
  event,
  verifier,
}) {
  const artifacts = archiveArtifacts(packageStatus, artifactRole);

  return {
    ...baseReceipt(receiptType, status, evidenceClass),
    release: {
      ...archiveRelease(archiveSubjectsStatus),
      ...(event && { event }),
    },
    artifacts,
    attestation: archiveAttestation(attestationStatus, artifacts),
    ...(verifier && { verifier }),
    client,
    tests,
    lifecycle: lifecycleValue,
    blockers,
    reason,
  };
};

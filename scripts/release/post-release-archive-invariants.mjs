import { releaseAssetNamesForTag } from "../lib/release-assets.mjs";

const indexByName = (records, label, findings) => {
  const values = new Map();

  for (const record of records) {
    const name = record?.name;

    // This boundary receives JSON values. Boxed strings cannot occur in a parsed receipt.
    if (Object.prototype.toString.call(name) !== "[object String]") {
      continue;
    }

    if (values.has(name)) {
      findings.push(`duplicate ${label}: ${name}`);
    }

    values.set(name, record);
  }

  return values;
};

const checkArchiveAttestation = (attestation, release, findings) => {
  if (attestation.status !== "verified") {
    findings.push("passing archive receipts require verified attestation status");
  }

  if (attestation.sourceDigest !== release.sourceCommit) {
    findings.push("attestation sourceDigest must equal release sourceCommit");
  }

  if (attestation.signerDigest !== release.sourceCommit) {
    findings.push("attestation signerDigest must equal release sourceCommit");
  }

  if (attestation.sourceRef !== "refs/heads/main") {
    findings.push("passing archive receipts require attestation sourceRef refs/heads/main");
  }

  const expectedSignerWorkflow = `${attestation.repository}/.github/workflows/publish-release.yml`;

  if (attestation.signerWorkflow !== expectedSignerWorkflow) {
    findings.push(`passing archive receipts require signerWorkflow ${expectedSignerWorkflow}`);
  }

  if (attestation.predicateType !== "https://slsa.dev/provenance/v1") {
    findings.push("passing archive receipts require the SLSA provenance predicate");
  }
};

const checkPostReleaseVerifier = (verifier, repository, findings) => {
  const expectedVerifierRef = `${repository}/.github/workflows/post-release-evidence.yml@refs/heads/main`;

  if (verifier.workflowRef !== expectedVerifierRef) {
    findings.push(`post-release pass receipts require verifier workflowRef ${expectedVerifierRef}`);
  }

  if (!/^[0-9a-f]{40}$/u.test(verifier.workflowSha ?? "")) {
    findings.push("post-release pass receipts require a full verifier workflowSha");
  }

  if (verifier.protectedDefaultBranch !== true) {
    findings.push("post-release pass receipts require a protected default branch verifier");
  }
};

const checkArchiveHashes = (receiptType, expectedNames, indexes, findings) => {
  const { artifactByName, subjectByName } = indexes;

  for (const name of expectedNames) {
    const artifact = artifactByName.get(name);
    const subject = subjectByName.get(name);

    if (artifact && subject && artifact.sha256 !== subject.sha256) {
      findings.push(`attestation subject hash must match ${name} artifact hash`);
    }

    if (
      receiptType === "post_release_archive" &&
      artifact &&
      artifact.publishedSha256 !== artifact.sha256
    ) {
      findings.push(`publishedSha256 must match ${name} artifact hash`);
    }
  }
};

const checkArchiveInventory = (inventory, expectedNames, findings) => {
  const { artifacts, subjects, artifactByName, subjectByName } = inventory;

  if (
    artifacts.length !== expectedNames.length ||
    expectedNames.some((name) => !artifactByName.has(name))
  ) {
    findings.push(
      expectedNames.length === 2
        ? "archive receipts must contain exactly one openai.zip and one portable.zip artifact"
        : `archive receipts must contain exactly one of each archive: ${expectedNames.join(", ")}`,
    );
  }

  if (
    subjects.length !== expectedNames.length ||
    expectedNames.some((name) => !subjectByName.has(name))
  ) {
    findings.push("archive receipts must contain exactly one attestation subject for each archive");
  }
};

export const checkArchiveReceipt = (receipt, findings) => {
  const attestation = receipt.attestation ?? {};
  const release = receipt.release ?? {};

  const expectedNames = releaseAssetNamesForTag(release.tag, receipt).filter((name) =>
    name.endsWith(".zip"),
  );

  const artifacts = Array.isArray(receipt.artifacts) ? receipt.artifacts : [];
  const subjects = Array.isArray(attestation.subjects) ? attestation.subjects : [];
  const artifactByName = indexByName(artifacts, "archive artifact subject", findings);
  const subjectByName = indexByName(subjects, "attestation subject", findings);

  checkArchiveInventory(
    { artifacts, subjects, artifactByName, subjectByName },
    expectedNames,
    findings,
  );

  checkArchiveAttestation(attestation, release, findings);

  if (receipt.receiptType === "post_release_archive") {
    checkPostReleaseVerifier(receipt.verifier ?? {}, attestation.repository, findings);
  }

  checkArchiveHashes(
    receipt.receiptType,
    expectedNames,
    { artifactByName, subjectByName },
    findings,
  );
};

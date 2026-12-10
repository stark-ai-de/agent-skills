import { checkArchiveReceipt } from "./post-release-archive-invariants.mjs";

const lifecycleCounts = (receipt, findings) => {
  const operationStatuses = Object.values(receipt.lifecycle?.operations ?? {}).map(
    (operation) => operation?.status,
  );

  const statusToCounter = {
    pass: "passed",
    blocked: "blocked",
    not_run: "notRun",
    not_applicable: "notApplicable",
  };

  const derivedCounts = {
    total: operationStatuses.length,
    passed: 0,
    blocked: 0,
    notRun: 0,
    notApplicable: 0,
  };

  for (const status of operationStatuses) {
    const counter = statusToCounter[status];

    if (!counter) {
      findings.push(`manual lifecycle operation status has no counter: ${status ?? "missing"}`);
      continue;
    }

    derivedCounts[counter] += 1;

    if (receipt.status === "pass" && !["pass", "not_applicable"].includes(status)) {
      findings.push("manual pass receipts allow only pass and not_applicable operations");
    }
  }

  return derivedCounts;
};

const checkManualEvidence = (receipt, findings) => {
  const artifacts = Array.isArray(receipt.artifacts) ? receipt.artifacts : [];

  const subjects = Array.isArray(receipt.attestation?.subjects) ? receipt.attestation.subjects : [];

  if (artifacts.length !== 0) {
    findings.push("manual lifecycle receipts must not contain archive artifacts");
  }

  if (subjects.length !== 0) {
    findings.push("manual lifecycle receipts must not contain attestation subjects");
  }
};

const checkManualPass = (receipt, findings) => {
  if (receipt.status !== "pass") {
    return;
  }

  if (receipt.release?.archiveSubjectsStatus !== "not_applicable") {
    findings.push("manual pass receipts require release.archiveSubjectsStatus not_applicable");
  }

  if (receipt.attestation?.status !== "not_applicable") {
    findings.push("manual pass receipts require attestation.status not_applicable");
  }
};

const checkManualReceipt = (receipt, counts, findings) => {
  checkManualEvidence(receipt, findings);
  checkManualPass(receipt, findings);

  const derivedCounts = lifecycleCounts(receipt, findings);

  if (counts) {
    for (const [name, expected] of Object.entries(derivedCounts)) {
      if (counts[name] !== expected) {
        findings.push(`$.tests.counts.${name} must equal lifecycle operations (${expected})`);
      }
    }
  }
};

const checkVerifiedAttestation = (attestation, findings) => {
  if (attestation?.status !== "verified") {
    return;
  }

  if (!Array.isArray(attestation.subjects) || attestation.subjects.length === 0) {
    findings.push("$.attestation.subjects must contain evidence when attestation is verified");
  }

  const required = ["repository", "sourceDigest", "sourceRef", "signerWorkflow", "signerDigest"];

  if (!required.every((key) => attestation[key])) {
    findings.push(
      "verified attestations require repository, sourceDigest, sourceRef, signerWorkflow, and signerDigest",
    );
  }
};

const checkTestCounts = (counts, findings) => {
  if (counts && Object.values(counts).every((value) => Number.isInteger(value))) {
    const sum = counts.passed + counts.blocked + counts.notRun + counts.notApplicable;

    if (counts.total !== sum) {
      findings.push("$.tests.counts total must equal passed + blocked + notRun + notApplicable");
    }
  }
};

const checkPassingReceipt = (receipt, isArchiveReceipt, findings) => {
  if (Array.isArray(receipt.blockers) && receipt.blockers.length > 0) {
    findings.push("$.blockers must be empty when status is pass");
  }

  if (isArchiveReceipt && receipt.release?.archiveSubjectsStatus !== "pass") {
    findings.push("$.release.archiveSubjectsStatus must be pass when status is pass");
  }
};

export const validateReceiptInvariants = (input) => {
  const receipt = input ?? {};
  const { attestation, receiptType, status, tests } = receipt;
  const counts = tests?.counts;
  const findings = [];
  const isArchiveReceipt = ["pre_release_archive", "post_release_archive"].includes(receiptType);

  checkTestCounts(counts, findings);

  if (status === "pass") {
    checkPassingReceipt(receipt, isArchiveReceipt, findings);
  }

  if (receiptType === "manual_client_lifecycle") {
    checkManualReceipt(receipt, counts, findings);
  }

  checkVerifiedAttestation(attestation, findings);

  if (status === "pass" && isArchiveReceipt) {
    checkArchiveReceipt(receipt, findings);
  }

  return findings;
};

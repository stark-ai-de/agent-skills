const lifecycleOperation = (status, reason) => ({ status, reason });

const artifact = (name, sha) => ({
  name,
  role: "publication-subject",
  sha256: sha,
  publishedSha256: sha,
  bytes: 128,
});

const archiveAttestation = ({ sourceCommit, openaiSha, portableSha }) => ({
  status: "verified",
  repository: "stark-ai-de/agent-skills",
  sourceDigest: sourceCommit,
  sourceRef: "refs/heads/main",
  signerWorkflow: "stark-ai-de/agent-skills/.github/workflows/publish-release.yml",
  signerDigest: sourceCommit,
  predicateType: "https://slsa.dev/provenance/v1",
  subjects: [
    { name: "openai.zip", sha256: openaiSha },
    { name: "portable.zip", sha256: portableSha },
  ],
});

export const archiveReceipt = () => {
  const openaiSha = "a".repeat(64);
  const portableSha = "b".repeat(64);
  const sourceCommit = "c".repeat(40);

  return {
    schemaVersion: "1",
    receiptType: "post_release_archive",
    status: "pass",
    evidenceClass: "repo-verified",
    generatedAt: "2026-08-20T00:00:00Z",
    release: {
      tag: "v0.20.1",
      sourceCommit,
      sourceState: "clean",
      event: "workflow_dispatch",
      archiveSubjectsStatus: "pass",
    },
    artifacts: [artifact("openai.zip", openaiSha), artifact("portable.zip", portableSha)],
    attestation: archiveAttestation({ sourceCommit, openaiSha, portableSha }),
    verifier: {
      workflowRef:
        "stark-ai-de/agent-skills/.github/workflows/post-release-evidence.yml@refs/heads/main",
      workflowSha: "d".repeat(40),
      protectedDefaultBranch: true,
    },
    client: { name: "GitHub Actions", surface: "post-release-verifier" },
    tests: {
      ids: ["POST-RELEASE-PACKAGE", "POST-RELEASE-RELEASE-SUBJECTS", "POST-RELEASE-ATTESTATION"],
      commandFamily: "gh_attestation_verify",
      counts: { total: 3, passed: 3, blocked: 0, notRun: 0, notApplicable: 0 },
    },
    lifecycle: {
      operations: {
        add: lifecycleOperation("not_applicable", "not_a_client_lifecycle_receipt"),
        enable: lifecycleOperation("not_applicable", "not_a_client_lifecycle_receipt"),
        disable: lifecycleOperation("not_applicable", "not_a_client_lifecycle_receipt"),
        update: lifecycleOperation("not_applicable", "not_a_client_lifecycle_receipt"),
        remove: lifecycleOperation("not_applicable", "not_a_client_lifecycle_receipt"),
      },
    },
    blockers: [],
    reason: "tag_bound_archives_and_attestations_verified",
  };
};

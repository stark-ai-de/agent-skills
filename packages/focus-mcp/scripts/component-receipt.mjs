import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";

const repository = "stark-ai-de/agent-skills";
const workflow = `${repository}/.github/workflows/deploy-focus-mcp.yml`;

export const readAttestedReceipt = (file, kind) => {
  const receipt = JSON.parse(readFileSync(file, "utf-8"));
  assert.equal(receipt.kind, kind, "Unexpected Focus receipt kind");
  let ref;
  let revision;

  if (kind === "deployment") {
    assert.match(receipt.serviceVersion, /^\d+\.\d+\.\d+$/u);
    revision = receipt.sourceRevision;
    ref = `refs/tags/focus-mcp-v${receipt.serviceVersion}`;
  } else {
    assert.equal(kind, "rollback");
    revision = receipt.workflowRevision;
    ref = "refs/heads/main";
  }

  assert.match(revision, /^[a-f0-9]{40}$/u);
  execFileSync(
    "gh",
    [
      "attestation",
      "verify",
      path.resolve(file),
      "--repo",
      repository,
      "--signer-workflow",
      workflow,
      "--signer-digest",
      revision,
      "--source-digest",
      revision,
      "--source-ref",
      ref,
      "--deny-self-hosted-runners",
    ],
    { stdio: ["ignore", "ignore", "inherit"] },
  );

  return receipt;
};

// Native host observations and rollback checks refer to the same deployment at the public endpoint.
export const componentIdentity = ({
  endpoint,
  deploymentId,
  sourceRevision,
  serviceDigest,
  resourceUri,
  resourceDigest,
}) => ({ endpoint, deploymentId, sourceRevision, serviceDigest, resourceUri, resourceDigest });

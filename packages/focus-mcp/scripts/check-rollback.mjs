import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { componentIdentity, readAttestedReceipt } from "./component-receipt.mjs";
import { qualifyEndpoint } from "./qualify-endpoint.mjs";
import { protectedVercelRequest } from "./protected-vercel-request.mjs";

const options = Object.fromEntries(
  ["receipt", "endpoint", "observation", "candidate", "zipSha256", "output"].map((key) => [
    key,
    { type: "string" },
  ]),
);

const { values } = parseArgs({ options: { ...options, protected: { type: "boolean" } } });
const expected = readAttestedReceipt(values.receipt, "deployment");
const endpoint = values.endpoint ?? expected.endpoint;

assert.ok(
  [expected.endpoint, `${expected.deploymentUrl}/mcp`].includes(endpoint),
  "Unknown rollback endpoint",
);

const request = values.protected ? protectedVercelRequest(expected.deploymentUrl) : fetch;
const observed = await qualifyEndpoint(endpoint, expected, request);

// An immutable deployment URL and its public alias must serve the same signed component.
assert.deepEqual(
  { ...observed, endpoint: expected.endpoint, observedAt: expected.observedAt },
  expected,
  "Deployed component differs from its qualification",
);

const write = (file, record) =>
  writeFile(file, `${JSON.stringify(record, null, 2)}\n`, { flag: "wx" });

if (values.observation) {
  await write(values.observation, observed);
}

if (values.output) {
  const candidate = JSON.parse(await readFile(values.candidate, "utf-8"));
  assert.equal(candidate.endpoint, expected.endpoint);
  assert.equal(observed.endpoint, expected.endpoint);
  assert.notEqual(
    candidate.deploymentId,
    observed.deploymentId,
    "Rollback must change the active deployment",
  );
  assert.match(values.zipSha256, /^[a-f0-9]{64}$/u);
  await write(values.output, {
    kind: "rollback",
    workflowRevision: process.env.GITHUB_SHA,
    zipSha256: values.zipSha256,
    candidate: componentIdentity(candidate),
    target: componentIdentity(observed),
    observedAt: observed.observedAt,
  });
}

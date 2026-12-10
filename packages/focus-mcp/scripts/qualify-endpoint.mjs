import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { observeEndpoint } from "./endpoint-observation.mjs";
import { protectedVercelRequest } from "./protected-vercel-request.mjs";

export const qualifyEndpoint = async (endpoint, expected, request = fetch) => {
  assert.match(
    expected.serviceDigest,
    /^sha256:[a-f0-9]{64}$/u,
    "Focus qualification requires the attested service digest",
  );

  return { kind: "deployment", ...(await observeEndpoint(endpoint, expected, request)) };
};

export const observeGitDeployment = async (endpoint, expected, request = fetch) => {
  const observation = await observeEndpoint(endpoint, expected, request);
  Reflect.deleteProperty(observation, "serviceDigest");

  return { kind: "git-deployment-observation", ...observation };
};

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const options = Object.fromEntries(
    ["endpoint", "deploymentUrl", "deploymentId", "serviceDigest", "sourceRevision", "output"].map(
      (key) => [key, { type: "string" }],
    ),
  );

  const { values } = parseArgs({
    options: {
      ...options,
      protected: { type: "boolean" },
      "git-observation": { type: "boolean" },
    },
  });

  const request = values.protected ? protectedVercelRequest(values.deploymentUrl) : fetch;
  const observe = values["git-observation"] ? observeGitDeployment : qualifyEndpoint;
  const receipt = await observe(values.endpoint, values, request);
  await writeFile(values.output, `${JSON.stringify(receipt, null, 2)}\n`, { flag: "wx" });
}

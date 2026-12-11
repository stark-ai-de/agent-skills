import fs from "node:fs";
import path from "node:path";
import { missingReleasePleaseLifecycleLabels } from "../lib/release-validation-runs.mjs";
import { validateReleaseEnvironment } from "./check-release-environment.mjs";

const checkEnvironment = (repository, ghJson) => {
  const environmentErrors = validateReleaseEnvironment(
    ghJson(["api", `repos/${repository}/environments/release`]),
    ghJson(["api", `repos/${repository}/branches/main`]),
    ghJson([
      "api",
      `repos/${repository}/environments/release/deployment-branch-policies?per_page=100`,
    ]),
  );

  if (environmentErrors.length > 0) {
    throw new Error(`Release environment preflight failed: ${environmentErrors.join("; ")}`);
  }
};

const checkAppVariables = (repository, ghJson) => {
  for (const [name, purpose] of [
    ["RELEASE_PLEASE_APP_CLIENT_ID", "token creation"],
    ["RELEASE_PLEASE_APP_ID", "release provenance"],
  ]) {
    const variable = ghJson(["api", `repos/${repository}/actions/variables/${name}`]);

    if (variable.name !== name || !String(variable.value ?? "").trim()) {
      throw new Error(`${name} repository variable for ${purpose} is missing`);
    }
  }
};

export const setupCheck = function setupCheck(repository, { root, ghJson }) {
  for (const workflow of [
    ".github/workflows/release-please.yml",
    ".github/workflows/publish-release.yml",
    ".github/workflows/post-release-evidence.yml",
  ]) {
    if (!fs.existsSync(path.join(root, workflow))) {
      throw new Error(`${workflow} is missing`);
    }
  }

  checkAppVariables(repository, ghJson);

  const secrets = ghJson([
    "api",
    "--paginate",
    "--slurp",
    `repos/${repository}/actions/secrets?per_page=100`,
  ]).flatMap((page) => page?.secrets ?? []);

  if (!secrets.some((secret) => secret.name === "RELEASE_PLEASE_APP_PRIVATE_KEY")) {
    throw new Error("RELEASE_PLEASE_APP_PRIVATE_KEY repository secret is missing");
  }

  const labels = ghJson([
    "api",
    "--paginate",
    "--slurp",
    `repos/${repository}/labels?per_page=100`,
  ]).flatMap((page) => (Array.isArray(page) ? page : []));

  const missingLabels = missingReleasePleaseLifecycleLabels(labels);

  if (missingLabels.length > 0) {
    throw new Error(`Release Please lifecycle labels are missing: ${missingLabels.join(", ")}`);
  }

  checkEnvironment(repository, ghJson);

  console.log(
    "Release setup is present: GitHub App client ID for token creation, numeric App ID for release provenance, private-key secret, Release Please lifecycle labels, required reviewer, a single custom main branch policy, protected main, and disabled admin bypass. Confirm the App installation still grants only Contents, Pull requests, and Issues write with no webhooks.",
  );
};

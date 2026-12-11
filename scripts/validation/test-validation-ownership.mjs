import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const repositoryRoot = path.resolve(import.meta.dirname, "../..");
const planPath = path.join(repositoryRoot, "docs/validation-ownership.json");
const packageJson = JSON.parse(fs.readFileSync(path.join(repositoryRoot, "package.json"), "utf-8"));
const plan = JSON.parse(fs.readFileSync(planPath, "utf-8"));

assert.equal(plan.schemaVersion, 1);

assert.ok(Array.isArray(plan.gates) && plan.gates.length > 0);

const ids = plan.gates.map((gate) => gate.id);

assert.equal(new Set(ids).size, ids.length, "validation gate ids must be unique");

const requiredIds = new Set([
  "plugin-sources",
  "plugin-catalog",
  "plugin-docs",
  "shared-code-quality",
  "metadata-mcp",
  "ads-mcp",
  "ads-plugin",
  "visual-reports",
  "ssh-management",
  "repository-aggregate",
  "adrs",
  "runtime-matrix",
  "listing-identity",
  "site-seo",
  "historical-release-context",
  "release-subject-schema",
  "release-reproducibility",
  "archives",
  "projections",
  "openai-plugin",
  "actions",
  "scripts",
  "manual-directory",
  "jev-capability-advisor",
  "change-impact",
  "product-planning",
  "karakeep-knowledge",
  "review-fix-swarm",
]);

assert.deepEqual(
  new Set(ids),
  requiredIds,
  "validation gate ids must equal the mandatory ownership set",
);

for (const gate of plan.gates) {
  assert.match(gate.id, /^[a-z0-9-]+$/u);
  assert.match(gate.owner, /\S/u, `${gate.id} must have exactly one owner`);
  assert.match(gate.proof, /\S/u, `${gate.id} must describe its proof`);
  assert.match(gate.cadence, /\S/u, `${gate.id} must describe cadence`);

  const commandMatch = /^pnpm run (?<script>[a-z0-9:-]+)$/u.exec(gate.command);
  assert.ok(commandMatch, `${gate.id} must reference one readable pnpm command`);
  assert.match(
    packageJson.scripts?.[commandMatch[1]],
    /^/u,
    `${gate.id} references missing pnpm script ${commandMatch[1]}`,
  );

  const [ownerPath] = gate.owner.split("#", 1);
  assert.equal(
    fs.existsSync(path.join(repositoryRoot, ownerPath)),
    true,
    `${gate.id} owner is missing`,
  );
}

const validateWorkflow = fs.readFileSync(
  path.join(repositoryRoot, ".github/workflows/validate.yml"),
  "utf-8",
);

const liveDirectoryInvocation =
  /verify:openai-directory|scripts\/plugin\/verify-openai-directory\.mjs|\.\/\.github\/actions\/verify-openai-directory/u;

assert.doesNotMatch(
  validateWorkflow,
  liveDirectoryInvocation,
  "deterministic Validate must not own live directory observation",
);

assert.doesNotMatch(
  packageJson.scripts.validate,
  liveDirectoryInvocation,
  "the local aggregate must not own live directory observation",
);

assert.equal(
  plan.gates.find((gate) => gate.id === "manual-directory").owner,
  "scripts/plugin/verify-openai-directory.mjs",
  "manual directory observation must retain its executable owner",
);

for (const command of ["validate:ads-mcp", "validate:ads-plugin"]) {
  assert.equal(
    packageJson.scripts.validate.split(`pnpm run ${command}`).length - 1,
    1,
    `${command} must run exactly once through the repository aggregate`,
  );
  assert.ok(
    !validateWorkflow.includes(`pnpm run ${command}`),
    `${command} must not be duplicated as an independent hosted Validate step`,
  );
}

assert.equal(
  packageJson.scripts["validate:ads-mcp"],
  "node --test packages/openai-ads-mcp/test/*.test.mjs",
  "Ads service qualification must execute the complete native Node suite",
);

assert.equal(
  packageJson.scripts["validate:ads-plugin"],
  "node scripts/plugin/validate-ads-plugin.mjs && node --test scripts/validation/test-ads-plugin.mjs",
  "Ads packaging qualification must validate the real source and its isolation fixtures",
);

console.log("Validation ownership plan passed.");

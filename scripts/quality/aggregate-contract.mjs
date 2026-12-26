import assert from "node:assert/strict";

import { contractCommands } from "../repo/validate-contracts.mjs";

export const assertLocalAggregate = (manifest) => {
  const localCommands = [
    ...manifest.scripts.validate.matchAll(/pnpm run (?<name>[a-z0-9:-]+)/gu),
  ].map(({ groups: { name } }) => name);

  assert.equal(
    manifest.scripts.validate,
    `bun exec "${localCommands.map((command) => `pnpm run ${command}`).join(" && ")}"`,
  );
  assert.deepEqual(
    contractCommands.map(([, command]) => command),
    localCommands,
  );
  assert.deepEqual(contractCommands[0], ["quality", "validate:quality"]);
  assert.equal(
    new Set(contractCommands.map(([, command]) => command)).size,
    contractCommands.length,
  );
  assert.ok(contractCommands.every(([, command]) => manifest.scripts[command]));
};

export const assertHostedAggregate = (workflow) => {
  const { jobs } = workflow;
  const groups = new Set(contractCommands.map(([owner]) => owner));
  assert.deepEqual(groups, new Set([...jobs.contracts.strategy.matrix.group, "products"]));
  assert.equal(jobs.contracts.if, undefined);

  const step = jobs.contracts.steps.find(
    ({ run }) => run === 'bun --bun scripts/repo/validate-contracts.mjs "$VALIDATION_GROUP"',
  );

  assert.ok(step, "Hosted CI must run every contract group");
  assert.equal(step.if, undefined);
  assert.notEqual(step["continue-on-error"], true);
  assert.equal(step.env?.QUALITY_BASE_SHA, `\${{ github.event.pull_request.base.sha }}`);
  assert.equal(step.env?.VALIDATION_GROUP, `\${{ matrix.group }}`);
  assert.ok(
    jobs["product-contracts"].steps.some(
      ({ run }) => run === "bun --bun scripts/repo/validate-contracts.mjs products",
    ),
  );
  assert.deepEqual(jobs.validate.needs, [
    "contracts",
    "product-contracts",
    "helper-contracts",
    "release-subjects",
  ]);
  assert.equal(jobs.validate.if, `\${{ always() }}`);

  const gate = jobs.validate.steps.find(
    ({ env }) => env?.CONTRACT_RESULTS === `\${{ toJSON(needs) }}`,
  );

  assert.ok(gate, "The required check must verify every group result");
  assert.equal(gate.if, undefined);
  assert.notEqual(gate["continue-on-error"], true);
  assert.match(gate.run, /all\(\.\[\]; \.result == "success"\)/u);
};

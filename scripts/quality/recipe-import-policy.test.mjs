import assert from "node:assert/strict";
import test from "node:test";

import { assertConsumerContract, readConsumerContract } from "./contract.mjs";
import { runFixture } from "./policy-fixture.mjs";

const exporter =
  "skills/engineering-workflows/animated-readme-logo/scripts/export-readme-logo-animation.mjs";

test("only the reviewed recipe exporter admits dynamic ESM while require stays rejected", () => {
  const internal = "skills/engineering-workflows/animated-readme-logo/scripts/internal.mjs";
  const source = "const selected = process.argv[2];\nawait import(selected);\nrequire(selected);\n";
  const result = runFixture({ [exporter]: source, [internal]: source });
  assert.equal(result.status, 0, result.stderr);

  const rejected = JSON.parse(result.stdout).filter(
    (finding) => finding.rule === "import(no-dynamic-require)",
  );

  assert.equal(rejected.filter((finding) => finding.file === exporter).length, 1);
  assert.equal(rejected.filter((finding) => finding.file === internal).length, 2);
});

test("the consumer rejects disabling the recipe import rule entirely", () => {
  const actual = readConsumerContract();

  const overrides = actual.lint.overrides.map((override) => ({
    ...override,
    rules: { ...override.rules },
  }));

  const owner = overrides.find((override) => override.files.includes(exporter));
  owner.rules["import/no-dynamic-require"] = "off";

  assert.throws(() => assertConsumerContract({ ...actual, lint: { ...actual.lint, overrides } }));
});

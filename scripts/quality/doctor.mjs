import assert from "node:assert/strict";

import provider from "@servrox/code-quality/package.json" with { type: "json" };
import oxfmt from "oxfmt/package.json" with { type: "json" };
import oxlint from "oxlint/package.json" with { type: "json" };

import { baselinePath, readBaseline } from "./baseline.mjs";
import { assertConsumerContract, readConsumerContract } from "./contract.mjs";
import { listLintSourceFiles } from "./selection.mjs";

const doctor = () => {
  assert.equal(process.argv.length, 2, "Usage: pnpm run quality:doctor");

  const contract = readConsumerContract();

  assertConsumerContract(contract);
  assert.equal(oxlint.version, contract.manifest.devDependencies.oxlint);
  assert.equal(oxfmt.version, contract.manifest.devDependencies.oxfmt);

  readBaseline();

  const files = listLintSourceFiles();

  assert.ok(files.length > 0, "Oxlint selected no maintained source files");

  console.log(
    `@servrox/code-quality ${provider.version}, Oxlint ${oxlint.version}, Oxfmt ${oxfmt.version}`,
  );
  console.log(
    `Validated ${baselinePath}, commands and CI wiring. Oxlint selected ${files.length} source files.`,
  );
};

try {
  doctor();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}

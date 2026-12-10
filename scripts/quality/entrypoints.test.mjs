import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { assertConsumerContract, readConsumerContract } from "./contract.mjs";
import { runFixture } from "./policy-fixture.mjs";

const entrypoints = ["packages/bionic-reading/src/index.ts", "packages/focus-mcp/src/index.ts"];

test("only the manifest-declared public roots may forward exports", () => {
  for (const entrypoint of entrypoints) {
    const manifest = JSON.parse(
      readFileSync(
        new URL(`../../${entrypoint.replace("src/index.ts", "package.json")}`, import.meta.url),
        "utf-8",
      ),
    );

    const root = manifest.exports["."];
    assert.equal(root.import ?? root, "./dist/index.js");
  }

  const internal = [
    "packages/bionic-reading/src/internal.ts",
    "packages/focus-mcp/src/internal.ts",
    "packages/focus-mcp/src/reader/index.ts",
    "packages/focus-mcp/src/contracts.ts",
  ];

  const result = runFixture(
    Object.fromEntries(
      [...entrypoints, ...internal].map((file) => [
        file,
        'export { candidate } from "./owner.js";\n',
      ]),
    ),
  );

  assert.equal(result.status, 0, result.stderr);

  const findings = JSON.parse(result.stdout);
  const rejected = findings.filter((finding) => finding.rule === "modularity(no-reexports)");
  assert.deepEqual(rejected.map((finding) => finding.file).toSorted(), internal.toSorted());
});

test("public roots retain export, function and physical file budgets", () => {
  const exports = Array.from({ length: 6 }, (_, index) => `export const value${index} = ${index};`);

  const functions = Array.from(
    { length: 9 },
    (_, index) => `function action${index}() { return ${index}; }`,
  );

  const source = `${[...exports, ...functions].join("\n")}\n${"// fixture\n".repeat(301)}`;
  const result = runFixture(Object.fromEntries(entrypoints.map((file) => [file, source])));
  assert.equal(result.status, 0, result.stderr);

  const findings = JSON.parse(result.stdout);

  for (const entrypoint of entrypoints) {
    const rules = new Set(
      findings.filter((finding) => finding.file === entrypoint).map((finding) => finding.rule),
    );

    assert.ok(rules.has("modularity(max-exports)"), entrypoint);
    assert.ok(rules.has("modularity(max-top-level-functions)"), entrypoint);
    assert.ok(rules.has("eslint(max-lines)"), entrypoint);
  }
});

test("the consumer contract rejects broadening the public-root adaptation", () => {
  const actual = readConsumerContract();

  const overrides = actual.lint.overrides.map((override) => ({
    ...override,
    files: [...override.files],
  }));

  const entrypoint = overrides.find(
    (override) => override.rules?.["modularity/no-reexports"] === "off",
  );

  entrypoint.files.push("packages/**/index.ts");

  assert.throws(() => assertConsumerContract({ ...actual, lint: { ...actual.lint, overrides } }));
});

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import provider from "@servrox/code-quality/package.json" with { type: "json" };
import sharedFormat from "@servrox/code-quality/oxfmt";
import antiSlop from "@servrox/code-quality/oxlint/anti-slop";
import core from "@servrox/code-quality/oxlint/core";
import modularity, {
  exportRestrictions,
  functionRestrictions,
} from "@servrox/code-quality/oxlint/modularity";
import react from "@servrox/code-quality/oxlint/react";
import strict from "@servrox/code-quality/oxlint/strict";
import { load } from "js-yaml";

import quality from "../../code-quality.config.mjs";
import format from "../../oxfmt.config.mjs";
import lint from "../../oxlint.config.mjs";
import { contractCommands } from "../repo/validate-contracts.mjs";
import { qualityBuildPrerequisites } from "./build-prerequisites.mjs";
import { sourceIgnores } from "./scope.mjs";
import { typeRules } from "./type-rules.mjs";

const assertDependency = (manifest, lock) => {
  const name = "@servrox/code-quality";
  assert.equal(manifest.devDependencies?.[name], "latest");
  assert.match(provider.version, /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/u);

  const entry = lock.importers["."].devDependencies[name];
  assert.equal(entry.specifier, "latest");
  assert.equal(
    entry.version.split("(")[0],
    provider.version,
    "Installed provider differs from the lockfile",
  );
  const resolved = lock.packages[`${name}@${provider.version}`];
  assert.equal(resolved.resolution.tarball, undefined, "Use the registry tarball");
  assert.match(resolved.resolution.integrity, /^sha512-[A-Za-z\d+/]{86}==$/u);

  for (const [peer, version] of Object.entries(provider.peerDependencies)) {
    assert.equal(manifest.devDependencies[peer], version, `Use the provider's qualified ${peer}`);
  }
};

const assertPresets = (config) => {
  const required = [core, strict, modularity, antiSlop];
  assert.equal(config.extends?.length, required.length, "Consume all four shared presets");

  for (const [index, preset] of required.entries()) {
    assert.equal(config.extends[index], preset, "Import shared presets; do not copy their rules");
  }

  assert.equal(config.rules, undefined, "Shared rule changes belong upstream");
  assert.equal(config.categories, undefined, "Do not disable shared categories");
  assert.deepEqual(config.ignorePatterns, [...core.ignorePatterns, ...sourceIgnores]);
  assert.deepEqual(config.options, { denyWarnings: true, reportUnusedDisableDirectives: "error" });
  assert.deepEqual(Object.keys(config).toSorted(), [
    "env",
    "extends",
    "ignorePatterns",
    "options",
    "overrides",
  ]);
  assert.deepEqual(config.env, { node: true, browser: false });
};

const assertOverrides = (config) => {
  const countedExports = exportRestrictions.filter(
    ({ message }) => message !== "Wildcard exports are restricted to explicit package entrypoints.",
  );

  assert.equal(
    countedExports.length,
    exportRestrictions.length - 1,
    "Requalify the facade adaptation after an upstream change",
  );
  assert.equal(config.overrides.length, 5);
  assert.deepEqual(config.overrides[0], {
    files: [
      "site/src/**/*.{js,jsx,ts,tsx}",
      "packages/focus-mcp/src/reader/**/*.ts",
      "packages/focus-explorer/src/**/*.{js,jsx,ts,tsx}",
    ],
    env: { browser: true },
  });
  assert.deepEqual(config.overrides[1], {
    ...react,
    files: ["docs/listing/openai/review-video/src/**/*.{js,jsx,ts,tsx}"],
    plugins: [...core.plugins, ...react.plugins],
    env: { browser: true },
  });
  assert.deepEqual(config.overrides[2], {
    files: ["packages/focus-mcp/src/index.ts", "packages/focus-mcp/src/contracts.ts"],
    rules: { "oxc/no-barrel-file": "off" },
  });
  assert.deepEqual(config.overrides[3], {
    files: [
      "scripts/lib/animated-image.mjs",
      "scripts/lib/visual-assertions.mjs",
      "packages/focus-mcp/src/index.ts",
      "packages/focus-mcp/src/contracts.ts",
    ],
    rules: {
      "eslint-js/no-restricted-syntax": ["error", ...functionRestrictions, ...countedExports],
    },
  });
};

const assertTypeCoverage = (override, gate) => {
  assert.deepEqual(override.files, ["**/*"]);
  assert.deepEqual(override.excludeFiles, [
    "site/src/**",
    "docs/listing/openai/review-video/src/**",
    "packages/bionic-reading/src/**",
    "packages/focus-mcp/src/**",
    "packages/focus-explorer/src/**",
    "scripts/focus-profiles/auto-tree.ts",
    "scripts/focus-profiles/auto-steps.ts",
  ]);
  assert.deepEqual(Object.keys(override.rules).toSorted(), [...typeRules].toSorted());
  assert.deepEqual(new Set(Object.values(override.rules)), new Set(["off"]));
  assert.deepEqual(gate, {
    config: "oxlint.config.mjs",
    disableNestedConfig: true,
    typeAware: true,
    baseline: "tools/quality/lint-baseline.json",
  });
};

const assertCommands = (manifest, workflow) => {
  assert.equal(manifest.scripts.lint, "oxlint --config oxlint.json scripts");
  assert.deepEqual(
    Object.entries(manifest.scripts)
      .filter(([name]) => name.startsWith("quality:"))
      .toSorted(),
    [
      [
        "quality:architecture:explorer",
        "depcruise --config .dependency-cruiser.mjs --ts-config packages/focus-explorer/tsconfig.json --no-ignore-known --no-cache --output-type err packages/focus-explorer/src",
      ],
      [
        "quality:architecture:focus",
        "depcruise --config .dependency-cruiser.mjs --ts-config packages/focus-mcp/tsconfig.json --no-ignore-known --no-cache --output-type err packages/focus-mcp/src",
      ],
      [
        "quality:architecture:site",
        "depcruise --config .dependency-cruiser.mjs --ts-config site/tsconfig.json --no-ignore-known --no-cache --output-type err site/src",
      ],
      ["quality:baseline:history", "node scripts/quality/baseline-history.mjs"],
      ["quality:baseline:prune", "code-quality baseline prune lint"],
      ["quality:check", "code-quality check"],
      ["quality:check:changed", "code-quality changed"],
      ["quality:doctor", "code-quality doctor"],
      ["quality:fix", "code-quality fix"],
      ["quality:lint:types", "node scripts/quality/lint-types.mjs"],
      ["quality:report", "code-quality report"],
    ],
  );
  assert.equal(
    manifest.scripts["validate:quality"],
    "node --test scripts/quality/*.test.mjs && pnpm run quality:doctor && pnpm run quality:check",
  );
  const localCommands = [...manifest.scripts.validate.matchAll(/pnpm run ([a-z0-9:-]+)/gu)].map(
    ([, command]) => command,
  );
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

  const jobs = workflow.jobs;
  const groups = new Set(contractCommands.map(([owner]) => owner));
  assert.deepEqual(groups, new Set([...jobs.contracts.strategy.matrix.group, "products"]));
  assert.equal(jobs.contracts.if, undefined);
  const step = jobs.contracts.steps.find(
    ({ run }) => run === 'bun --bun scripts/repo/validate-contracts.mjs "$VALIDATION_GROUP"',
  );
  assert.ok(step, "Hosted CI must run every contract group");
  assert.equal(step.if, undefined);
  assert.notEqual(step["continue-on-error"], true);
  assert.equal(step.env?.QUALITY_BASE_SHA, "${{ github.event.pull_request.base.sha }}");
  assert.equal(step.env?.VALIDATION_GROUP, "${{ matrix.group }}");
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
  assert.equal(jobs.validate.if, "${{ always() }}");
  const gate = jobs.validate.steps.find(
    ({ env }) => env?.CONTRACT_RESULTS === "${{ toJSON(needs) }}",
  );
  assert.ok(gate, "The required check must verify every group result");
  assert.equal(gate.if, undefined);
  assert.notEqual(gate["continue-on-error"], true);
  assert.match(gate.run, /all\(\.\[\]; \.result == "success"\)/u);
};

const assertBuildPrerequisites = (manifest, workspace) => {
  assert.equal(workspace.enablePrePostScripts, true);

  assert.deepEqual(
    Object.entries(manifest.scripts)
      .filter(([name]) => name.startsWith("prequality:"))
      .toSorted(),
    [...qualityBuildPrerequisites].toSorted(),
  );
};

export const readConsumerContract = () => ({
  manifest: JSON.parse(readFileSync("package.json", "utf-8")),
  lock: load(readFileSync("pnpm-lock.yaml", "utf-8")),
  workspace: load(readFileSync("pnpm-workspace.yaml", "utf-8")),
  workflow: load(readFileSync(".github/workflows/validate.yml", "utf-8")),
  legacy: JSON.parse(readFileSync("oxlint.json", "utf-8")),
  lint,
  format,
  quality,
});

export const assertConsumerContract = (subject) => {
  assertDependency(subject.manifest, subject.lock);
  assertPresets(subject.lint);
  assertOverrides(subject.lint);
  assertTypeCoverage(subject.lint.overrides[4], subject.quality.lint);
  assertCommands(subject.manifest, subject.workflow);
  assertBuildPrerequisites(subject.manifest, subject.workspace);
  assert.deepEqual(subject.format, {
    ...sharedFormat,
    trailingComma: "all",
    sortImports: false,
    proseWrap: "preserve",
  });
  assert.equal(subject.legacy.categories.correctness, "error");
  assert.deepEqual(subject.legacy.rules, {});
  assert.deepEqual(subject.quality.roots, [
    ".github",
    "api",
    "docs/listing/openai/review-video",
    "scripts",
    "packages",
    "site",
    "skills",
    "incubator",
    "skill-evals",
    ".dependency-cruiser.mjs",
    "code-quality.config.mjs",
    "knip.config.mjs",
    "oxlint.config.mjs",
    "oxfmt.config.mjs",
  ]);
  assert.deepEqual(subject.quality.format, {
    config: "oxfmt.config.mjs",
    ignorePath: ".oxfmtignore",
    threads: 1,
    roots: ["."],
  });
  assert.deepEqual(subject.quality.deadcode, { config: "knip.config.mjs" });
  assert.deepEqual(subject.quality.duplicates, { ignore: sourceIgnores });
  assert.deepEqual(subject.quality.architecture, { config: ".dependency-cruiser.mjs" });
  assert.deepEqual(subject.quality.extensions, [
    "quality:baseline:history",
    "lint",
    "quality:lint:types",
    "quality:architecture:site",
    "quality:architecture:focus",
    "quality:architecture:explorer",
  ]);
};

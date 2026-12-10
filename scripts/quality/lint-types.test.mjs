import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import quality from "../../code-quality.config.mjs";

const projects = [
  { root: "site", source: "src" },
  { root: "docs/listing/openai/review-video", source: "src" },
  { root: "packages/bionic-reading", source: "src" },
  { root: "packages/focus-mcp", source: "src" },
  { root: "packages/focus-explorer", source: "src" },
  { root: "scripts/focus-profiles", source: ".", files: ["auto-tree.ts", "auto-steps.ts"] },
];

const sources = projects.map(({ root, source }) => path.join(root, source));

const probeFiles = projects.flatMap(({ root, source, files = ["probe.ts"] }) =>
  files.map((file) => path.join(root, source, file)),
);

const wrapper = fileURLToPath(new URL("lint-types.mjs", import.meta.url));
const binary = fileURLToPath(new URL("../bin/oxlint", import.meta.resolve("oxlint")));
const configUrl = new URL("../../oxlint.config.mjs", import.meta.url).href;

const fixture = (context, extra = {}) => {
  const directory = mkdtempSync(path.join(tmpdir(), "quality-type-rules-"));
  context.after(() => rmSync(directory, { force: true, recursive: true }));
  const dependencies = realpathSync(new URL("../../node_modules", import.meta.url));
  symlinkSync(dependencies, path.join(directory, "node_modules"), "junction");
  writeFileSync(
    path.join(directory, "oxlint.config.mjs"),
    `import config from ${JSON.stringify(configUrl)};
const extra = ${JSON.stringify(extra)};
export default {
  ...config,
  overrides: [...config.overrides, ...(extra.overrides ?? [])],
  ignorePatterns: [...config.ignorePatterns, ...(extra.ignorePatterns ?? [])],
};\n`,
  );

  for (const { root, source } of projects) {
    mkdirSync(path.join(directory, root, source), { recursive: true });
    writeFileSync(
      path.join(directory, root, "tsconfig.json"),
      JSON.stringify({
        compilerOptions: {
          target: "ES2022",
          module: "ESNext",
          moduleResolution: "Bundler",
          strict: true,
          noEmit: true,
        },
        include: [`${source}/**/*.ts`],
      }),
    );
  }

  return directory;
};

const sample = (directory, source) => {
  for (const file of probeFiles) {
    writeFileSync(path.join(directory, file), source);
  }
};

const run = (directory, supplemental = true, files = sources) => {
  const result = spawnSync(
    process.execPath,
    supplemental
      ? [wrapper]
      : [
          binary,
          "--config",
          "oxlint.config.mjs",
          ...(quality.lint.typeAware === true ? ["--type-aware"] : []),
          "--",
          ...files,
        ],
    { cwd: directory, encoding: "utf-8", timeout: 30_000 },
  );

  assert.ok(!readdirSync(directory).some((file) => file.startsWith(".oxlint-type-aware-")));

  return result;
};

const expectResult = (result, status, diagnostic) => {
  assert.ifError(result.error);
  const output = `${result.stdout}\n${result.stderr}`;
  assert.equal(result.status, status, output);

  if (diagnostic !== undefined) {
    assert.match(output, diagnostic);
  }
};

test("type-only lint accepts ordinary suppressions while the full lint owns unused directives", (context) => {
  const directory = fixture(context);

  const directive =
    "// oxlint-disable-next-line typescript/no-explicit-any -- An intentionally broad public boundary.\n";

  sample(directory, `${directive}export type Probe = any;\n`);
  expectResult(run(directory, false), 0);
  expectResult(run(directory), 0);

  sample(directory, `${directive}export type Probe = unknown;\n`);
  expectResult(run(directory, false), 1, /Unused oxlint-disable directive/u);
});

test("type-only lint retains the shared return-await option", (context) => {
  const directory = fixture(context);
  sample(directory, "export const probe = async () => await Promise.resolve(1);\n");
  expectResult(run(directory), 0);

  sample(directory, "export const probe = async () => Promise.resolve(1);\n");
  expectResult(run(directory), 1, /typescript\(return-await\)/u);
});

test("the complete lint validates type-rule suppressions against type-aware diagnostics", (context) => {
  const directory = fixture(context);

  const source = `declare const start: () => Promise<number>;

export const probe = () => {
  // oxlint-disable-next-line typescript/no-floating-promises -- The caller intentionally starts this operation.
  start();
};\n`;

  sample(directory, source);
  expectResult(run(directory, false), 0);
  expectResult(run(directory), 0);

  sample(directory, source.replace("Promise<number>", "void"));
  expectResult(run(directory, false), 1, /Unused oxlint-disable directive/u);
});

test("type-only lint preserves scoped type-rule options", (context) => {
  const directory = fixture(context, {
    overrides: [
      { files: ["site/src/**"], rules: { "typescript/return-await": ["error", "never"] } },
    ],
  });

  sample(directory, "export const probe = async () => await Promise.resolve(1);\n");
  const result = run(directory);

  expectResult(result, 1, /site\/src\/probe\.ts.*typescript\(return-await\)/u);
  assert.doesNotMatch(`${result.stdout}\n${result.stderr}`, /review-video\/src\/probe\.ts/u);
});

test("type-only lint preserves root-relative source exclusions", (context) => {
  const directory = fixture(context, { ignorePatterns: ["site/src/ignored.ts"] });
  sample(directory, "export const probe = 1;\n");
  writeFileSync(path.join(directory, "site/src/ignored.ts"), "Promise.resolve(1);\n");
  expectResult(run(directory), 0);
});

test("type-only lint still blocks floating promises in every maintained TypeScript project", (context) => {
  const directory = fixture(context);
  sample(directory, "export const probe = () => { Promise.resolve(1); };\n");
  const result = run(directory);
  expectResult(result, 1, /typescript\(no-floating-promises\)/u);
  expectResult(run(directory, false), 1, /typescript\(no-floating-promises\)/u);

  for (const file of probeFiles) {
    assert.ok(result.stdout.includes(file), result.stdout);
  }
});

test("the full lint retains ordinary checks outside the qualified type-aware roots", (context) => {
  const directory = fixture(context);
  const file = "scripts/outside.ts";
  mkdirSync(path.join(directory, "scripts"), { recursive: true });

  const source = `declare const start: () => Promise<number>;

export const probe = () => {
  start();
};\n`;

  writeFileSync(path.join(directory, file), source);
  expectResult(run(directory, false, [file]), 0);

  writeFileSync(path.join(directory, file), `${source}\ndebugger;\n`);
  expectResult(run(directory, false, [file]), 1, /no-debugger/u);
});

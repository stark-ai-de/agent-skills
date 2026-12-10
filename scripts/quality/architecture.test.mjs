import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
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

const targets = [
  { root: "site", script: "quality:architecture:site", suffix: "" },
  { root: "packages/focus-mcp", script: "quality:architecture:focus", suffix: ".js" },
  {
    root: "packages/focus-explorer",
    script: "quality:architecture:explorer",
    suffix: ".ts",
    usesValuesAtRuntime: true,
  },
];

const manifest = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf-8"));

const binary = fileURLToPath(
  new URL("../../node_modules/dependency-cruiser/bin/dependency-cruiser.mjs", import.meta.url),
);

const createFixture = (context, target) => {
  const directory = mkdtempSync(path.join(tmpdir(), "agent-skills-architecture-"));
  context.after(() => rmSync(directory, { force: true, recursive: true }));
  const project = path.join(directory, target.root);
  mkdirSync(path.join(project, "src"), { recursive: true });
  symlinkSync(
    realpathSync(new URL(`../../${target.root}/node_modules`, import.meta.url)),
    path.join(project, "node_modules"),
    "junction",
  );

  for (const name of ["tsconfig.json", "package.json"]) {
    copyFileSync(
      new URL(`../../${target.root}/${name}`, import.meta.url),
      path.join(project, name),
    );
  }

  const config = new URL("../../.dependency-cruiser.mjs", import.meta.url).href;
  writeFileSync(
    path.join(directory, ".dependency-cruiser.mjs"),
    `export { default } from ${JSON.stringify(config)};\n`,
  );

  return directory;
};

const checkCycle = (directory, target, sources, status) => {
  for (const [file, source] of Object.entries(sources)) {
    writeFileSync(path.join(directory, target.root, "src", file), source);
  }

  const [command, ...args] = manifest.scripts[target.script].split(" ");

  assert.equal(command, "depcruise", "Exercise the configured installed dependency analyzer");

  const result = spawnSync(process.execPath, [binary, ...args], {
    cwd: directory,
    encoding: "utf-8",
    timeout: 30_000,
  });

  const output = `${result.stdout}\n${result.stderr}`;

  assert.equal(result.status, status, output);

  return output;
};

for (const target of targets) {
  test(`the mandatory ${target.root} extension preserves value imports and erases import-type cycles`, (context) => {
    assert.ok(
      quality.extensions.includes(target.script),
      `The full quality suite must run ${target.root} architecture`,
    );

    const directory = createFixture(context, target);

    const useB = target.usesValuesAtRuntime
      ? "export const readB = () => b;"
      : "export type B = typeof b;";

    const useA = target.usesValuesAtRuntime
      ? "export const readA = () => a;"
      : "export type A = typeof a;";

    const runtime = checkCycle(
      directory,
      target,
      {
        "a.ts": `import { b } from "./b${target.suffix}";\nexport const a = 1;\n${useB}\n`,
        "b.ts": `import { a } from "./a${target.suffix}";\nexport const b = 2;\n${useA}\n`,
      },
      1,
    );

    assert.match(runtime, /no-runtime-cycles/u);

    checkCycle(
      directory,
      target,
      {
        "a.ts": `import type { B } from "./b${target.suffix}";\nexport interface A { b: B; }\n`,
        "b.ts": `import type { A } from "./a${target.suffix}";\nexport interface B { a: A; }\n`,
      },
      0,
    );
  });
}

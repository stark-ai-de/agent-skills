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

const script = "quality:architecture:site";
const manifest = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf-8"));

const binary = fileURLToPath(
  new URL("../../node_modules/dependency-cruiser/bin/dependency-cruiser.mjs", import.meta.url),
);

const createFixture = (context) => {
  const directory = mkdtempSync(path.join(tmpdir(), "agent-skills-site-architecture-"));
  context.after(() => rmSync(directory, { force: true, recursive: true }));
  mkdirSync(path.join(directory, "site/src"), { recursive: true });
  symlinkSync(
    realpathSync(new URL("../../site/node_modules", import.meta.url)),
    path.join(directory, "site/node_modules"),
    "junction",
  );
  copyFileSync(
    new URL("../../site/tsconfig.json", import.meta.url),
    path.join(directory, "site/tsconfig.json"),
  );
  const config = new URL("../../.dependency-cruiser.mjs", import.meta.url).href;
  writeFileSync(
    path.join(directory, ".dependency-cruiser.mjs"),
    `export { default } from ${JSON.stringify(config)};\n`,
  );

  return directory;
};

const checkCycle = (directory, sources, status) => {
  for (const [file, source] of Object.entries(sources)) {
    writeFileSync(path.join(directory, "site/src", file), source);
  }

  const [command, ...args] = manifest.scripts[script].split(" ");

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

test("the mandatory site extension preserves value imports and erases import-type cycles", (context) => {
  assert.ok(
    quality.extensions.includes(script),
    "The full quality suite must run site architecture",
  );

  const directory = createFixture(context);

  const runtime = checkCycle(
    directory,
    {
      "a.ts": 'import { b } from "./b";\nexport const a = 1;\nexport type B = typeof b;\n',
      "b.ts": 'import { a } from "./a";\nexport const b = 2;\nexport type A = typeof a;\n',
    },
    1,
  );

  assert.match(runtime, /no-runtime-cycles/u);

  checkCycle(
    directory,
    {
      "a.ts": 'import type { B } from "./b";\nexport interface A { b: B; }\n',
      "b.ts": 'import type { A } from "./a";\nexport interface B { a: A; }\n',
    },
    0,
  );
});

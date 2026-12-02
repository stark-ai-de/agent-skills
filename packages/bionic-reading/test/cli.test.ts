import assert from "node:assert/strict";
import test from "node:test";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const capture = (argv: string[]) => {
  const entrypoint = fileURLToPath(new URL("../dist/cli.js", import.meta.url));
  const result = spawnSync(process.execPath, [entrypoint, ...argv], { encoding: "utf-8" });
  assert.ifError(result.error);

  return { code: result.status, value: JSON.parse(result.stdout) };
};

test("prompt JSON is one structured document", () => {
  const result = capture(["prompt", "--prefix-ratio", "0.6", "--min-word-length", "4", "--json"]);

  assert.equal(result.code, 0);
  assert.deepEqual(result.value.options, {
    prefixRatio: 0.6,
    minWordLength: 4,
  });
});

test("a local workflow without an explicit agent requires target selection", () => {
  const result = capture(["doctor", "--json"]);
  assert.equal(result.code, 3);
  assert.equal(result.value.status, "target-required");
});

test("project scope is recognized but unsupported without writes", () => {
  const result = capture(["setup", "--agent", "codex", "--scope", "project", "--json"]);
  assert.equal(result.code, 3);
  assert.equal(result.value.status, "manual-required");
});

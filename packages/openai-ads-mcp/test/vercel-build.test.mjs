import assert from "node:assert/strict";
import test from "node:test";
import { execFile } from "node:child_process";
import { cpSync, mkdtempSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import nodePath from "node:path";
import { promisify } from "node:util";
import { buildRuntime } from "../build.mjs";

const runNode = promisify(execFile);

test("the deployment build includes all runtime data and imports without secrets or database initialization", async (t) => {
  const packageRoot = nodePath.dirname(import.meta.dirname);
  const temporary = mkdtempSync(nodePath.join(tmpdir(), "ads-vercel-build-"));
  t.after(() => rmSync(temporary, { recursive: true, force: true }));

  for (const item of ["src", "references", "migrations", "api", "package.json"]) {
    cpSync(nodePath.join(packageRoot, item), nodePath.join(temporary, item), { recursive: true });
  }

  symlinkSync(
    nodePath.join(packageRoot, "node_modules"),
    nodePath.join(temporary, "node_modules"),
    "dir",
  );
  const first = buildRuntime(temporary);
  const second = buildRuntime(temporary);
  assert.deepEqual(first.files, second.files);
  assert.ok(first.files["references/advertiser-contract.json"]);
  assert.ok(Object.keys(first.files).some((name) => /^migrations\/\d+_.*\.sql$/u.test(name)));
  assert.ok(!Object.keys(first.files).some((name) => /\.env|test\//u.test(name)));
  await runNode(
    process.execPath,
    [
      "--input-type=module",
      "--eval",
      `
    import assert from "node:assert/strict";
    import { z } from "zod";
    import entry from "./api/index.mjs";
    assert.ok(z.function().safeParse(entry.fetch).success);
  `,
    ],
    { cwd: temporary, env: {}, timeout: 10_000 },
  );
});

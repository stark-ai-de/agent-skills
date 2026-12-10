import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import example from "../../skills/engineering-workflows/karakeep-knowledge/assets/code-record-policy.example.json" with { type: "json" };
import { loadPolicy } from "../../skills/engineering-workflows/karakeep-knowledge/scripts/knowledge/collection-policy.mjs";
import { writeJson } from "../../skills/engineering-workflows/karakeep-knowledge/scripts/knowledge/state.mjs";

for (const field of ["roots", "include", "exclude"]) {
  test(`malformed code grant ${field} entries report a policy error`, async (t) => {
    const root = await mkdtemp(path.join(os.tmpdir(), "kk-code-grant-"));
    t.after(() => rm(root, { recursive: true, force: true }));

    const policyFile = path.join(root, "policy.json");
    await writeJson(policyFile, {
      ...example,
      connection: { ...example.connection, credentialFile: path.join(root, "credentials") },
      stateRoot: path.join(root, "state"),
      codeRecords: {
        ...example.codeRecords,
        registryFile: path.join(root, "registry.json"),
        roots: [root],
        [field]: [{ toString: 1 }],
      },
    });

    await assert.rejects(loadPolicy(policyFile), { code: "code_policy" });
  });
}

import assert from "node:assert/strict";
import { resume } from "../../skills/engineering-workflows/karakeep-knowledge/scripts/knowledge/reconcile.mjs";

export const interruptedCreate = async (f, report) => {
  const file = await f.text();
  const r = await f.prepare([report(file)]);

  f.lose();
  await assert.rejects(r.apply(), (error) => error.code === "unreachable");
  assert.equal(f.objects.size, 1);

  return { file, r };
};

export const resumeWithoutWrites = async (f, operation) => {
  const before = f.writes.length;
  const result = await resume({ policy: f.policyFile, operation });

  assert.equal(result.status, "pending");
  assert.equal(f.writes.length, before);

  return result;
};

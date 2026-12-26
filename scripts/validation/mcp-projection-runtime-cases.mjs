import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { validateClaudeProjection, withClaudeStage } from "../lib/claude-projection.mjs";
import { validatePortableProjection } from "../lib/projection-portable-validation.mjs";

export const checkRuntimeCases = ({ root, portable }) => {
  for (const kind of ["portable", "claude"]) {
    const checkRuntimeMutations = (stage) => {
      const validate = () =>
        kind === "portable"
          ? validatePortableProjection({ root }).errors
          : validateClaudeProjection({ root, targetRoot: stage }).errors;

      const runtime = path.join(stage, "runtime");
      const payload = path.join(runtime, "mcp.mjs");
      const bytes = fs.readFileSync(payload);

      for (const mutate of [
        () => fs.appendFileSync(payload, "\n// tampered\n"),
        () => fs.rmSync(payload),
        () => fs.writeFileSync(path.join(runtime, "unexpected.txt"), "extra"),
      ]) {
        mutate();
        assert.ok(validate().some((error) => /SSH runtime artifact/u.test(error)));
        fs.writeFileSync(payload, bytes);
        fs.rmSync(path.join(runtime, "unexpected.txt"), { force: true });
      }

      assert.deepEqual(validate(), []);
    };

    if (kind === "portable") {
      checkRuntimeMutations(portable);
    } else {
      withClaudeStage(root, ({ stage }) => checkRuntimeMutations(stage));
    }
  }
};

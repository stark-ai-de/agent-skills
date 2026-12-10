import assert from "node:assert/strict";
import { assertExactPublicSkillSet } from "./smoke-skill-list.mjs";

const cliListOutput = function cliListOutput(names) {
  return [
    `\u001B[32m◇\u001B[39m  Found \u001B[32m${names.length}\u001B[39m skills`,
    "\u001B[32m◇\u001B[39m  \u001B[1mAvailable Skills\u001B[22m",
    "│",
    ...names.flatMap((name) => [`│    \u001B[36m${name}\u001B[39m`, "│", "│      Description"]),
    "│",
    "└  Use --skill <name> to install specific skills",
  ].join("\r\n");
};

export const checkExactPublicSkillList = () => {
  assert.deepEqual(
    assertExactPublicSkillSet(
      ["alpha-skill", "beta-skill"],
      cliListOutput(["alpha-skill", "beta-skill"]),
    ),
    ["alpha-skill", "beta-skill"],
  );
  assert.throws(
    () =>
      assertExactPublicSkillSet(
        ["alpha-skill", "beta-skill"],
        cliListOutput(["alpha-skill", "beta-skill", "unexpected-skill"]),
      ),
    /unexpected unexpected-skill/u,
  );
};

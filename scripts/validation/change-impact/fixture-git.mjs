import Ajv2020 from "ajv/dist/2020.js";
import { execFileSync } from "node:child_process";
import { gitSubprocessEnv } from "../../../incubator/skills/engineering-workflows/change-impact/scripts/collect.mjs";
import {
  relative,
  requireValue,
} from "../../../incubator/skills/engineering-workflows/change-impact/scripts/input-contract.mjs";

const isString = new Ajv2020().compile({ type: "string" });

export const fixtureGit = function fixtureGit(root) {
  return (args, input) =>
    execFileSync("git", ["-C", root, ...args], {
      input,
      encoding: "utf-8",
      stdio: ["pipe", "pipe", "pipe"],
      env: gitSubprocessEnv({
        GIT_AUTHOR_NAME: "Synthetic Fixture",
        GIT_AUTHOR_EMAIL: "fixture@example.invalid",
        GIT_COMMITTER_NAME: "Synthetic Fixture",
        GIT_COMMITTER_EMAIL: "fixture@example.invalid",
        GIT_AUTHOR_DATE: "2000-01-01T00:00:00Z",
        GIT_COMMITTER_DATE: "2000-01-01T00:00:00Z",
      }),
    }).trim();
};

const writeTree = function writeTree(git, map) {
  return git(
    ["mktree", "-z"],
    [...map]
      .map(([name, value]) =>
        value instanceof Map
          ? `040000 tree ${writeTree(git, value)}\t${name}\0`
          : `100644 blob ${value}\t${name}\0`,
      )
      .join(""),
  );
};

export const createSyntheticCommit = function createSyntheticCommit(git, files, parent) {
  const entries = new Map();

  for (const [file, content] of Object.entries(files)) {
    relative(file);
    requireValue(isString(content), "Fixture content must be text");
    const parts = file.split("/");
    let branch = entries;

    for (const part of parts.slice(0, -1)) {
      if (!branch.has(part)) {
        branch.set(part, new Map());
      }

      branch = branch.get(part);
    }

    branch.set(parts.at(-1), git(["hash-object", "-w", "--stdin"], content));
  }

  return git(
    ["commit-tree", writeTree(git, entries), ...(parent ? ["-p", parent] : [])],
    "Synthetic behavior snapshot\n",
  );
};

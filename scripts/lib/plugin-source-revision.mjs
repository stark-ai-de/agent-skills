import { execFileSync } from "node:child_process";
import { readPluginSource } from "./plugin-source-reader.mjs";

export const readPluginSourceRevision = (root, ref, family) => {
  const git = (args) =>
    execFileSync("git", args, { cwd: root, encoding: "utf-8", stdio: ["ignore", "pipe", "pipe"] });

  const revision = git(["rev-parse", "--verify", "--end-of-options", `${ref}^{commit}`]).trim();

  return readPluginSource((file) => {
    const entry = git(["ls-tree", revision, "--", file]);

    return entry ? git(["show", `${revision}:${file}`]) : undefined;
  }, family);
};

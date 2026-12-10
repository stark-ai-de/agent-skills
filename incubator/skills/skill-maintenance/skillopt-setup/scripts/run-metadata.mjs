import fs from "node:fs";
import path from "node:path";
import { fail } from "./cli-options.mjs";

export const defaultRunProfile = (mode) =>
  mode === "codex-cli-all" ? "exploratory" : "official-parity";

export const defaultRunName = () => {
  const stamp = new Date().toISOString().replaceAll(/[-:]/gu, "").replace(/\..+$/u, "Z");

  return `run-${stamp}`;
};

export const validateRunProfile = (args, exploratoryOnly = false) => {
  args.runProfile ||= defaultRunProfile(args.mode);

  if (!["official-parity", "exploratory"].includes(args.runProfile)) {
    fail(`Unsupported run profile: ${args.runProfile}`);
  }

  if (exploratoryOnly && args.mode === "codex-cli-all" && args.runProfile === "official-parity") {
    fail("codex-cli-all is exploratory only; choose --run-profile exploratory");
  }
};

export const skillOptCommit = (skillOptPath, commitFile, fallback = null) => {
  if (fs.existsSync(commitFile)) {
    const recorded = fs.readFileSync(commitFile, "utf-8").trim();

    if (/^[a-f0-9]{40}$/iu.test(recorded)) {
      return recorded;
    }
  }

  const head = path.join(skillOptPath, ".git/HEAD");

  if (!fs.existsSync(head)) {
    return fallback;
  }

  const value = fs.readFileSync(head, "utf-8").trim();

  if (!value.startsWith("ref: ")) {
    return value;
  }

  const refFile = path.join(skillOptPath, ".git", value.slice(5));

  return fs.existsSync(refFile) ? fs.readFileSync(refFile, "utf-8").trim() : value;
};

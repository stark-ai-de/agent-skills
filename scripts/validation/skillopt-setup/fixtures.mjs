import fs from "node:fs";
import path from "node:path";

import { renderSourceText } from "../../../incubator/skills/skill-maintenance/skillopt-setup/scripts/source-rendering.mjs";

export const writeFile = (file, text) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text, "utf-8");
};

export const seedValidationRepo = (repo) => {
  writeFile(path.join(repo, "package.json"), "{}\n");
  writeFile(path.join(repo, "AGENTS.md"), "# Agent Instructions\n");
  writeFile(path.join(repo, ".gitignore"), ".agents/\n");
};

export const codexConfig = (assetRoot, skillName, replacements = {}) =>
  renderSourceText(fs.readFileSync(path.join(assetRoot, "config.codex-cli-all.yaml"), "utf-8"), {
    replacements: {
      "<skill>": skillName,
      "<run-name>": "run-001",
      "<run-profile>": "exploratory",
      ...replacements,
    },
  });

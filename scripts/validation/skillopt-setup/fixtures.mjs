import fs from "node:fs";
import path from "node:path";

import { renderSourceText } from "../../../incubator/skills/skill-maintenance/skillopt-setup/scripts/source-rendering.mjs";

export const seedSkillFixture = (
  directory,
  writeFile,
  { name, description, title, agents = false },
) => {
  writeFile(path.join(directory, "package.json"), "{}\n");

  if (agents) {
    writeFile(path.join(directory, "AGENTS.md"), "# Agent Instructions\n");
  }

  writeFile(path.join(directory, ".gitignore"), ".agents/\n");
  writeFile(
    path.join(directory, "incubator/skills", name, "SKILL.md"),
    `---
name: ${name}
description: ${description}
---

# ${title}
`,
  );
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

import fs from "node:fs";
import path from "node:path";

export const focusSkillSource = (root, channel, name) => {
  const source = `skills/productivity/${name}`;

  if (channel === "candidate" && !fs.existsSync(path.join(root, source, "SKILL.md"))) {
    return `incubator/${source}`;
  }

  return source;
};

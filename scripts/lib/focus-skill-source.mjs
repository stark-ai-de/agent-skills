import fs from "node:fs";
import path from "node:path";

export const publicFocusSkillSource = (name) => `skills/productivity/${name}`;

export const focusSkillSource = (root, channel, name) => {
  const source = publicFocusSkillSource(name);

  if (channel === "candidate" && !fs.existsSync(path.join(root, source, "SKILL.md"))) {
    return `incubator/${source}`;
  }

  return source;
};

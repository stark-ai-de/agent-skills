import fs from "node:fs";
import path from "node:path";

export const publicFocusSkillSource = (name) => `skills/productivity/${name}`;

export const focusSkillSource = (root, channel, name) => {
  const source = publicFocusSkillSource(name);

  if (
    channel === "candidate" &&
    !fs.lstatSync(path.join(root, source), { throwIfNoEntry: false })
  ) {
    return `incubator/${source}`;
  }

  return source;
};

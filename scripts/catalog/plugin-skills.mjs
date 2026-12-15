import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { readSkillMetadata } from "../lib/skill-metadata.mjs";

export const pluginSkillErrors = (descriptor, catalog) => {
  const members = descriptor.skills ?? [descriptor.skill];

  return members.flatMap((member) => {
    const entry =
      descriptor.name === "stark-ai-focus"
        ? { name: member, source: `skills/productivity/${member}` }
        : member;

    const skill = catalog.get(entry.source);

    if (!skill || skill.name !== entry.name || String(skill.metadata?.internal) === "true") {
      return [`Expected a standalone public skill for ${entry.name} at ${entry.source}`];
    }

    return [];
  });
};

export const validatePluginSkills = (root, files) => {
  const catalog = new Map(
    files.map((file) => {
      const directory = path.dirname(file);

      return [
        path.relative(root, directory).split(path.sep).join("/"),
        readSkillMetadata(directory),
      ];
    }),
  );

  const directory = path.join(root, "plugins");
  const errors = [];

  for (const file of readdirSync(directory).filter((name) => name.endsWith(".source.json"))) {
    const descriptor = JSON.parse(readFileSync(path.join(directory, file), "utf-8"));

    errors.push(...pluginSkillErrors(descriptor, catalog).map((error) => `${file}: ${error}`));
  }

  return errors;
};

import { pluginSourcePointers } from "../lib/plugin-source-path.mjs";
import { readPluginSource, readPluginSourceFile } from "../lib/plugin-source-reader.mjs";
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

  const read = readPluginSourceFile(root);

  return Object.keys(pluginSourcePointers(read)).flatMap((family) => {
    const { descriptor, source } = readPluginSource(read, family);

    return pluginSkillErrors(source, catalog).map((error) => `${descriptor}: ${error}`);
  });
};

import { pluginSourcePointers } from "../lib/plugin-source-path.mjs";
import { readPluginSource, readPluginSourceFile } from "../lib/plugin-source-reader.mjs";
import path from "node:path";
import Ajv2020 from "ajv/dist/2020.js";
import { publicFocusSkillSource } from "../lib/focus-skill-source.mjs";

const isText = new Ajv2020().compile({ type: "string", pattern: "\\S" });

const skillEntry = (plugin, member) => {
  if (plugin === "stark-ai-focus") {
    return isText(member) ? { name: member, source: publicFocusSkillSource(member) } : null;
  }

  return isText(member?.name) && isText(member?.source) ? member : null;
};

export const pluginSkillErrors = (descriptor, catalog) => {
  const source = descriptor ?? {};
  const singular = Object.hasOwn(source, "skill");

  if (singular && (Object.hasOwn(source, "skills") || source.name === "stark-ai-focus")) {
    return ["Unexpected singular skill field alongside skills or in a Focus descriptor"];
  }

  const members = singular ? [source.skill] : source.skills;

  if (!Array.isArray(members) || members.length === 0) {
    return ["Expected a non-empty skills array"];
  }

  return members.flatMap((member, index) => {
    const entry = skillEntry(source.name, member);

    if (!entry) {
      return [`Invalid skill entry at index ${index}`];
    }

    const record = catalog.get(entry.source);

    if (!record || record.name !== entry.name || String(record.metadata?.internal) === "true") {
      return [`Expected a standalone public skill for ${entry.name} at ${entry.source}`];
    }

    return [];
  });
};

export const validatePluginSkills = (root, records) => {
  const catalog = new Map();

  for (const record of records) {
    const source = `skills/${record.category}/${record.name}`;

    if (record.rel.split(path.sep).join("/") === `${source}/SKILL.md`) {
      catalog.set(source, record);
    }
  }

  const read = readPluginSourceFile(root);

  return Object.entries(pluginSourcePointers(read)).flatMap(([family, descriptor]) => {
    try {
      const { source } = readPluginSource(read, family);

      return pluginSkillErrors(source, catalog).map((error) => `${descriptor}: ${error}`);
    } catch (error) {
      return [`${descriptor}: ${error.message}`];
    }
  });
};

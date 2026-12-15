import { readFileSync, readdirSync } from "node:fs";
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
  const { skill, skills, name } = descriptor ?? {};

  if (skill !== undefined && (skills !== undefined || name === "stark-ai-focus")) {
    return ["Unexpected singular skill field alongside skills or in a Focus descriptor"];
  }

  const members = skill === undefined ? skills : [skill];

  if (!Array.isArray(members) || members.length === 0) {
    return ["Expected a non-empty skills array"];
  }

  return members.flatMap((member, index) => {
    const entry = skillEntry(name, member);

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

  const directory = path.join(root, "plugins");
  const errors = [];

  for (const file of readdirSync(directory).filter((name) => name.endsWith(".source.json"))) {
    let descriptor;

    try {
      descriptor = JSON.parse(readFileSync(path.join(directory, file), "utf-8"));
    } catch (error) {
      errors.push(`${file}: ${error.message}`);
      continue;
    }

    errors.push(...pluginSkillErrors(descriptor, catalog).map((error) => `${file}: ${error}`));
  }

  return errors;
};

import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import Ajv2020 from "ajv/dist/2020.js";
import { publicFocusSkillSource } from "../lib/focus-skill-source.mjs";
import { skillVisibility } from "../lib/skill-metadata.mjs";
import { formatAjvErrors } from "../lib/ajv-errors.mjs";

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

  const names = new Set();
  const sources = new Set();

  return members.flatMap((member, index) => {
    const entry = skillEntry(name, member);

    if (!entry) {
      return [`Invalid skill entry at index ${index}`];
    }

    if (names.has(entry.name) || sources.has(entry.source)) {
      return [`Duplicate skill entry at index ${index}: ${entry.name}`];
    }

    names.add(entry.name);
    sources.add(entry.source);
    const record = catalog.get(entry.source);

    if (!record || record.name !== entry.name || skillVisibility(record.metadata) !== "public") {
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
    try {
      const descriptor = JSON.parse(readFileSync(path.join(directory, file), "utf-8"));
      const schemaFile = file.replace(/\.json$/u, ".schema.json");

      if (descriptor?.$schema !== `./${schemaFile}`) {
        throw new Error(`Expected $schema to name ./${schemaFile}`);
      }

      const schema = JSON.parse(readFileSync(path.join(directory, schemaFile), "utf-8"));
      const validate = new Ajv2020({ allErrors: true, strict: true }).compile(schema);

      const diagnostics = validate(descriptor)
        ? pluginSkillErrors(descriptor, catalog)
        : formatAjvErrors(validate.errors);

      errors.push(...diagnostics.map((error) => `${file}: ${error}`));
    } catch (error) {
      errors.push(`${file}: ${error.message}`);
    }
  }

  return errors;
};

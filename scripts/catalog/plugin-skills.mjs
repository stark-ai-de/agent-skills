import { pluginSourcePointers } from "../lib/plugin-source-path.mjs";
import {
  descriptorSchemaPath,
  readPluginSource,
  readPluginSourceFile,
} from "../lib/plugin-source-reader.mjs";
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
  const source = descriptor ?? {};
  const singular = Object.hasOwn(source, "skill");

  if (singular && (Object.hasOwn(source, "skills") || source.name === "stark-ai-focus")) {
    return ["Unexpected singular skill field alongside skills or in a Focus descriptor"];
  }

  const members = singular ? [source.skill] : source.skills;

  if (!Array.isArray(members) || members.length === 0) {
    return ["Expected a non-empty skills array"];
  }

  const names = new Set();
  const sources = new Set();

  return members.flatMap((member, index) => {
    const entry = skillEntry(source.name, member);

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

  const read = readPluginSourceFile(root);

  return Object.entries(pluginSourcePointers(read)).flatMap(([family, descriptor]) => {
    try {
      const { source } = readPluginSource(read, family);
      const schemaFile = descriptorSchemaPath(descriptor);
      const schemaPointer = `./${path.posix.basename(schemaFile)}`;

      if (source.$schema !== schemaPointer) {
        throw new Error(`Expected $schema to name ${schemaPointer}`);
      }

      const schema = JSON.parse(read(schemaFile));
      const validate = new Ajv2020({ allErrors: true, strict: true }).compile(schema);

      const diagnostics = validate(source)
        ? pluginSkillErrors(source, catalog)
        : formatAjvErrors(validate.errors);

      return diagnostics.map((error) => `${descriptor}: ${error}`);
    } catch (error) {
      return [`${descriptor}: ${error.message}`];
    }
  });
};

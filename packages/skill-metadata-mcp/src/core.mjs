import { frontmatterIssues, isString, issue, mapping } from "./frontmatter.mjs";
import Ajv2020 from "ajv/dist/2020.js";
import { load, JSON_SCHEMA } from "js-yaml";
import portableSchema from "../../../scripts/vendor/agent-plugins/1.0.0/plugin.schema.json" with { type: "json" };
import nativeSchema from "../rules/openai-native-2026-10-16.schema.json" with { type: "json" };

export const LIMITS = Object.freeze({
  documentBytes: 65_536,
  requestBytes: 131_072,
  depth: 20,
  issues: 100,
});

export const RULESETS = Object.freeze({
  skill: "agent-skills-metadata-2026-10-16",
  "agent-plugins-1.0.0": "agent-plugins-1.0.0",
  "openai-native": "openai-native-metadata-2026-10-16",
});

const validators = Object.fromEntries(
  Object.entries({ "agent-plugins-1.0.0": portableSchema, "openai-native": nativeSchema }).map(
    ([format, schema]) => [format, new Ajv2020({ allErrors: true, strict: true }).compile(schema)],
  ),
);

const result = function result(ruleset, issues) {
  issues.sort((first, second) => {
    for (const key of ["path", "code", "message"]) {
      if (first[key] < second[key]) {
        return -1;
      }

      if (first[key] > second[key]) {
        return 1;
      }
    }

    return 0;
  });

  return {
    valid: issues.length === 0,
    ruleset,
    issues: issues.slice(0, LIMITS.issues),
    truncated: issues.length > LIMITS.issues,
  };
};

export const withinDepth = function withinDepth(value) {
  const pending = [[value, 0]];

  while (pending.length) {
    const [node, depth] = pending.pop();

    if (Array.isArray(node) || mapping(node)) {
      if (depth > LIMITS.depth) {
        return false;
      }

      for (const child of Object.values(node)) {
        pending.push([child, depth + 1]);
      }
    }
  }

  return true;
};

const parseDocument = function parseDocument(text, kind) {
  if (!isString(text)) {
    return { error: issue("input.type", "/", "Document must be a string.") };
  }

  if (Buffer.byteLength(text, "utf-8") > LIMITS.documentBytes) {
    return { error: issue("input.size", "/", "Document exceeds 64 KiB UTF-8.") };
  }

  let value;

  try {
    value =
      kind === "yaml"
        ? load(text, { schema: JSON_SCHEMA, maxAliases: 0, maxDepth: LIMITS.depth })
        : JSON.parse(text);
  } catch {
    return {
      error: issue(
        "input.parse",
        "/",
        kind === "yaml"
          ? "Expected one YAML document without aliases or custom tags, within the nesting limit."
          : "Expected valid JSON.",
      ),
    };
  }

  if (!mapping(value)) {
    return { error: issue("input.mapping", "/", "Document must be an object mapping.") };
  }

  return withinDepth(value)
    ? { value }
    : { error: issue("input.depth", "/", "Document exceeds the nesting limit.") };
};

export const validateSkillMetadata = function validateSkillMetadata({
  frontmatter,
  directory_name,
}) {
  const { value, error } = parseDocument(frontmatter, "yaml");

  if (error) {
    return result(RULESETS.skill, [error]);
  }

  return result(RULESETS.skill, frontmatterIssues(value, directory_name));
};

export const validatePluginManifest = function validatePluginManifest({ manifest_json, format }) {
  if (!Object.hasOwn(validators, format)) {
    return result("unsupported", [
      issue("manifest.format", "/format", "Select agent-plugins-1.0.0 or openai-native."),
    ]);
  }

  const { value, error } = parseDocument(manifest_json, "json");

  if (error) {
    return result(RULESETS[format], [error]);
  }

  const validate = validators[format];
  validate(value);

  const issues = (validate.errors ?? []).map((validationError) =>
    issue(
      `schema.${validationError.keyword}`,
      validationError.instancePath || "/",
      validationError.message,
    ),
  );

  return result(RULESETS[format], issues);
};

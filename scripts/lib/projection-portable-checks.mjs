import fs from "node:fs";
import path from "node:path";
import Ajv2020 from "ajv/dist/2020.js";
import { lstatOrNull } from "./projection-paths.mjs";
import {
  PINNED_AGENT_PLUGINS_SCHEMA_PATH,
  PINNED_AGENT_PLUGINS_MCP_SCHEMA_PATH,
} from "./release-descriptor-paths.mjs";
import { pluginIdentity } from "./release-descriptor.mjs";
import { validateRuntimeArtifact } from "./ssh-runtime-artifact.mjs";

const GENERATED_ROOT_FILES = new Set([
  "LICENSE",
  "README.md",
  "SOURCE-MANIFEST.json",
  "plugin.json",
  "mcp.json",
]);

export const validatePortableMcpConfiguration = function validatePortableMcpConfiguration(
  root,
  configuration,
) {
  const schema = JSON.parse(
    fs.readFileSync(path.join(root, PINNED_AGENT_PLUGINS_MCP_SCHEMA_PATH), "utf-8"),
  );

  const validator = new Ajv2020({ allErrors: true, strict: true }).compile(schema);

  return validator(configuration)
    ? []
    : validator.errors.map((error) => `mcp.json${error.instancePath || ""}: ${error.message}`);
};

const checkPluginSchema = function checkPluginSchema(resolvedRoot, targetRoot, errors) {
  let manifest;

  try {
    manifest = JSON.parse(fs.readFileSync(path.join(targetRoot, "plugin.json"), "utf-8"));
    const schemaPath = path.join(resolvedRoot, PINNED_AGENT_PLUGINS_SCHEMA_PATH);
    const schema = JSON.parse(fs.readFileSync(schemaPath, "utf-8"));
    const validator = new Ajv2020({ allErrors: true, strict: true }).compile(schema);

    if (!validator(manifest)) {
      errors.push(
        ...validator.errors.map(
          (error) => `plugin.json${error.instancePath || ""}: ${error.message}`,
        ),
      );
    }
  } catch (error) {
    errors.push(`portable plugin.json: ${error.message}`);
  }

  return manifest;
};

const checkRuntime = function checkRuntime(resolvedRoot, targetRoot, runtime, errors) {
  const mcpPath = path.join(targetRoot, "mcp.json");

  if (runtime || fs.existsSync(mcpPath)) {
    try {
      const configuration = JSON.parse(fs.readFileSync(mcpPath, "utf-8"));
      errors.push(...validatePortableMcpConfiguration(resolvedRoot, configuration));
    } catch (error) {
      errors.push(`portable mcp.json: ${error.message}`);
    }
  }

  if (runtime) {
    try {
      validateRuntimeArtifact(path.join(targetRoot, "runtime"), runtime.artifact);
    } catch (error) {
      errors.push(`portable runtime: ${error.message}`);
    }
  }
};

const checkRootEntries = function checkRootEntries(targetRoot, runtime, errors) {
  for (const entry of fs.readdirSync(targetRoot, { withFileTypes: true })) {
    const relative = entry.name;

    if (GENERATED_ROOT_FILES.has(relative)) {
      continue;
    }

    if (relative === "skills" && entry.isDirectory()) {
      continue;
    }

    if (relative === "runtime" && entry.isDirectory() && runtime) {
      continue;
    }

    errors.push(`portable projection contains unexpected root entry: ${relative}`);
  }
};

const checkSkillRoots = function checkSkillRoots(targetRoot, expectedRoots, errors) {
  const skillsRoot = path.join(targetRoot, "skills");

  if (!lstatOrNull(skillsRoot)?.isDirectory()) {
    errors.push("portable projection is missing skills/");

    return;
  }

  const actualRoots = new Set(
    fs.readdirSync(skillsRoot, { withFileTypes: true }).map((entry) => `skills/${entry.name}`),
  );

  for (const expected of expectedRoots) {
    if (!actualRoots.has(expected)) {
      errors.push(`portable projection is missing ${expected}/`);
    }
  }

  for (const actual of actualRoots) {
    if (!expectedRoots.has(actual)) {
      errors.push(`unexpected portable skill root: ${actual}/`);
    }
  }
};

const checkRequiredFiles = function checkRequiredFiles(targetRoot, errors) {
  for (const file of ["LICENSE", "README.md", "SOURCE-MANIFEST.json"]) {
    const stat = lstatOrNull(path.join(targetRoot, file));

    if (!stat?.isFile() || stat.isSymbolicLink()) {
      errors.push(`portable projection is missing regular ${file}`);
    }
  }
};

const checkIdentity = function checkIdentity(resolvedRoot, manifest, errors) {
  try {
    const identity = pluginIdentity(resolvedRoot);

    if (manifest?.name !== identity.name || manifest?.version !== identity.version) {
      errors.push("[REL-001] portable plugin.json identity must match the release descriptor");
    }
  } catch (error) {
    errors.push(`[REL-001] ${error.message}`);
  }
};

export const portableContentErrors = function portableContentErrors(root, targetRoot, bundle) {
  const errors = [];
  const manifest = checkPluginSchema(root, targetRoot, errors);
  const runtime = bundle.mcp?.find((entry) => entry.targets.includes("portable"));
  const expectedRoots = new Set(bundle.skills.map((entry) => `skills/${entry.name}`));

  checkRuntime(root, targetRoot, runtime, errors);
  checkRootEntries(targetRoot, runtime, errors);
  checkSkillRoots(targetRoot, expectedRoots, errors);
  checkRequiredFiles(targetRoot, errors);
  checkIdentity(root, manifest, errors);

  return errors;
};

import { readJsonFile as readJson } from "./json-file.mjs";
import fs from "node:fs";
import path from "node:path";

import { checkBundleSchema } from "./bundle-contract-schema.mjs";
import { relativePosix } from "./bundle-skill-paths.mjs";
import { validateBundleSemantics } from "./bundle-contract-semantics.mjs";

import { membershipFromSource } from "./release-descriptor.mjs";
import { descriptorSchemaPath, developerDescriptorPath } from "./plugin-source-reader.mjs";

const moduleRoot = path.resolve(import.meta.dirname, "../..");

export const EXPECTED_CODEX_SKILL_SOURCES = [
  "skills/codex-operations/codex-memory-curator",
  "skills/codex-operations/codex-spec-interviewer",
  "skills/engineering-workflows/animated-readme-logo",
  "skills/engineering-workflows/architecture-compass",
  "skills/engineering-workflows/architecture-zoom",
  "skills/engineering-workflows/code-quality",
  "skills/engineering-workflows/codegraph-ast-grep",
  "skills/engineering-workflows/drawio-diagrams",
  "skills/engineering-workflows/telegram-serverless",
  "skills/engineering-workflows/karakeep-knowledge",
  "skills/skill-maintenance/jev-capability-advisor",
  "skills/engineering-workflows/visual-reports",
];

const OPENAI_PRODUCTS = new Set(["CHAT", "CODEX"]);

const resolveRoot = function resolveRoot(root = moduleRoot) {
  return path.resolve(root);
};

const findBundleFiles = function findBundleFiles(root = moduleRoot) {
  const sourcePath = path.join(resolveRoot(root), developerDescriptorPath(root));

  if (!fs.existsSync(sourcePath) || !fs.lstatSync(sourcePath).isFile()) {
    return [];
  }

  return [sourcePath];
};

const bundleMembership = (source) =>
  source !== null && Object(source) === source && !Array.isArray(source)
    ? membershipFromSource(source)
    : null;

export const validateBundleFile = function validateBundleFile(
  root = moduleRoot,
  bundleFile = developerDescriptorPath(root),
) {
  const resolvedRoot = resolveRoot(root);
  const relativeBundleFile = relativePosix(resolvedRoot, path.resolve(resolvedRoot, bundleFile));
  const errors = [];
  let source;

  try {
    source = readJson(path.join(resolvedRoot, relativeBundleFile));
  } catch (error) {
    return { bundle: null, errors: [error.message] };
  }

  const validSchema = checkBundleSchema(resolvedRoot, source, relativeBundleFile, errors);

  const bundle = bundleMembership(source);

  if (validSchema && bundle) {
    validateBundleSemantics(
      {
        root: resolvedRoot,
        bundle,
        bundleFile: relativeBundleFile,
        allowedProducts: OPENAI_PRODUCTS,
        expectedSources: EXPECTED_CODEX_SKILL_SOURCES,
      },
      errors,
    );
  }

  return { bundle: errors.length === 0 ? bundle : null, errors };
};

const checkReadmeMembership = function checkReadmeMembership(resolvedRoot, errors) {
  const readmePath = path.join(resolvedRoot, "README.md");

  if (fs.existsSync(readmePath)) {
    const readme = fs.readFileSync(readmePath, "utf-8");

    if (
      /Each bundle contains[\s\S]{0,240}(?:category|every public skill|all public)/iu.test(readme)
    ) {
      errors.push("README.md must not claim category/all-public bundle membership inference");
    }
  }
};

export const validateAllBundles = function validateAllBundles(root = moduleRoot) {
  const resolvedRoot = resolveRoot(root);
  const errors = [];
  const bundleFiles = findBundleFiles(resolvedRoot);
  const relative = developerDescriptorPath(resolvedRoot);
  const bundleIds = new Set();

  if (!fs.existsSync(path.join(resolvedRoot, relative))) {
    errors.push(`${relative} is missing`);
  }

  if (!fs.existsSync(path.join(resolvedRoot, descriptorSchemaPath(relative)))) {
    errors.push(`${descriptorSchemaPath(relative)} is missing`);
  }

  if (bundleFiles.length === 0) {
    errors.push("plugin source: no membership file found");
  }

  for (const bundleFile of bundleFiles) {
    const relativeBundleFile = relativePosix(resolvedRoot, bundleFile);
    const result = validateBundleFile(resolvedRoot, relativeBundleFile);
    errors.push(...result.errors);

    if (result.bundle) {
      if (bundleIds.has(result.bundle.id)) {
        errors.push(`${relativeBundleFile}: duplicate bundle id ${result.bundle.id}`);
      }

      bundleIds.add(result.bundle.id);
    }
  }

  checkReadmeMembership(resolvedRoot, errors);

  return { errors, bundleFiles };
};

export const loadValidatedBundle = function loadValidatedBundle(
  root = moduleRoot,
  bundleFile = developerDescriptorPath(root),
) {
  const result = validateBundleFile(root, bundleFile);

  if (result.errors.length > 0 || !result.bundle) {
    throw new Error(result.errors.join("\n"));
  }

  return result.bundle;
};

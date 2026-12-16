import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import Ajv2020 from "ajv/dist/2020.js";
import { load as parseYaml } from "js-yaml";
import { validateOpenAiYaml } from "../lib/openai-contract.mjs";
import { isPublicDnsHostname } from "../lib/openai-listing-url.mjs";
import { pluginSourcePath } from "../lib/plugin-source-path.mjs";
import { descriptorSchemaPath, readPluginSourceFile } from "../lib/plugin-source-reader.mjs";
import { assertInside } from "../lib/projection-paths.mjs";

export const ADS_PLUGIN_SOURCE = "plugin-sources/stark-ai-ads/source.json";

export const adsDescriptorPath = (root) =>
  pluginSourcePath(readPluginSourceFile(root), "stark-ai-ads");

const validator = new Ajv2020({ allErrors: true, strict: true });
const validatePathText = validator.compile({ type: "string" });
const validateDescription = validator.compile({ type: "string", pattern: "\\S" });

export const regularFile = function regularFile(root, relative) {
  if (
    !validatePathText(relative) ||
    path.posix.isAbsolute(relative) ||
    relative.includes("\\") ||
    relative.split("/").some((part) => !part || part === "." || part === "..")
  ) {
    throw new Error("Plugin source path must be a contained POSIX path");
  }

  const absolute = path.resolve(root, relative);
  assertInside(root, absolute);

  if (!fs.lstatSync(absolute).isFile()) {
    throw new Error(`Plugin source is not a regular file: ${relative}`);
  }

  return fs.readFileSync(absolute);
};

export const publicHttpsUrl = function publicHttpsUrl(
  value,
  label,
  { allowFragment = false } = {},
) {
  let url;

  try {
    url = new URL(value);
  } catch {
    throw new Error(`${label} requires a public HTTPS URL`);
  }

  const forbiddenParts = [url.username, url.password, url.search, allowFragment ? "" : url.hash];

  if (
    url.protocol !== "https:" ||
    forbiddenParts.some(Boolean) ||
    !isPublicDnsHostname(url.hostname)
  ) {
    throw new Error(
      `${label} must use a public HTTPS DNS hostname without credentials, queries or placeholders`,
    );
  }

  return url;
};

const validatePng = function validatePng(bytes, label) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  if (
    bytes.length < 24 ||
    bytes.length > 5 * 1024 * 1024 ||
    !bytes.subarray(0, 8).equals(signature)
  ) {
    throw new Error(`${label} must be a PNG of at most 5 MiB`);
  }

  const width = bytes.readUInt32BE(16);
  const height = bytes.readUInt32BE(20);

  if (width !== height || width < 48 || width > 4096) {
    throw new Error(`${label} must be square and between 48 and 4096 pixels`);
  }
};

const validateCanonicalSkill = (root, source, errors) => {
  const skillText = regularFile(root, `${source.skill.source}/SKILL.md`).toString("utf-8");
  const header = /^---\r?\n(?<frontmatter>[\s\S]*?)\r?\n---(?:\r?\n|$)/u.exec(skillText);

  if (header) {
    const metadata = parseYaml(header.groups.frontmatter);

    if (metadata?.name !== source.skill.name || !validateDescription(metadata.description)) {
      errors.push("Canonical Ads skill name/description does not match the plugin source");
    }
  } else {
    errors.push("Canonical Ads skill requires YAML frontmatter");
  }

  regularFile(root, `${source.skill.source}/agents/openai.yaml`);
  errors.push(...validateOpenAiYaml(root, source.skill));

  const metadata = parseYaml(
    regularFile(root, `${source.skill.source}/agents/openai.yaml`).toString("utf-8"),
  );

  if (!metadata.policy?.products?.includes("CHAT")) {
    errors.push("Canonical Ads metadata must enable CHAT for the ChatGPT plugin");
  }
};

export const validateAdsPluginSource = function validateAdsPluginSource(root = process.cwd()) {
  const errors = [];
  let source;

  try {
    const descriptor = adsDescriptorPath(root);
    const schema = JSON.parse(regularFile(root, descriptorSchemaPath(descriptor)));
    const validateSchema = new Ajv2020({ allErrors: true, strict: true }).compile(schema);

    source = JSON.parse(regularFile(root, descriptor));

    if (!validateSchema(source)) {
      return {
        source,
        errors: validateSchema.errors.map(
          (item) => `Ads source${item.instancePath}: ${item.message}`,
        ),
      };
    }

    if (source.output !== `dist/openai/${source.name}-${source.version}.zip`) {
      errors.push("Ads output must match its independent identity and version");
    }

    for (const [name, value] of Object.entries(source.urls)) {
      publicHttpsUrl(value, name, { allowFragment: true });
    }

    for (const [name, relative] of Object.entries(source.assets)) {
      validatePng(regularFile(root, relative), name);
    }

    validateCanonicalSkill(root, source, errors);
  } catch (error) {
    errors.push(error.message);
  }

  return { source, errors };
};

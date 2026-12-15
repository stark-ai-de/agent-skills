import { focusSkillSource } from "../lib/focus-skill-source.mjs";
import { isPublicDnsHostname } from "../lib/openai-listing-url.mjs";
import crypto from "node:crypto";

import path from "node:path";
import { parseArgs } from "node:util";
import { pathToFileURL } from "node:url";
import Ajv2020 from "ajv/dist/2020.js";
import { pluginRegistryPath } from "../lib/plugin-source-path.mjs";
import { descriptorSchemaPath, focusDescriptorPath } from "../lib/plugin-source-reader.mjs";
import { optionalReleaseEndpoints } from "../lib/optional-release-endpoints.mjs";
import { listTrackedSourceFiles } from "../lib/git-source-files.mjs";
import { writeZipStoreV1 } from "../lib/reproducible-archive.mjs";
import { generateProfileEntries } from "../focus-profiles/generate.mjs";
import {
  addAssets,
  canonicalSkill,
  metadataEntries,
  sourceFile,
  verifyGeneratedProfiles,
} from "./focus-package-content.mjs";

const readFocusDescriptor = (root, descriptor) => {
  const schemaPath = descriptorSchemaPath(descriptor);

  for (const file of [pluginRegistryPath, descriptor, schemaPath]) {
    listTrackedSourceFiles(root, path.join(root, file), file);
  }

  const schema = JSON.parse(sourceFile(root, schemaPath));
  const checkDescriptor = new Ajv2020({ strict: true }).compile(schema);
  const source = JSON.parse(sourceFile(root, descriptor));

  if (!checkDescriptor(source)) {
    throw new Error(`Invalid Focus descriptor: ${JSON.stringify(checkDescriptor.errors)}`);
  }

  return source;
};

const json = (value) => Buffer.from(`${JSON.stringify(value, null, 2)}\n`);
const digest = (data) => crypto.createHash("sha256").update(data).digest("hex");
const schemaRoot = "https://agent-plugins.org/schemas/1.0.0";
const assets = ["logo.png", "logo-dark.png", "composer-icon.png", "composer-icon-dark.png"];

export const qualifiedUrl = (value) => {
  const url = new URL(value);
  const credentialsOrSuffix = [url.username, url.password, url.search, url.hash].some(Boolean);

  if (
    [url.protocol !== "https:", credentialsOrSuffix, !isPublicDnsHostname(url.hostname)].some(
      Boolean,
    )
  ) {
    throw new Error("Focus requires a public HTTPS endpoint");
  }

  return url.href;
};

const assertPublicDemo = (channel, demo) => {
  if (channel === "public" && !demo) {
    throw new Error("Focus public packaging requires a reviewer-accessible demo recording");
  }
};

const validatePackageOptions = (channel, target) => {
  if (!["candidate", "public"].includes(channel)) {
    throw new Error("Unknown Focus channel");
  }

  if (!["portable", "openai"].includes(target)) {
    throw new Error("Unknown Focus package target");
  }
};

export const buildFocusEntries = async ({
  root = process.cwd(),
  channel = "candidate",
  target = "portable",
  endpoint,
}) => {
  validatePackageOptions(channel, target);
  const url = qualifiedUrl(endpoint);
  const descriptor = focusDescriptorPath(root);
  const source = readFocusDescriptor(root, descriptor);

  assertPublicDemo(channel, source.review.demo_recording_url);

  const entries = metadataEntries({ root, source, url, json, schemaRoot, target });

  for (const name of source.skills) {
    entries.push(...canonicalSkill(root, channel, name));
  }

  const generated = await generateProfileEntries(root, {
    skillRoot: path.join(root, focusSkillSource(root, channel, "focus-mode")),
  });

  verifyGeneratedProfiles(entries, generated);
  addAssets(entries, root, assets);

  const files = Object.fromEntries(
    entries
      .map((entry) => [entry.path, digest(entry.data)])
      .toSorted(([left], [right]) => left.localeCompare(right)),
  );

  entries.push({
    path: "source-manifest.json",
    data: json({
      name: source.name,
      version: source.version,
      channel,
      descriptorSha256: digest(sourceFile(root, descriptor)),
      files,
    }),
  });

  return entries;
};

export const packageFocus = async ({
  root = process.cwd(),
  channel = "candidate",
  target = "portable",
  endpoint = optionalReleaseEndpoints.focus,
  output,
}) => {
  const source = JSON.parse(sourceFile(root, focusDescriptorPath(root)));
  const entries = await buildFocusEntries({ root, channel, target, endpoint });

  const suffix = target === "openai" ? "-openai" : "";

  return writeZipStoreV1({
    entries,
    output:
      output ?? path.join(root, "dist/openai", `${source.name}-${source.version}${suffix}.zip`),
  });
};

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const { values } = parseArgs({
    options: {
      channel: { type: "string" },
      target: { type: "string" },
      output: { type: "string" },
      endpoint: { type: "string" },
    },
  });

  console.log(JSON.stringify(await packageFocus(values)));
}

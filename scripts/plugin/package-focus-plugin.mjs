import crypto from "node:crypto";
import net from "node:net";
import path from "node:path";
import { parseArgs } from "node:util";
import { pathToFileURL } from "node:url";
import Ajv2020 from "ajv/dist/2020.js";
import retainedReaders from "../../packages/focus-mcp/resources/retained.json" with { type: "json" };
import { readAttestedReceipt } from "../../packages/focus-mcp/scripts/component-receipt.mjs";
import qualificationSchema from "../../plugins/stark-ai-focus.qualification.schema.json" with { type: "json" };
import schema from "../../plugins/stark-ai-focus.source.schema.json" with { type: "json" };
import { listTrackedSourceFiles } from "../lib/git-index.mjs";
import { encodeZipStoreV1, writeZipStoreV1 } from "../lib/reproducible-archive.mjs";
import { generateProfileEntries } from "../focus-profiles/generate.mjs";
import {
  addAssets,
  canonicalSkill,
  metadataEntries,
  sourceFile,
  verifyGeneratedProfiles,
} from "./focus-package-content.mjs";

const checkDescriptor = new Ajv2020({ strict: true }).compile(schema);

const checkQualification = new Ajv2020({
  strict: true,
  formats: {
    date: {
      validate: (value) =>
        /^\d{4}-\d{2}-\d{2}$/u.test(value) && Number.isFinite(Date.parse(`${value}T00:00:00Z`)),
    },
    "date-time": { validate: (value) => Number.isFinite(Date.parse(value)) },
  },
}).compile(qualificationSchema);

const json = (value) => Buffer.from(`${JSON.stringify(value, null, 2)}\n`);
const digest = (data) => crypto.createHash("sha256").update(data).digest("hex");
const schemaRoot = "https://agent-plugins.org/schemas/1.0.0";
const assets = ["logo.png", "logo-dark.png", "composer-icon.png", "composer-icon-dark.png"];

export const qualifiedUrl = (value) => {
  const url = new URL(value);
  const hostname = url.hostname.replaceAll(/^\[|\]$/gu, "");

  const reserved =
    /(?:^|\.)(?:localhost|local|internal|invalid|test|example)\.?$/iu.test(hostname) ||
    /(?:^|\.)example\.(?:com|org|net)\.?$/iu.test(hostname);

  const credentialsOrSuffix = [url.username, url.password, url.search, url.hash].some(Boolean);

  const invalidHost = [
    !hostname.includes("."),
    net.isIP(hostname) !== 0,
    reserved,
    hostname.endsWith("."),
  ].some(Boolean);

  if ([url.protocol !== "https:", credentialsOrSuffix, invalidHost].some(Boolean)) {
    throw new Error("Focus requires a qualified public HTTPS endpoint");
  }

  return url.href;
};

export const validateQualificationRecord = (record) => {
  if (
    !checkQualification(record) ||
    record.resourceDigest !== `sha256:${retainedReaders[record.resourceUri]}`
  ) {
    throw new Error("Missing Reader deployment qualification evidence");
  }

  const endpoint = qualifiedUrl(record.endpoint);

  if (record.endpoint !== endpoint || new URL(endpoint).pathname !== "/mcp") {
    throw new Error("Missing Reader deployment qualification evidence");
  }

  return { endpoint };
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
  const descriptor = "plugins/stark-ai-focus.source.json";
  listTrackedSourceFiles(root, path.join(root, descriptor), descriptor);
  const source = JSON.parse(sourceFile(root, descriptor));

  if (!checkDescriptor(source)) {
    throw new Error(`Invalid Focus descriptor: ${JSON.stringify(checkDescriptor.errors)}`);
  }

  assertPublicDemo(channel, source.review.demo_recording_url);

  const entries = metadataEntries({ root, source, url, json, schemaRoot, target });

  for (const name of source.skills) {
    entries.push(...canonicalSkill(root, channel, name));
  }

  const generated = await generateProfileEntries(root, {
    skillRoot: path.join(
      root,
      `${channel === "candidate" ? "incubator/" : ""}skills/productivity/focus-mode`,
    ),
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
  evidence,
  output,
  expectedDigest,
}) => {
  const record = readAttestedReceipt(evidence, "deployment");
  const source = JSON.parse(sourceFile(root, "plugins/stark-ai-focus.source.json"));
  const { endpoint } = validateQualificationRecord(record);
  const entries = await buildFocusEntries({ root, channel, target, endpoint });

  if (expectedDigest && digest(encodeZipStoreV1(entries)) !== expectedDigest) {
    throw new Error("Focus release digest differs from approved ZIP");
  }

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
      evidence: { type: "string" },
    },
  });

  if (!values.evidence) {
    throw new Error("Supply --evidence <qualified deployment record.json>");
  }

  console.log(JSON.stringify(await packageFocus(values)));
}

import { adsPluginMetadataEntries, adsSourceManifestEntry } from "./ads-plugin-manifests.mjs";
import {
  adsDescriptorPath,
  publicHttpsUrl,
  regularFile,
  validateAdsPluginSource,
} from "./ads-plugin-source.mjs";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";

import Ajv2020 from "ajv/dist/2020.js";
import { assertNoUntrackedReleaseInputs } from "../lib/git-index.mjs";
import { descriptorSchemaPath } from "../lib/plugin-source-reader.mjs";
import { listTrackedSourceFiles } from "../lib/git-source-files.mjs";
import { assertInside } from "../lib/projection-paths.mjs";
import { encodeZipStoreV1, writeZipStoreV1 } from "../lib/reproducible-archive.mjs";

const validateClientId = new Ajv2020({ strict: true }).compile({
  type: "string",
  pattern: "^[A-Za-z0-9._-]{1,128}$",
});

const digest = (bytes) => crypto.createHash("sha256").update(bytes).digest("hex");
const json = (value) => Buffer.from(`${JSON.stringify(value, null, 2)}\n`);

const deploymentConfiguration = function deploymentConfiguration(
  source,
  serverUrl,
  oauthClientId,
  oauthClientMode,
) {
  const endpoint = publicHttpsUrl(serverUrl, "--server-url");

  if (endpoint.pathname !== "/mcp") {
    throw new Error("--server-url must use the service's /mcp endpoint");
  }

  if (oauthClientMode === "dcr") {
    if (oauthClientId !== undefined) {
      throw new Error("DCR cannot be combined with a provided OAuth client ID");
    }

    return { serverUrl: endpoint.href, origin: endpoint.origin, clientMode: "dcr" };
  }

  if (oauthClientMode !== undefined && oauthClientMode !== "provided") {
    throw new Error("--oauth-client-mode must be provided or dcr");
  }

  const clientId = oauthClientId === undefined ? source.oauthClientId : oauthClientId;

  if (!validateClientId(clientId)) {
    throw new Error(
      "OAuth client ID must contain 1-128 letters, digits, dots, underscores or hyphens",
    );
  }

  return { serverUrl: endpoint.href, clientId, origin: endpoint.origin };
};

export const buildAdsPluginEntries = function buildAdsPluginEntries({
  root: inputRoot = process.cwd(),
  serverUrl,
  oauthClientId,
  oauthClientMode,
} = {}) {
  const root = path.resolve(inputRoot);
  const { source, errors } = validateAdsPluginSource(root);

  if (errors.length) {
    throw new Error(errors.join("\n"));
  }

  const descriptor = adsDescriptorPath(root);
  const deployment = deploymentConfiguration(source, serverUrl, oauthClientId, oauthClientMode);
  assertNoUntrackedReleaseInputs(root, [
    "plugin-sources/registry.json",
    descriptor,
    descriptorSchemaPath(descriptor),
    source.skill.source,
    ...Object.values(source.assets),
    "LICENSE",
  ]);
  const skillEntries = [];

  for (const file of listTrackedSourceFiles(
    root,
    path.join(root, source.skill.source),
    source.skill.source,
  )) {
    const relative = `${source.skill.source}/${file.relative}`;
    skillEntries.push({
      path: `skills/${source.skill.name}/${file.relative}`,
      data: regularFile(root, relative),
      mode: file.mode,
    });
  }

  const entries = [...skillEntries, ...adsPluginMetadataEntries(root, source, deployment, json)];

  entries.push(
    adsSourceManifestEntry(entries, source, deployment, {
      digest,
      json,
      sourceSha256: digest(regularFile(root, descriptor)),
    }),
  );

  return { entries, source, deployment };
};

export const packageAdsPlugin = function packageAdsPlugin({
  root: inputRoot = process.cwd(),
  output,
  ...options
} = {}) {
  const root = path.resolve(inputRoot);
  const { entries, source, deployment } = buildAdsPluginEntries({ root, ...options });
  const canonical = path.resolve(root, source.output);
  const preview = canonical.replace(/\.zip$/u, "-dcr-preview.zip");
  const destination = path.resolve(output ?? (deployment.clientMode === "dcr" ? preview : canonical));

  if (deployment.clientMode === "dcr" && destination === canonical) {
    throw new Error("DCR preview cannot overwrite the canonical Ads plugin archive");
  }

  if (path.extname(destination) !== ".zip") {
    throw new Error("Ads plugin output must be a .zip file");
  }

  const relative = path.relative(root, destination);

  if (relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative)) {
    assertInside(path.join(root, "dist/openai"), destination);
  }

  assertInside(path.parse(destination).root, destination);

  return writeZipStoreV1({ entries, output: destination });
};

export const validateAdsPluginArchive = function validateAdsPluginArchive({
  root = process.cwd(),
  archive,
  ...options
} = {}) {
  try {
    const expected = encodeZipStoreV1(buildAdsPluginEntries({ root, ...options }).entries);
    const actual = fs.readFileSync(archive);

    return {
      errors: expected.equals(actual)
        ? []
        : [
            "Ads plugin archive differs from the canonical source and explicit deployment configuration",
          ],
    };
  } catch (error) {
    return { errors: [error.message] };
  }
};

const readAdsOption = (name, value, allowed, values) => {
  if (!allowed.has(name)) {
    throw new Error("Unknown Ads plugin option; use --help");
  }

  if (Object.hasOwn(values, name)) {
    throw new Error(`Repeated option: ${name}`);
  }

  if (!value || value.startsWith("--")) {
    throw new Error(`${name} requires a value`);
  }

  values[name] = value;
};

export const parseAdsPluginArgs = function parseAdsPluginArgs(argv, { validation = false } = {}) {
  const allowed = new Set([
    "--root",
    "--server-url",
    "--oauth-client-id",
    "--oauth-client-mode",
    validation ? "--archive" : "--output",
  ]);

  const values = {};

  for (let index = 0; index < argv.length; index += 1) {
    const name = argv[index];

    if (name === "--help") {
      values.help = true;

      continue;
    }

    readAdsOption(name, argv[index + 1], allowed, values);
    index += 1;
  }

  return {
    root: values["--root"] ?? process.cwd(),
    serverUrl: values["--server-url"],
    oauthClientId: values["--oauth-client-id"],
    oauthClientMode: values["--oauth-client-mode"],
    output: values["--output"],
    archive: values["--archive"],
    help: values.help ?? false,
  };
};

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) {
  try {
    const args = parseAdsPluginArgs(process.argv.slice(2));

    if (args.help) {
      console.log(
        "Usage: node scripts/plugin/package-ads-plugin.mjs --server-url HTTPS_MCP_URL [--oauth-client-id ID | --oauth-client-mode dcr] [--root PATH] [--output PATH.zip]\nWrites a deterministic plugin ZIP; requires tracked canonical sources. Does not deploy, connect or publish.",
      );
    } else {
      const result = packageAdsPlugin(args);
      console.log(
        `Packaged independent Ads API by stark AI candidate: ${result.output}\nSHA-256: ${result.sha256}\nBytes: ${result.bytes}\nRemote service availability and public submission remain unverified.`,
      );
    }
  } catch (error) {
    console.error(`Ads plugin packaging failed: ${error.message}`);
    process.exitCode = 1;
  }
}

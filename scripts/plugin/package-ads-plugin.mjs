import {
  ADS_PLUGIN_SOURCE,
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
import { listTrackedSourceFiles } from "../lib/git-source-files.mjs";
import { assertInside } from "../lib/projection-paths.mjs";
import { encodeZipStoreV1, writeZipStoreV1 } from "../lib/reproducible-archive.mjs";

const validateClientId = new Ajv2020({ strict: true }).compile({
  type: "string",
  pattern: "^[A-Za-z0-9._-]{1,128}$",
});
const digest = (bytes) => crypto.createHash("sha256").update(bytes).digest("hex");
const json = (value) => Buffer.from(`${JSON.stringify(value, null, 2)}\n`);

const deploymentConfiguration = function deploymentConfiguration(source, serverUrl, oauthClientId) {
  const endpoint = publicHttpsUrl(serverUrl, "--server-url");

  if (endpoint.pathname !== "/mcp") {
    throw new Error("--server-url must use the service's /mcp endpoint");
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
} = {}) {
  const root = path.resolve(inputRoot);
  const { source, errors } = validateAdsPluginSource(root);

  if (errors.length) {
    throw new Error(errors.join("\n"));
  }

  const deployment = deploymentConfiguration(source, serverUrl, oauthClientId);
  assertNoUntrackedReleaseInputs(root, [
    ADS_PLUGIN_SOURCE,
    "plugins/stark-ai-ads.source.schema.json",
    source.skill.source,
    ...Object.values(source.assets),
    "LICENSE",
  ]);
  const entries = [];

  for (const file of listTrackedSourceFiles(
    root,
    path.join(root, source.skill.source),
    source.skill.source,
  )) {
    const relative = `${source.skill.source}/${file.relative}`;
    entries.push({
      path: `skills/${source.skill.name}/${file.relative}`,
      data: regularFile(root, relative),
      mode: file.mode,
    });
  }

  const manifest = {
    name: source.name,
    version: source.version,
    description: source.description,
    author: { name: source.author },
    homepage: source.urls.website,
    repository: "https://github.com/stark-ai-de/agent-skills",
    license: "Apache-2.0",
    keywords: ["advertising", "openai-ads", "campaigns", "reporting"],
    skills: "./skills/",
    mcpServers: "./.mcp.json",
    interface: {
      displayName: source.displayName,
      shortDescription: source.shortDescription,
      longDescription: source.description,
      developerName: source.author,
      category: source.category,
      capabilities: source.capabilities,
      defaultPrompt: source.starterPrompts,
      websiteURL: source.urls.website,
      privacyPolicyURL: source.urls.privacyPolicy,
      termsOfServiceURL: source.urls.termsOfService,
      supportURL: source.urls.support,
      logo: "./assets/logo.png",
      logoDark: "./assets/logo-dark.png",
      composerIcon: "./assets/composer-icon.png",
      composerIconDark: "./assets/composer-icon-dark.png",
      brandColor: "#0021C7",
      brandColorDark: "#7FA0FF",
    },
    extensions: {
      "com.openai": {
        onboardingSkill: `./skills/${source.skill.name}/SKILL.md`,
        review: source.review,
        publication: source.publication,
      },
    },
  };

  const mcp = {
    mcpServers: {
      "openai-ads": {
        url: deployment.serverUrl,
        extensions: {
          "com.openai": {
            auth: {
              type: "oauth",
              client: {
                mode: "provided",
                clientId: deployment.clientId,
                tokenEndpointAuthMethod: "none",
              },
              authorizationServerBase: deployment.origin,
              authorizationUrl: `${deployment.origin}/oauth/authorize`,
              tokenUrl: `${deployment.origin}/oauth/token`,
              resource: deployment.serverUrl,
              baseScopes: ["ads:read", "offline_access"],
              defaultScopes: ["ads:read", "ads:write", "offline_access"],
            },
          },
        },
      },
    },
  };

  entries.push(
    { path: ".codex-plugin/plugin.json", data: json(manifest) },
    { path: ".mcp.json", data: json(mcp) },
    { path: "assets/logo.png", data: regularFile(root, source.assets.logo) },
    { path: "assets/logo-dark.png", data: regularFile(root, source.assets.logoDark) },
    { path: "assets/composer-icon.png", data: regularFile(root, source.assets.composerIcon) },
    {
      path: "assets/composer-icon-dark.png",
      data: regularFile(root, source.assets.composerIconDark),
    },
    { path: "LICENSE", data: regularFile(root, "LICENSE") },
    {
      path: "README.md",
      data: Buffer.from(
        `# ${source.displayName}\n\n${source.description}\n\nThis generated package contains the unchanged canonical ${source.skill.name} skill and the OAuth-enabled remote MCP connection at ${deployment.serverUrl}.\n\nThe server is deployed separately; installing this archive does not deploy it. Configure the public client ${deployment.clientId} with the exact callback URL displayed by the OpenAI connection flow.\n\nPackage checks do not establish service availability, Ads account access, completed review or public publication. See ${source.urls.website}.\n`,
      ),
    },
  );

  const files = entries
    .map((entry) => ({
      path: entry.path,
      sha256: digest(entry.data),
      byteLength: entry.data.length,
      mode: entry.mode === 0o755 ? "0755" : "0644",
    }))
    .toSorted((a, b) => Buffer.from(a.path).compare(Buffer.from(b.path)));

  entries.push({
    path: "SOURCE-MANIFEST.json",
    data: json({
      schemaVersion: 1,
      plugin: source.name,
      version: source.version,
      archiveProfile: "zip-store-v1",
      sourceSha256: digest(regularFile(root, ADS_PLUGIN_SOURCE)),
      serverUrl: deployment.serverUrl,
      oauthClientId: deployment.clientId,
      deploymentVerified: false,
      files,
    }),
  });

  return { entries, source, deployment };
};

export const packageAdsPlugin = function packageAdsPlugin({
  root: inputRoot = process.cwd(),
  output,
  ...options
} = {}) {
  const root = path.resolve(inputRoot);
  const { entries, source } = buildAdsPluginEntries({ root, ...options });
  const destination = path.resolve(output ?? path.join(root, source.output));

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

export const parseAdsPluginArgs = function parseAdsPluginArgs(argv, { validation = false } = {}) {
  const allowed = new Set([
    "--root",
    "--server-url",
    "--oauth-client-id",
    validation ? "--archive" : "--output",
  ]);

  const values = {};

  for (let index = 0; index < argv.length; index += 1) {
    const name = argv[index];

    if (name === "--help") {
      values.help = true;
      continue;
    }

    if (!allowed.has(name)) {
      throw new Error("Unknown Ads plugin option; use --help");
    }

    if (Object.hasOwn(values, name)) {
      throw new Error(`Repeated option: ${name}`);
    }

    index += 1;
    const value = argv[index];

    if (!value || value.startsWith("--")) {
      throw new Error(`${name} requires a value`);
    }

    values[name] = value;
  }

  return {
    root: values["--root"] ?? process.cwd(),
    serverUrl: values["--server-url"],
    oauthClientId: values["--oauth-client-id"],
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
        "Usage: node scripts/plugin/package-ads-plugin.mjs --server-url HTTPS_MCP_URL [--oauth-client-id ID] [--root PATH] [--output PATH.zip]\nWrites a deterministic plugin ZIP; requires tracked canonical sources. Does not deploy, connect or publish.",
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

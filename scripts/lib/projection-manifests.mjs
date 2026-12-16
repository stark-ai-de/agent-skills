import { canonicalJson, hashBytes } from "./canonical-json.mjs";
import { loadValidatedBundle } from "./bundle-contract.mjs";
import { readOpenAiListing } from "./openai-listing.mjs";
import { comparePosixPaths } from "./projection-tree.mjs";
import { developerDescriptorPath } from "./plugin-source-reader.mjs";
import { pluginIdentity } from "./release-descriptor.mjs";
import {
  packageAuthorName,
  publicRepositoryUrl,
  readRepoPackage,
} from "./release-package-metadata.mjs";

const PORTABLE_PLUGIN_SCHEMA = "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json";

export const packageTreeHash = function packageTreeHash(files) {
  const ordered = files.toSorted((left, right) => comparePosixPaths(left.path, right.path));
  const parts = [];

  for (const file of ordered) {
    const mode = file.mode === "0755" ? "0755" : "0644";
    parts.push(
      Buffer.from(mode, "utf-8"),
      Buffer.from([0]),
      Buffer.from(String(file.byteLength), "utf-8"),
      Buffer.from([0]),
      Buffer.from(file.sha256, "utf-8"),
      Buffer.from([0]),
      Buffer.from(file.path, "utf-8"),
      Buffer.from([0]),
    );
  }

  return hashBytes(Buffer.concat(parts));
};

const nonblankText = function nonblankText(value) {
  return (
    Object.getPrototypeOf(value ?? false) === String.prototype &&
    value === String(value) &&
    Boolean(value.trim())
  );
};

const requireText = function requireText(value, message) {
  if (!nonblankText(value)) {
    throw new Error(message);
  }
};

const listingAuthorUrl = function listingAuthorUrl(value) {
  return nonblankText(value) ? { url: value.trim() } : {};
};

const listingWebsite = function listingWebsite(listing) {
  const website = listing.plugin?.urls?.website;

  requireText(website, "listing plugin.urls.website is required for the portable manifest");

  return website;
};

export const portableManifest = function portableManifest(root) {
  const identity = pluginIdentity(root);
  const listing = readOpenAiListing(root);
  const bundle = loadValidatedBundle(root);

  const description = bundle.mcp?.some((entry) => entry.targets.includes("portable"))
    ? "Reviewed developer skills and local SSH management: a reusable TypeScript library, authenticated local API, terminal viewer and MCP tools. SSH targets require explicit local credential, host-trust and capability setup."
    : listing.plugin?.longDescription;

  requireText(
    description,
    "listing source plugin.longDescription is required for the portable manifest",
  );

  const packageJson = readRepoPackage(root);
  const authorName = listing.publisher?.legalName ?? packageAuthorName(packageJson);
  const authorUrl = listingAuthorUrl(packageJson.author?.url);
  const repository = publicRepositoryUrl(packageJson);

  requireText(authorName, "listing publisher.legalName or package.json author.name is required");
  const website = listingWebsite(listing);
  requireText(packageJson.license, "package.json license is required for the portable manifest");
  requireText(repository, "package.json repository is required for the portable manifest");

  return {
    $schema: PORTABLE_PLUGIN_SCHEMA,
    name: identity.name,
    version: identity.version,
    description,
    author: {
      name: authorName,
      ...authorUrl,
    },
    homepage: website,
    repository,
    license: packageJson.license,
    keywords: ["developer-tools", "agent-skills", "codex", "documentation", "harness-first"],
  };
};

export const generatedReadme = function generatedReadme({ kind, bundle, root }) {
  const identity = pluginIdentity(root);
  const projectionName = kind === "portable" ? "portable Agent Plugin" : "OpenAI-native adapter";

  const clientGuidance =
    kind === "portable"
      ? `Use \`${identity.portableProjection}/\` only with a client that supports the portable Agent Plugins contract.`
      : "Use this OpenAI-native `.codex-plugin` package only with a client that requires that native layout. It is generated at package time and is not a committed repository tree.";

  const runtimeDescription =
    kind === "portable" && bundle.mcp?.some((entry) => entry.targets.includes("portable"))
      ? "It also bundles a local SSH management MCP and background API. Node 24.18 or newer is required. Run `node runtime/cli.mjs help` for local setup. No SSH connection is opened until a specific approved target is requested. Credentials and grants are configured locally; MCP tools cannot grant permissions or submit credentials. State uses the native operating-system user's state directory and remains separate between Windows and WSL. Terminal sessions belong to the daemon, independently of the agent process. No telemetry or analytics is bundled."
      : "It has no shared backend, bundled MCP server, telemetry or analytics.";

  return `# ${bundle.displayName}

${projectionName} generated from the explicit \`${developerDescriptorPath(root)}\` allowlist.

This package contains ${bundle.skills.length} developer workflows. ${runtimeDescription}
Jev Capability Advisor optionally
sends supplied task text and public capability cards to TypeSafe using your own
API key; offline candidate inspection needs no network or credentials.
Telegram Serverless uses the official CLI for authorized Telegram operations.
Deployments and remote tests send selected code, assets or test inputs to Telegram
and can change live data or send bot messages; installation alone starts none.
Canonical skill content remains maintained under
\`skills/<category>/<skill>/\`; this ${kind} copy is generated and must not be edited
as a source.

${clientGuidance}
Standalone skill installation remains available from the repository through
\`npx skills@latest\`.
`;
};

export const buildSourceManifest = function buildSourceManifest({
  root,
  bundle,
  kind,
  manifestFiles,
}) {
  const files = manifestFiles.toSorted((left, right) => comparePosixPaths(left.path, right.path));
  const identity = pluginIdentity(root);

  return {
    schemaVersion: 1,
    projection: kind,
    bundleHash: hashBytes(Buffer.from(canonicalJson(bundle))),
    plugin: {
      id: identity.name,
      version: identity.version,
    },
    bundle: {
      id: bundle.id,
      displayName: bundle.displayName,
      skills: bundle.skills.map(({ name, source }) => ({ name, source })),
      mcp: (bundle.mcp ?? []).filter((entry) => entry.targets.includes(kind)),
    },
    treeHash: packageTreeHash(files),
    archiveProfile: identity.archiveProfile,
    files,
  };
};

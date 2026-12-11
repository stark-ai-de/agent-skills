import Ajv2020 from "ajv/dist/2020.js";
/**
 * Pure listing identity and catalog derivations shared by Node and site code.
 *
 * Keep filesystem access, schema validation, and portal-specific checks in the
 * callers. This module is deliberately limited to values derived from the
 * repository's author-maintained plugin identity source.
 */

const ajv = new Ajv2020();
const isString = ajv.compile({ type: "string" });
const isObject = ajv.compile({ anyOf: [{ type: "object" }, { type: "array" }] });

export const listingIdentityFromSource = function listingIdentityFromSource(source) {
  if (!isObject(source)) {
    throw new TypeError("listing identity source must be an object");
  }

  return {
    pluginId: source.pluginId,
    displayName: source.displayName,
    version: source.version,
    bundleId: source.id,
    listingId: source.listingId,
    outputs: source.outputs,
  };
};

export const listingArtifactPaths = function listingArtifactPaths(identity) {
  const pluginId = identity?.pluginId;
  const listingId = identity?.listingId;
  const displayName = identity?.displayName;
  const portableProjection = identity?.outputs?.portableProjection;

  if (
    ![pluginId, listingId, displayName, portableProjection].every(
      (value) => isString(value) && value.trim(),
    )
  ) {
    throw new TypeError("listing identity is missing required catalog derivation fields");
  }

  return {
    listing: `docs/listing/openai/${listingId}.json`,
    firstPublication: `docs/listing/openai/${listingId}-first-publication.md`,
    portableTarget: portableProjection,
    retiredOpenAiAdapter: `adapters/openai/${pluginId}`,
    marketplaceName: `${pluginId}-local`,
    marketplaceDisplayName: `${displayName} (local portable plugin)`,
    adapterFixtureName: `${pluginId}-openai-adapter-test`,
    adapterFixtureDisplayName: `${displayName} (isolated OpenAI adapter)`,
  };
};

const rawRepositoryUrl = function rawRepositoryUrl(repository) {
  if (isString(repository)) {
    return repository;
  }

  if (isObject(repository)) {
    return repository.url;
  }
};

export const publicRepositoryUrl = function publicRepositoryUrl(repository) {
  const raw = rawRepositoryUrl(repository);

  return !isString(raw) || !raw.trim()
    ? undefined
    : raw
        .trim()
        .replace(/^git\+/u, "")
        .replace(/\/+$/u, "")
        .replace(/\.git$/u, "");
};

const validRepositorySegment = function validRepositorySegment(value) {
  return isString(value) && /^[A-Za-z0-9_.-]+$/u.test(value) && value !== "." && value !== "..";
};

const isGitHubRepositoryUrl = (parsed) => {
  const allowedProtocol = ["https:", "http:", "git:", "ssh:"].includes(parsed.protocol);
  const validSshUser = parsed.protocol !== "ssh:" || !parsed.username || parsed.username === "git";

  return [
    allowedProtocol,
    parsed.hostname.toLowerCase() === "github.com",
    !parsed.password,
    !parsed.port,
    !parsed.search,
    !parsed.hash,
    validSshUser,
    !(["https:", "http:", "git:"].includes(parsed.protocol) && parsed.username),
  ].every(Boolean);
};

const repositorySlugFromUrl = (normalized) => {
  let parsed;

  try {
    parsed = new URL(normalized);
  } catch {
    return;
  }

  if (!isGitHubRepositoryUrl(parsed)) {
    return;
  }

  const segments = parsed.pathname.replace(/\/+$/u, "").split("/").filter(Boolean);

  if (segments.length !== 2) {
    return;
  }

  const [owner, repositorySegment] = segments;
  const repositoryName = repositorySegment.replace(/\.git$/u, "");

  return [owner, repositoryName].every(validRepositorySegment)
    ? `${owner}/${repositoryName}`
    : undefined;
};

export const githubRepositorySlug = function githubRepositorySlug(repository) {
  const raw = rawRepositoryUrl(repository);

  if (!isString(raw) || !raw.trim()) {
    return;
  }

  const normalized = raw.trim().replace(/^git\+/u, "");

  const scp = /^git@github\.com:(?<owner>[^/]+)\/(?<repositoryName>[^/]+?)(?:\.git)?\/?$/u.exec(
    normalized,
  );

  if (scp) {
    const { owner, repositoryName } = scp.groups;

    return [owner, repositoryName].every(validRepositorySegment)
      ? `${owner}/${repositoryName}`
      : undefined;
  }

  return repositorySlugFromUrl(normalized);
};

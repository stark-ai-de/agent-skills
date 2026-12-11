import { spawnSync } from "node:child_process";
import path from "node:path";
import process from "node:process";

const scriptDirectory = import.meta.dirname;
const repositoryRoot = path.resolve(scriptDirectory, "../..");
const githubApiOptions = ["api", "-H", "Accept: application/vnd.github+json"];

const commandResult = (command, args) => {
  const result = spawnSync(command, args, {
    cwd: repositoryRoot,
    encoding: "utf-8",
    stdio: ["ignore", "pipe", "pipe"],
  });

  if (result.error) {
    throw result.error;
  }

  return result;
};

const parseCommandJson = (output, errorPrefix) => {
  try {
    return JSON.parse(output);
  } catch (error) {
    throw new Error(`${errorPrefix}: ${error.message}`, { cause: error });
  }
};

export const commandJson = (command, args) => {
  const result = commandResult(command, args);

  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(" ")} failed: ${result.stderr.trim()}`);
  }

  return parseCommandJson(result.stdout, `${command} returned invalid JSON`);
};

export const ghApiJson = (endpoint, { allowNotFound = false } = {}) => {
  const result = commandResult("gh", [...githubApiOptions, endpoint]);

  if (result.status !== 0) {
    if (allowNotFound && /HTTP 404/u.test(result.stderr)) {
      return null;
    }

    throw new Error(`GitHub API failed for ${endpoint}: ${result.stderr.trim()}`);
  }

  return parseCommandJson(result.stdout, `GitHub returned invalid JSON for ${endpoint}`);
};

export const ghApiPages = (endpoint) => {
  const pages = commandJson("gh", [...githubApiOptions, "--paginate", "--slurp", endpoint]);

  if (!Array.isArray(pages)) {
    throw new TypeError(`GitHub pagination failed for ${endpoint}`);
  }

  return pages.flatMap((page) => (Array.isArray(page) ? page : []));
};

export const repositoryFile = (
  repository,
  relativePath,
  revision,
  { allowNotFound = false } = {},
) => {
  const encodedPath = relativePath.split("/").map(encodeURIComponent).join("/");

  const response = ghApiJson(`repos/${repository}/contents/${encodedPath}?ref=${revision}`, {
    allowNotFound,
  });

  if (response === null && allowNotFound) {
    return null;
  }

  const { type, sha, encoding, content } = response ?? {};

  if (
    ![
      type === "file",
      /^[0-9a-f]{40}$/u.test(sha ?? ""),
      encoding === "base64",
      Object.prototype.toString.call(content) === "[object String]",
    ].every(Boolean)
  ) {
    throw new Error(`${relativePath} is not an exact repository file at ${revision}`);
  }

  return {
    blobSha: sha,
    text: Buffer.from(content.replaceAll("\n", ""), "base64").toString("utf-8"),
  };
};

export const releasePleaseProvenance = (repository, releaseOriginSha, expectedAppId) => {
  const result = commandResult(process.execPath, [
    path.join(scriptDirectory, "verify-release-please-merge.mjs"),
    "--repository",
    repository,
    "--commit",
    releaseOriginSha,
    "--expected-app-id",
    expectedAppId,
    "--json",
  ]);

  if (result.status !== 0) {
    throw new Error(`release origin provenance failed: ${result.stderr.trim()}`);
  }

  return parseCommandJson(result.stdout, "release origin provenance returned invalid JSON");
};

import { spawnSync } from "node:child_process";
import process from "node:process";
import { resolveTagCommit } from "../lib/github-release-reconciliation.mjs";

const failureDetail = (stderr, binary) =>
  (binary ? stderr?.toString("utf-8") : stderr)?.trim() ?? "";

export const commandResult = function commandResult(
  command,
  args,
  { binary = false, allowFailure = false } = {},
) {
  const result = spawnSync(command, args, {
    cwd: process.cwd(),
    encoding: binary ? null : "utf-8",
    maxBuffer: 128 * 1024 * 1024,
    stdio: ["ignore", "pipe", "pipe"],
  });

  if (result.error) {
    throw result.error;
  }

  if (result.status !== 0 && !allowFailure) {
    throw new Error(`${command} ${args.join(" ")} failed: ${failureDetail(result.stderr, binary)}`);
  }

  return result;
};

export const ghJson = function ghJson(args) {
  const result = commandResult("gh", args);

  try {
    return JSON.parse(result.stdout);
  } catch (error) {
    throw new Error(`GitHub API returned invalid JSON: ${error.message}`, { cause: error });
  }
};

const missingGitHubResource = function missingGitHubResource(result) {
  const detail = `${result.stderr ?? ""}\n${result.stdout ?? ""}`;

  return /(?:HTTP\s+404|status\s+code\s+404|not found)/iu.test(detail);
};

export const readTagIdentity = function readTagIdentity({ repository, tag }) {
  const endpoint = `repos/${repository}/git/ref/tags/${encodeURIComponent(tag)}`;
  const result = commandResult("gh", ["api", endpoint], { allowFailure: true });

  if (result.status !== 0) {
    if (missingGitHubResource(result)) {
      return null;
    }

    throw new Error(`Could not read release tag: ${(result.stderr ?? "").trim()}`);
  }

  let object;

  try {
    ({ object } = JSON.parse(result.stdout));
  } catch (error) {
    throw new Error(`Release tag response is invalid: ${error.message}`, { cause: error });
  }

  return {
    annotated: object?.type === "tag",
    commit: resolveTagCommit(
      object,
      (tagObjectSha) => ghJson(["api", `repos/${repository}/git/tags/${tagObjectSha}`]).object,
    ),
  };
};

export const readMatchingRelease = function readMatchingRelease({ repository, tag }) {
  const pages = ghJson([
    "api",
    "--paginate",
    "--slurp",
    `repos/${repository}/releases?per_page=100`,
  ]);

  const releases = pages.flatMap((page) => (Array.isArray(page) ? page : []));
  const matches = releases.filter((release) => release?.tag_name === tag);

  return matches.length > 1
    ? { ambiguous: true, release: null }
    : { ambiguous: false, release: matches[0] ?? null };
};

export const readLatestRelease = function readLatestRelease(repository) {
  const result = commandResult("gh", ["api", `repos/${repository}/releases/latest`], {
    allowFailure: true,
  });

  if (result.status !== 0) {
    if (missingGitHubResource(result)) {
      return null;
    }

    throw new Error(`Could not read latest release: ${(result.stderr ?? "").trim()}`);
  }

  let release;

  try {
    release = JSON.parse(result.stdout);
  } catch (error) {
    throw new Error(`Latest release response is invalid: ${error.message}`, { cause: error });
  }

  return { id: release.id, tagName: release.tag_name };
};

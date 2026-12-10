import { spawnSync } from "node:child_process";

export const parseGitHubJson = (text, errorPrefix) => {
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new Error(`${errorPrefix}: ${error.message}`, { cause: error });
  }
};

export const githubApiJson = (endpoint, { failurePrefix, invalidJsonPrefix }) => {
  const result = spawnSync("gh", ["api", endpoint], {
    encoding: "utf-8",
    stdio: ["ignore", "pipe", "pipe"],
  });

  if (result.error) {
    throw result.error;
  }

  if (result.status !== 0) {
    throw new Error(`${failurePrefix}: ${result.stderr.trim()}`);
  }

  return parseGitHubJson(result.stdout, invalidJsonPrefix);
};

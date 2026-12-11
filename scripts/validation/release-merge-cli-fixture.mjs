import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const verifier = fileURLToPath(
  new URL("../release/verify-release-please-merge.mjs", import.meta.url),
);

const githubStub = `#!/bin/sh
for endpoint do :; done
printf '%s\\n' "$endpoint" >> "$RELEASE_MERGE_FIXTURE_DIR/calls"
case "$endpoint" in
  */commits/*/pulls) response=associated ;;
  */pulls/*/commits\\?per_page=100) response=commits ;;
  */pulls/*) response=pull ;;
  */commits/*) response=merge ;;
  *) exit 99 ;;
esac
cat "$RELEASE_MERGE_FIXTURE_DIR/$response.json"
`;

export const mergeResponses = () => {
  const pull = {
    number: 123,
    title: "chore(release): release 1.2.3",
    merged_at: "2026-01-01T12:00:00Z",
    merge_commit_sha: "a".repeat(40),
    base: { ref: "main" },
    head: {
      sha: "c".repeat(40),
      ref: "release-please--branches--main--components--example",
      repo: { full_name: "example/repository" },
    },
    user: {
      id: 7,
      type: "Bot",
      login: "release-fixture[bot]",
      html_url: "https://github.com/apps/release-fixture",
      avatar_url: "https://avatars.githubusercontent.com/in/42?v=4",
    },
  };

  const commit = {
    sha: pull.head.sha,
    author: { login: pull.user.login },
    committer: { login: "web-flow" },
    parents: [{ sha: "b".repeat(40) }],
    commit: {
      author: { name: pull.user.login, email: `7+${pull.user.login}@users.noreply.github.com` },
      committer: { name: "GitHub", email: "noreply@github.com" },
      message: pull.title,
      verification: { verified: true, reason: "valid" },
    },
  };

  return { pull, associated: [pull], commits: [[commit]], merge: { parents: commit.parents } };
};

export const runMergeCli = (responses, args) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "release-merge-cli-"));

  try {
    for (const [name, value] of Object.entries(responses)) {
      fs.writeFileSync(path.join(directory, `${name}.json`), JSON.stringify(value));
    }

    fs.writeFileSync(path.join(directory, "gh"), githubStub, { mode: 0o755 });
    const output = path.join(directory, "output");

    const result = spawnSync(
      process.execPath,
      [
        verifier,
        "--repository",
        "example/repository",
        "--expected-app-id",
        "42",
        "--json",
        "--github-output",
        ...args,
      ],
      {
        encoding: "utf-8",
        timeout: 10_000,
        env: {
          ...process.env,
          PATH: `${directory}${path.delimiter}${process.env.PATH}`,
          GITHUB_OUTPUT: output,
          RELEASE_MERGE_FIXTURE_DIR: directory,
        },
      },
    );

    return {
      ...result,
      githubOutput: fs.existsSync(output) ? fs.readFileSync(output, "utf-8") : "",
      calls: fs.readFileSync(path.join(directory, "calls"), "utf-8").trim().split("\n"),
    };
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
};

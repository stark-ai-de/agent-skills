import assert from "node:assert/strict";
import {
  FORWARD_RELEASE as config,
  githubReader,
  verifyForwardState,
} from "../release/prepare-forward-release.mjs";

import { runForwardCases, test } from "./forward-release-case-runner.mjs";

const prefix = `repos/${config.repository}`;
const candidateSha = "a".repeat(40);

const fixture = function fixture() {
  return {
    [`${prefix}/branches/main`]: { protected: true, commit: { sha: candidateSha } },
    [`${prefix}/compare/${config.abandonedSha}...${candidateSha}`]: { status: "ahead" },
    [`${prefix}/releases/latest`]: { tag_name: "v0.25.1", draft: false, prerelease: false },
    [`${prefix}/git/ref/tags/v0.25.1`]: { object: { type: "commit", sha: config.baselineSha } },
    [`${prefix}/git/ref/tags/v0.25.2`]: null,
    [`${prefix}/releases/tags/v0.25.2`]: null,
    [`${prefix}/git/ref/tags/v0.25.3`]: null,
    [`${prefix}/releases/tags/v0.25.3`]: null,
    [`${prefix}/pulls/118`]: {
      state: "closed",
      merged_at: "2026-09-28T14:39:08Z",
      merge_commit_sha: config.abandonedSha,
      base: { ref: "main" },
      title: "chore(release): release 0.25.2",
      labels: [],
    },
  };
};

const verify = async function verify(state = fixture(), overrides = {}) {
  return verifyForwardState({
    read: async (endpoint) => {
      assert.ok(Object.hasOwn(state, endpoint), `unmocked endpoint: ${endpoint}`);

      return state[endpoint];
    },
    candidateSha,
    rootPackage: { version: "0.25.2" },
    manifest: { ".": "0.25.2" },
    ...overrides,
  });
};

test("exact unpublished incident with a retired pending label is eligible", async () => verify());

test("annotated baseline tag is peeled before comparison", async () => {
  const state = fixture();
  state[`${prefix}/git/ref/tags/v0.25.1`].object = { type: "tag", sha: "b".repeat(40) };
  state[`${prefix}/git/tags/${"b".repeat(40)}`] = {
    object: { type: "commit", sha: config.baselineSha },
  };
  await verify(state);
});

for (const [name, mutate] of [
  [
    "unprotected main",
    (s) => {
      s[`${prefix}/branches/main`].protected = false;
    },
  ],
  [
    "moved main",
    (s) => {
      s[`${prefix}/branches/main`].commit.sha = "b".repeat(40);
    },
  ],
  [
    "diverged history",
    (s) => {
      s[`${prefix}/compare/${config.abandonedSha}...${candidateSha}`].status = "diverged";
    },
  ],
  [
    "new latest release",
    (s) => {
      s[`${prefix}/releases/latest`].tag_name = "v0.25.3";
    },
  ],
  [
    "draft baseline",
    (s) => {
      s[`${prefix}/releases/latest`].draft = true;
    },
  ],
  [
    "prerelease baseline",
    (s) => {
      s[`${prefix}/releases/latest`].prerelease = true;
    },
  ],
  [
    "retargeted baseline",
    (s) => {
      s[`${prefix}/git/ref/tags/v0.25.1`].object.sha = candidateSha;
    },
  ],
  [
    "unmerged origin",
    (s) => {
      s[`${prefix}/pulls/118`].merged_at = null;
    },
  ],
  [
    "wrong origin commit",
    (s) => {
      s[`${prefix}/pulls/118`].merge_commit_sha = candidateSha;
    },
  ],
  [
    "wrong origin title",
    (s) => {
      s[`${prefix}/pulls/118`].title = "unrelated";
    },
  ],
  [
    "pending origin",
    (s) => {
      s[`${prefix}/pulls/118`].labels = [{ name: "autorelease: pending" }];
    },
  ],
  [
    "falsely tagged origin",
    (s) => {
      s[`${prefix}/pulls/118`].labels = [{ name: "autorelease: tagged" }];
    },
  ],
]) {
  test(`rejects ${name}`, async () => {
    const state = fixture();
    mutate(state);
    await assert.rejects(verify(state));
  });
}

for (const version of ["0.25.2", "0.25.3"]) {
  for (const resource of ["git/ref/tags", "releases/tags"]) {
    test(`rejects existing ${resource}/v${version}`, async () => {
      const state = fixture();
      state[`${prefix}/${resource}/v${version}`] = {};
      await assert.rejects(verify(state));
    });
  }
}

test("forward lane cannot be reused after the root manifest advances", async () => {
  await assert.rejects(verify(fixture(), { manifest: { ".": "0.25.3" } }));
  await assert.rejects(verify(fixture(), { rootPackage: { version: "0.25.3" } }));
});

for (const status of [401, 403, 429, 500]) {
  test(`HTTP ${status} is not absence`, async () => {
    const read = githubReader("test", async () => ({ status, ok: false }));
    await assert.rejects(read(`${prefix}/releases/tags/v0.25.2`, true));
  });
}

test("only optional 404 is absence and all probes are GET-only", async () => {
  const read = githubReader("test", async (url, options) => {
    assert.equal(options.method, "GET");
    assert.equal(options.redirect, "error");
    assert.ok(url.startsWith(`https://api.github.com/${prefix}/`));

    return { status: 404, ok: false };
  });

  assert.equal(await read(`${prefix}/releases/tags/v0.25.2`, true), null);
  await assert.rejects(read(`${prefix}/branches/main`));
  await assert.rejects(read("repos/another/repo/releases/latest", true));
});

test("network errors fail closed", async () => {
  const read = githubReader("test", async () => {
    throw new Error("network");
  });

  await assert.rejects(read(`${prefix}/releases/tags/v0.25.2`, true), /network/u);
});

test("preview is permitted before retiring the pending release, but apply is not", async () => {
  const state = fixture();
  state[`${prefix}/pulls/118`].labels = [{ name: "autorelease: pending" }];
  await verify(state, { allowPending: true });
  await assert.rejects(verify(state));
});

await import("./forward-release-producer-cases.mjs");

await import("./forward-release-workflow-cases.mjs");

await runForwardCases();

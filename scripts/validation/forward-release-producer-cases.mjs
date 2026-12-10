import assert from "node:assert/strict";
import {
  configureForwardManifest,
  prepareForwardRelease,
} from "../release/prepare-forward-release.mjs";
import { test } from "./forward-release-case-runner.mjs";

class FixtureVersion {
  constructor(value) {
    this.value = value;
  }
  toString() {
    return this.value;
  }
  static parse(value) {
    return new FixtureVersion(value);
  }
}

const producer = function producer() {
  const calls = [];

  const pull = {
    title: "chore(release): release 0.25.3",
    version: "0.25.3",
    draft: true,
    headRefName: "release-please--branches--main--components--agent-skills",
  };

  const manifest = {
    repositoryConfig: {
      ".": { releaseType: "node", changelogType: "github", skipGithubRelease: true },
    },
    releasedVersions: { ".": FixtureVersion.parse("0.25.2") },
    buildPullRequests: () => {
      calls.push("plan");

      return Promise.resolve([pull]);
    },
    createPullRequests: () => {
      calls.push("create-pr");

      return Promise.resolve([{ number: 119 }]);
    },
    createReleases: () => Promise.reject(new Error("publication is forbidden")),
  };

  const library = {
    VERSION: "17.11.2",
    Manifest: {
      fromManifest: (...args) =>
        Promise.resolve().then(() => {
          assert.deepEqual(args.slice(1), [
            "main",
            "release-please-config.json",
            ".release-please-manifest.json",
          ]);

          return manifest;
        }),
    },
  };

  return {
    calls,
    pull,
    manifest,
    library,
    github: {},
    verify: () => {
      calls.push("verify");

      return Promise.resolve();
    },
  };
};

test("default plan is read-only and preserves source manifest path", async () => {
  const p = producer();
  await prepareForwardRelease(p);
  assert.deepEqual(p.calls, ["verify", "plan", "verify"]);
  assert.equal(p.manifest.releasedVersions["."].toString(), "0.25.1");
  assert.equal(p.manifest.repositoryConfig["."].releaseAs, "0.25.3");
});

test("apply delegates only PR generation after two fresh checks", async () => {
  const p = producer();
  const result = await prepareForwardRelease({ ...p, apply: true });
  assert.equal(result.number, 119);
  assert.deepEqual(p.calls, ["verify", "plan", "verify", "create-pr"]);
});

test("dependency drift cannot activate the override", () => {
  const p = producer();
  p.library.VERSION = "18.0.0";
  assert.throws(() => configureForwardManifest(p.manifest, p.library));
});

test("unsafe producer configuration fails closed", () => {
  const p = producer();
  p.manifest.repositoryConfig["."].skipGithubRelease = false;
  assert.throws(() => configureForwardManifest(p.manifest, p.library));
});

test("unexpected generated candidate is not written", async () => {
  const p = producer();
  p.pull.draft = false;
  await assert.rejects(prepareForwardRelease({ ...p, apply: true }));
  assert.ok(!p.calls.includes("create-pr"));
});

test("state drift after preview blocks creation", async () => {
  const p = producer();
  let checks = 0;
  p.verify = () => {
    checks += 1;

    return checks === 2 ? Promise.reject(new Error("main moved")) : Promise.resolve();
  };

  await assert.rejects(prepareForwardRelease({ ...p, apply: true }), /main moved/u);
  assert.ok(!p.calls.includes("create-pr"));
});

test("upstream entry point need not export Version", async () => {
  const p = producer();
  assert.equal(Object.hasOwn(p.library, "Version"), false);
  await prepareForwardRelease(p);
  assert.equal(p.manifest.releasedVersions["."].toString(), "0.25.1");
});

test("a wrong-cased skipGitHubRelease field cannot replace the upstream contract", () => {
  const p = producer();
  p.manifest.repositoryConfig["."].skipGitHubRelease = true;
  delete p.manifest.repositoryConfig["."].skipGithubRelease;
  assert.throws(() => configureForwardManifest(p.manifest, p.library));
});

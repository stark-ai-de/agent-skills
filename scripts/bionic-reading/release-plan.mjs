import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { compareReleaseVersions } from "../lib/release-version-policy.mjs";
import valid from "semver/functions/valid.js";
import { extractChangelogReleaseNotes } from "../lib/release-changelog.mjs";

const component = "packages/bionic-reading";
const manifestFile = `${component}/package.json`;
const stateFile = `${component}/src/install/state.ts`;
const changelogFile = `${component}/CHANGELOG.md`;
const runtimeLine = /^export const RUNTIME_VERSION = "(?<version>[^"]+)";$/mu;
const revision = /^[a-f0-9]{40}$/u;

export const git = (root, ...args) =>
  execFileSync("git", args, { cwd: root, encoding: "utf-8", stdio: ["ignore", "pipe", "pipe"] });

export const readAt = (root, commit, file) => git(root, "show", `${commit}:${file}`);
export const runtimeVersion = (source) => runtimeLine.exec(source)?.groups.version;

export const readReleaseSource = ({ root, commit, version }) => {
  assert.match(commit ?? "", revision, "Supply the full source commit");
  assert.equal(git(root, "rev-parse", "HEAD").trim(), commit, "Source commit differs from HEAD");
  assert.match(version ?? "", /^\d+\.\d+\.\d+$/u, "Supply a stable component version");
  assert.equal(valid(version), version, "Invalid component version");
  assert.notEqual(version, "0.0.0", "A placeholder component version cannot be released");

  const manifest = readAt(root, commit, manifestFile);
  const state = readAt(root, commit, stateFile);
  const changelog = readAt(root, commit, changelogFile);
  assert.equal(
    runtimeVersion(state),
    JSON.parse(manifest).version,
    "Runtime version differs from manifest",
  );

  return { manifest, state, changelog };
};

const proposeManifest = (source, version) => {
  const pkg = JSON.parse(source);
  assert.equal(pkg.name, "@stark-ai-de/bionic-reading");
  assert.ok(
    compareReleaseVersions(version, pkg.version) >= 0,
    "A component release cannot downgrade the runtime",
  );

  const proposed = source.replace(
    /^(?<prefix>[ \t]*"version"[ \t]*:[ \t]*")[^"]+"/mu,
    `$<prefix>${version}"`,
  );

  assert.deepEqual(
    JSON.parse(proposed),
    { ...pkg, version },
    "Cannot isolate the manifest version",
  );

  return proposed;
};

const proposeChangelog = (source, version) => {
  const notes = extractChangelogReleaseNotes(source, "Unreleased");
  assert.ok(notes, "Commit component release notes under ## Unreleased");
  assert.equal(
    extractChangelogReleaseNotes(source, version),
    null,
    "Version already has release notes",
  );
  assert.match(source, /^## Unreleased$/mu, "Expected component Unreleased heading");

  return source.replace(/^## Unreleased$/mu, `## Unreleased\n\n## ${version}`);
};

const renderDiff = (changes) => {
  const directory = fs.mkdtempSync(path.join(tmpdir(), "bionic-release-plan-"));

  try {
    for (const [file, before, after] of changes) {
      for (const [prefix, contents] of [
        ["a", before],
        ["b", after],
      ]) {
        const target = path.join(directory, prefix, file);
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, contents);
      }
    }

    const result = spawnSync(
      "git",
      ["diff", "--no-index", "--no-prefix", "--no-color", "--no-ext-diff", "a", "b"],
      {
        cwd: directory,
        encoding: "utf-8",
      },
    );

    assert.equal(result.status, 1, result.stderr || "Expected a package release diff");

    return result.stdout;
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
};

export const planRuntimeRelease = ({ root, commit, version }) => {
  const { manifest, state, changelog } = readReleaseSource({ root, commit, version });

  return renderDiff([
    [manifestFile, manifest, proposeManifest(manifest, version)],
    [stateFile, state, state.replace(runtimeLine, `export const RUNTIME_VERSION = "${version}";`)],
    [changelogFile, changelog, proposeChangelog(changelog, version)],
  ]);
};

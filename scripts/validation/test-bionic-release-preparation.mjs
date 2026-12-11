import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { planRuntimeRelease } from "../bionic-reading/release-plan.mjs";
import { prepareRuntimeRelease } from "../bionic-reading/prepare-release.mjs";

const component = "packages/bionic-reading";
const name = "@stark-ai-de/bionic-reading";
const version = "1.2.3";
const tag = `bionic-reading-v${version}`;
const report = "skill-evals/bionic-reading/runs/fixture.md";
const evidencePath = `skill-evals/bionic-reading/releases/${version}.json`;

const cell = {
  agent: "pi",
  version: "1.7.0",
  strategy: "renderer",
  qualifiedCapability: "assistant display",
  os: "Linux x64",
  profileMode: "disposable",
};

const matrix = {
  schemaVersion: 1,
  capabilities: [{ ...cell, evidence: "native-qualified" }],
  nativeQualified: [cell],
};

const manifest = {
  name,
  version,
  private: false,
  repository: { type: "git", url: "git+https://github.com/stark-ai-de/agent-skills.git" },
};

const catalog = {
  "plugins/stark-ai-developer.source.json": JSON.stringify({
    pluginId: "stark-ai-developer",
    version: "1.0.0",
    skills: [],
  }),
  "package.json": JSON.stringify({ name: "catalog", version: "0.37.0" }),
  ".release-please-manifest.json": JSON.stringify({ ".": "0.37.0" }),
  "CHANGELOG.md": "# Catalog\n\n## Unreleased\n\n## 0.37.0\n\n- Prior release.\n",
  "release-please-config.json": JSON.stringify({ packages: { ".": {} } }),
  "skill-evals/stark-ai-developer/evidence/release-subject.schema.json": "{}",
  "plugins/stark-ai-developer/assets/profile.json": "{}",
};

const script = path.resolve(import.meta.dirname, "../bionic-reading/prepare-release.mjs");

const run = (cwd, command, args, options = {}) =>
  execFileSync(command, args, { cwd, encoding: "utf-8", ...options });

const gitOptions = ["-c", "core.hooksPath=/dev/null", "-c", "commit.gpgsign=false"];
const git = (root, ...args) => run(root, "git", [...gitOptions, ...args]).trim();

const write = (root, file, contents) => {
  fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  fs.writeFileSync(path.join(root, file), contents);
};

const commitFiles = (root) => {
  git(root, "add", "--", ".");
  git(root, "commit", "-qm", "Synthetic fixture");

  return git(root, "rev-parse", "HEAD");
};

const fixture = (t, pkg = manifest) => {
  const temp = fs.mkdtempSync(path.join(tmpdir(), "bionic-component-test-"));
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }));
  const root = path.join(temp, "source");
  fs.mkdirSync(root);
  git(root, "init", "-qb", "main");
  git(root, "config", "user.name", "Fixture");
  git(root, "config", "user.email", "fixture@example.invalid");
  write(root, `${component}/package.json`, JSON.stringify(pkg, null, 2));
  write(
    root,
    `${component}/src/install/state.ts`,
    `export const RUNTIME_VERSION = "${pkg.version}";\n`,
  );
  write(
    root,
    `${component}/CHANGELOG.md`,
    `# Changelog\n\n## Unreleased\n\n- Future changes.\n\n## ${version}\n\n- Prepared change.\n`,
  );
  write(root, `${component}/compatibility.json`, JSON.stringify(matrix));

  return { root, temp };
};

const pack = (
  { temp },
  { pkg = manifest, compatibility = matrix, runtimeVersion = version } = {},
) => {
  const dir = path.join(temp, "pack");
  write(dir, "package.json", JSON.stringify(pkg, null, 2));
  write(dir, "dist/install/state.js", `export const RUNTIME_VERSION = "${runtimeVersion}";\n`);
  write(dir, "compatibility.json", JSON.stringify(compatibility));

  const result = run(dir, "npm", [
    "pack",
    "--offline",
    "--ignore-scripts",
    "--json",
    "--pack-destination",
    temp,
    "--cache",
    path.join(temp, "cache"),
  ]);

  const artifact = path.join(temp, Object.values(JSON.parse(result))[0].filename);

  return {
    artifact,
    expectedDigest: createHash("sha256").update(fs.readFileSync(artifact)).digest("hex"),
  };
};

const release = (t, pkg = manifest) => {
  const fixtureRoot = fixture(t, pkg);
  const { root } = fixtureRoot;
  const commit = commitFiles(root);
  git(root, "tag", tag);
  git(root, "branch", "evidence");

  return { ...fixtureRoot, ...pack(fixtureRoot), version, tag, commit };
};

const qualification = (input, update, text) => {
  const { root, commit, expectedDigest: sha256 } = input;

  const record = {
    schemaVersion: 1,
    package: name,
    version,
    tag,
    commit,
    sha256,
    observations: [
      { ...cell, result: "passed", date: "2026-12-02", testCommands: ["fixture command"], report },
    ],
    benchmark: { result: "met-budget", report },
  };

  update?.(record);
  git(root, "switch", "-q", "evidence");
  write(root, report, text ?? `# Fixture run\n\nSource ${commit}, archive ${sha256}\n`);
  write(root, evidencePath, JSON.stringify(record));
  const evidenceCommit = commitFiles(root);
  git(root, "switch", "-q", "--detach", commit);

  return evidenceCommit;
};

test("dry-run emits an applicable component-only patch and bypasses the catalog release path", (t) => {
  const { root } = fixture(t, { ...manifest, private: true });

  for (const [file, contents] of Object.entries(catalog)) {
    write(root, file, contents);
  }

  const commit = commitFiles(root);
  git(root, "tag", "v0.37.0");

  const args = [script, "--dry-run", "--commit", commit, "--version", "1.2.4"];
  const patch = run(root, process.execPath, args);

  assert.equal(patch, planRuntimeRelease({ root, commit, version: "1.2.4" }));
  assert.equal(git(root, "status", "--porcelain"), "");
  run(root, "git", ["apply", "--check", "-"], { input: patch });
  run(root, "git", ["apply", "-"], { input: patch });
  assert.equal(
    fs.readFileSync(path.join(root, component, "src/install/state.ts"), "utf-8"),
    'export const RUNTIME_VERSION = "1.2.4";\n',
  );
  assert.equal(
    JSON.parse(fs.readFileSync(path.join(root, component, "package.json"))).private,
    true,
  );
  assert.match(
    fs.readFileSync(path.join(root, component, "CHANGELOG.md"), "utf-8"),
    /## 1\.2\.4\n\n- Future changes\.\n\n## 1\.2\.3/u,
  );
  assert.deepEqual(
    git(root, "diff", "--name-only").split("\n"),
    ["CHANGELOG.md", "package.json", "src/install/state.ts"].map((file) => `${component}/${file}`),
  );
  assert.equal(git(root, "tag", "--list"), "v0.37.0");
  const classifier = path.resolve(import.meta.dirname, "../release/check-release-intent.mjs");
  assert.match(
    run(root, process.execPath, [classifier, "--base-ref", commit]),
    /No release impact detected/u,
  );
});

test("dry-run checks the selected revision, exact stable version and unreleased notes", (t) => {
  const { root } = fixture(t);
  const commit = commitFiles(root);

  for (const candidate of ["1.0.0", "latest", "1.2.4-rc.1", "01.2.3", version]) {
    assert.throws(() => planRuntimeRelease({ root, commit, version: candidate }));
  }

  assert.throws(
    () => planRuntimeRelease({ root, commit: "a".repeat(40), version: "1.2.4" }),
    /differs from HEAD/u,
  );
});

test("qualification binds a real npm tarball, source and every advertised native cell to reviewed evidence", (t) => {
  const input = release(t);
  const evidenceCommit = qualification(input);
  const verified = prepareRuntimeRelease({ ...input, evidenceCommit });
  assert.equal(verified.sha256, input.expectedDigest);
  assert.equal(verified.commit, input.commit);
  assert.equal(verified.evidenceCommit, evidenceCommit);
  assert.equal(verified.observations[0].qualifiedCapability, "assistant display");
  assert.throws(() => prepareRuntimeRelease(input), /qualification commit/u);
  assert.throws(
    () => prepareRuntimeRelease({ ...input, evidenceCommit, expectedDigest: "0".repeat(64) }),
    /digest differs/u,
  );
  assert.throws(
    () => prepareRuntimeRelease({ ...input, evidenceCommit, tag: "v1.2.3" }),
    /exact component tag/u,
  );
  assert.throws(
    () => prepareRuntimeRelease({ ...input, evidenceCommit, commit: evidenceCommit }),
    /differs from HEAD/u,
  );
});

test("the tag must resolve to the approved source and public admission must be explicit", (t) => {
  for (const privateFlag of [true, undefined]) {
    const input = release(t, { ...manifest, private: privateFlag });
    assert.throws(() => prepareRuntimeRelease(input), /public admission/u);
  }

  const input = release(t);
  const evidenceCommit = qualification(input);
  git(input.root, "tag", "-f", tag, evidenceCommit);
  assert.throws(
    () => prepareRuntimeRelease({ ...input, evidenceCommit }),
    /Tag differs from source/u,
  );
});

test("verification inspects the actual package, runtime and shipped compatibility after checking bytes", (t) => {
  const input = release(t);
  const evidenceCommit = qualification(input);

  const rejected = [
    [{ pkg: { ...manifest, name: "other-package" } }, /package name/u],
    [{ pkg: { ...manifest, private: true } }, /public admission/u],
    [{ runtimeVersion: "0.0.4" }, /Packed runtime version/u],
    [{ compatibility: { ...matrix, capabilities: [] } }, /Packed compatibility/u],
  ];

  for (const [options, expected] of rejected) {
    const archive = pack(input, options);
    assert.throws(() => prepareRuntimeRelease({ ...input, ...archive, evidenceCommit }), expected);
  }
});

test("stale, incomplete, unbounded and unsuccessful qualification cannot admit a release", (t) => {
  const input = release(t);

  const reject = (update, expected, reportText) => {
    const evidenceCommit = qualification(input, update, reportText);
    assert.throws(() => prepareRuntimeRelease({ ...input, evidenceCommit }), expected);
  };

  for (const [property, value, expected] of [
    ["commit", "a".repeat(40), /Qualification commit differs/u],
    ["sha256", "b".repeat(64), /Qualification sha256 differs/u],
    ["observations", [], /Missing native observations/u],
    ["benchmark", { result: "unknown", report }, /benchmark decision/u],
  ]) {
    reject((record) => {
      record[property] = value;
    }, expected);
  }

  for (const [property, value, expected] of [
    ["os", "any", /Unexpected or duplicate/u],
    ["qualifiedCapability", "clipboard", /Unexpected or duplicate/u],
    ["result", "not-run", /did not pass/u],
    ["testCommands", [], /commands required/u],
    ["date", "2026-02-31", /Invalid observation date/u],
  ]) {
    reject((record) => {
      record.observations[0][property] = value;
    }, expected);
  }

  reject(undefined, /tested commit and tarball/u, "Observed a different source.");
});

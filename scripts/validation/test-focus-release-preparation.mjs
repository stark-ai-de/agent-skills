import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import { validateFocusReleaseInputs } from "../plugin/prepare-focus-release.mjs";
import { prepareRuntimeRelease } from "../bionic-reading/prepare-release.mjs";

const root = resolve(import.meta.dirname, "../..");
const workflow = (name) => readFileSync(join(root, ".github/workflows", name), "utf8");

test("component workflows are manual, protected, immutable-ref releases without registries", () => {
  const focus = workflow("release-focus-plugin.yml");
  const bionic = workflow("release-bionic-reading.yml");
  for (const text of [focus, bionic]) {
    assert.match(text, /workflow_dispatch:/);
    assert.doesNotMatch(text, /\bnpm publish\b|plugins\.openai\.com|marketplace/i);
    assert.match(text, /persist-credentials: false/);
    assert.match(text, /sha256sum/);
  }
  assert.match(focus, /environment: focus-plugin-release/);
  assert.match(bionic, /environment: bionic-reading-release/);
  assert.match(focus, /refs\/tags\/\$\{\{ inputs\.tag \}\}/);
  assert.match(bionic, /jq -r '\.filename'/);
  assert.doesNotMatch(bionic, /\.\[0\]\.filename/);
});

test("MCP deployment is isolated to linked Vercel project and explicit rollback", () => {
  const text = workflow("deploy-focus-mcp.yml");
  assert.match(text, /environment: focus-mcp-production/g);
  assert.match(text, /VERCEL_FOCUS_MCP_PROJECT_ID/);
  assert.match(text, /--scope servrox-solutions/);
  assert.match(text, /deploy --prebuilt --prod/);
  assert.match(text, /vercel@50\.2\.0 rollback/);
  assert.match(text, /stark-ai-focus-mcp-\*\.vercel\.app/);
  assert.doesNotMatch(text, /\bnpm publish\b|vercel link/);
});

test("Focus preparation rejects traversal and malformed immutable identity", () => {
  assert.throws(
    () =>
      validateFocusReleaseInputs({
        root,
        tag: "main",
        evidence: "e.json",
        expectedDigest: "x",
        output: "out.zip",
      }),
    /approved Focus tag/,
  );
  assert.throws(
    () =>
      validateFocusReleaseInputs({
        root,
        tag: "stark-ai-focus-v1.2.3",
        evidence: "../e.json",
        expectedDigest: "a".repeat(64),
        output: "out.zip",
      }),
    /stay inside repository/,
  );
});

test("Focus preparation and packaging use one tagged digest representation", () => {
  const prepare = readFileSync(join(root, "scripts/plugin/prepare-focus-release.mjs"), "utf8");
  const packager = readFileSync(join(root, "scripts/plugin/package-focus-plugin.mjs"), "utf8");
  assert.match(prepare, /validateQualificationRecord\(qualified, source\)/);
  assert.match(packager, /\^sha256:\[a-f0-9\]\{64\}\$/);
});

test("Bionic preparation binds tag, commit, package and exact artifact bytes", () => {
  const dir = mkdtempSync(join(tmpdir(), "bionic-release-"));
  mkdirSync(join(dir, "packages/bionic-reading"), { recursive: true });
  writeFileSync(
    join(dir, "packages/bionic-reading/package.json"),
    JSON.stringify({ name: "@stark-ai/bionic-reading", version: "1.2.3", private: false }),
  );
  const artifact = join(dir, "runtime.tgz");
  writeFileSync(artifact, "exact-runtime");
  execFileSync("git", ["init", "-q"], { cwd: dir });
  execFileSync("git", ["config", "user.email", "test@example.com"], { cwd: dir });
  execFileSync("git", ["config", "user.name", "Test"], { cwd: dir });
  execFileSync("git", ["add", "."], { cwd: dir });
  execFileSync("git", ["commit", "-qm", "fixture"], { cwd: dir });
  const commit = execFileSync("git", ["rev-parse", "HEAD"], { cwd: dir, encoding: "utf8" }).trim();
  execFileSync("git", ["tag", "bionic-reading-v1.2.3"], { cwd: dir });
  const expectedDigest = createHash("sha256").update(readFileSync(artifact)).digest("hex");
  assert.equal(
    prepareRuntimeRelease({
      root: dir,
      version: "1.2.3",
      tag: "bionic-reading-v1.2.3",
      artifact,
      expectedDigest,
      commit,
    }).sha256,
    expectedDigest,
  );
  assert.throws(
    () =>
      prepareRuntimeRelease({
        root: dir,
        version: "1.2.3",
        tag: "bionic-reading-v1.2.3",
        artifact,
        expectedDigest: "0".repeat(64),
        commit,
      }),
    /differs/,
  );
});

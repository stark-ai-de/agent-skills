import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { validateFocusReleaseInputs } from "../plugin/prepare-focus-release.mjs";
import { prepareRuntimeRelease } from "../bionic-reading/prepare-release.mjs";

const root = path.resolve(import.meta.dirname, "../..");
const workflow = (name) => readFileSync(path.join(root, ".github/workflows", name), "utf-8");

test("component workflows are manual, protected, immutable-ref releases without registries", () => {
  const focus = workflow("release-focus-plugin.yml");
  const bionic = workflow("release-bionic-reading.yml");

  for (const text of [focus, bionic]) {
    assert.match(text, /workflow_dispatch:/u);
    assert.doesNotMatch(text, /\bnpm publish\b|plugins\.openai\.com|marketplace/iu);
    assert.match(text, /persist-credentials: false/u);
    assert.match(text, /sha256sum/u);
  }

  assert.match(focus, /environment: focus-plugin-release/u);
  assert.match(bionic, /environment: bionic-reading-release/u);
  assert.match(focus, /refs\/tags\/\$\{\{ inputs\.tag \}\}/u);
  assert.ok(bionic.includes("npm pack --pack-destination"));
  assert.ok(bionic.includes("jq -er '.[0].filename'"));
});

test("MCP deployment is isolated to linked Vercel project and explicit rollback", () => {
  const text = workflow("deploy-focus-mcp.yml");
  assert.match(text, /environment: focus-mcp-production/gu);
  assert.match(text, /VERCEL_FOCUS_MCP_PROJECT_ID/u);
  assert.match(text, /--scope servrox-solutions/u);
  assert.match(text, /deploy --prebuilt --prod/u);
  assert.match(text, /vercel@50\.2\.0 rollback/u);
  assert.ok(text.includes('.projectId == $project and .readyState == "READY"'));
  assert.doesNotMatch(text, /\bnpm publish\b|vercel link/u);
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
    /approved Focus tag/u,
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
    /stay inside repository/u,
  );
});

test("Focus preparation and packaging use one tagged digest representation", () => {
  const prepare = readFileSync(
    path.join(root, "scripts/plugin/prepare-focus-release.mjs"),
    "utf-8",
  );

  const packager = readFileSync(
    path.join(root, "scripts/plugin/package-focus-plugin.mjs"),
    "utf-8",
  );

  const qualificationSchema = readFileSync(
    path.join(root, "plugins/stark-ai-focus.qualification.schema.json"),
    "utf-8",
  );

  assert.match(prepare, /validateQualificationRecord\(qualified, source\)/u);
  assert.match(packager, /stark-ai-focus\.qualification\.schema\.json/u);
  assert.match(qualificationSchema, /\^sha256:\[a-f0-9\]\{64\}\$/u);
});

test("Bionic preparation binds tag, commit, package and exact artifact bytes", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "bionic-release-"));
  mkdirSync(path.join(dir, "packages/bionic-reading"), { recursive: true });
  writeFileSync(
    path.join(dir, "packages/bionic-reading/package.json"),
    JSON.stringify({ name: "@stark-ai/bionic-reading", version: "1.2.3", private: false }),
  );
  const artifact = path.join(dir, "runtime.tgz");
  writeFileSync(artifact, "exact-runtime");
  execFileSync("git", ["init", "-q"], { cwd: dir });
  execFileSync("git", ["config", "user.email", "test@example.com"], { cwd: dir });
  execFileSync("git", ["config", "user.name", "Test"], { cwd: dir });
  execFileSync("git", ["add", "."], { cwd: dir });
  execFileSync("git", ["commit", "-qm", "fixture"], { cwd: dir });
  const commit = execFileSync("git", ["rev-parse", "HEAD"], { cwd: dir, encoding: "utf-8" }).trim();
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
    /differs/u,
  );
});

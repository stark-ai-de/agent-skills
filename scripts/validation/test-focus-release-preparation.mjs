import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { validateFocusReleaseInputs } from "../plugin/prepare-focus-release.mjs";

const root = path.resolve(import.meta.dirname, "../..");
const workflow = (name) => readFileSync(path.join(root, ".github/workflows", name), "utf-8");

test("component workflows are manual, protected, immutable-ref releases", () => {
  const focus = workflow("release-focus-plugin.yml");
  const bionic = workflow("release-bionic-reading.yml");

  for (const text of [focus, bionic]) {
    assert.match(text, /workflow_dispatch:/u);
    assert.doesNotMatch(text, /plugins\.openai\.com|marketplace/iu);
    assert.match(text, /persist-credentials: false/u);
    assert.match(text, /sha256sum/u);
  }

  assert.doesNotMatch(focus, /\bnpm publish\b/iu);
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
  assert.match(text, /vercel@50\.3\.0 rollback/u);

  for (const predicate of [
    ".projectId == $project",
    ".url == $url",
    '.readyState == "READY"',
    '.target == "production"',
  ]) {
    assert.ok(text.includes(predicate), predicate);
  }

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

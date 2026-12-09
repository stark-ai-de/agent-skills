import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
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
  assert.ok(text.includes("run: bash packages/focus-mcp/scripts/rollback.sh"));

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

const script = path.join(root, "packages/focus-mcp/scripts/rollback.sh");
const origin = "https://public.example";
const targetUrl = "https://target.example";
const rollback = `rollback ${targetUrl}`;
const promote = "promote dpl_candidate";
const checkTarget = `target ${origin}/mcp`;
const checkCandidate = `candidate ${origin}/mcp`;
const preflight = [`target ${targetUrl}/mcp`, checkCandidate];
const rehearsal = [...preflight, rollback, checkTarget, promote, checkCandidate];

const vercelStub = `#!/bin/bash
set -eu
echo "$1 $2" >> trace
case "$1" in
  rollback) echo target > active; [[ "$SCENARIO" != failed-rollback ]] ;;
  promote) [[ "$2" == dpl_candidate && "$SCENARIO" != failed-promotion ]]
           if [[ "$SCENARIO" != wrong-restored-alias ]]; then echo candidate > active; fi ;;
  *) exit 2 ;;
esac
`;

const qualificationStub = `#!/bin/bash
set -eu
shift
receipt= endpoint= output= observation=
while (( $# )); do
  case "$1" in
    --receipt) receipt=$2 ;;
    --endpoint) endpoint=$2 ;;
    --output) output=$2 ;;
    --observation) observation=$2 ;;
    --candidate) test -f "$2" ;;
    --zipSha256) ;;
    --protected) shift; continue ;;
    *) exit 2 ;;
  esac
  shift 2
done
echo "$receipt $endpoint" >> trace
if [[ "$endpoint" == "$LIVE_ORIGIN/mcp" ]]; then
  [[ "$(cat active)" == "$receipt" ]]
  [[ "$receipt" != target || "$SCENARIO" != failed-target-check ]]
fi
if [[ -n "$output" ]]; then echo proof > "$output"; fi
if [[ -n "$observation" ]]; then echo observed > "$observation"; fi
`;

const prepareRollbackFixture = (dir) => {
  const write = (name, value) => writeFileSync(path.join(dir, name), value, { mode: 0o700 });
  write("vercel", vercelStub);
  write("node", qualificationStub);
  write("git", "#!/bin/sh\nexit 0\n");
  write("active", "candidate\n");

  for (const name of ["target", "candidate"]) {
    write(
      name,
      JSON.stringify({
        endpoint: `${origin}/mcp`,
        deploymentId: `dpl_${name}`,
        deploymentUrl: `https://${name}.example`,
      }),
    );
  }
};

for (const [scenario, expected, success] of [
  ["rehearsal", rehearsal, true],
  ["wrong-restored-alias", rehearsal, false],
  ["failed-promotion", rehearsal.slice(0, -1), false],
  ["failed-target-check", rehearsal, false],
  ["failed-rollback", [...preflight, rollback, promote, checkCandidate], false],
  ["ordinary", [preflight[0], rollback, checkTarget], true],
]) {
  test(`protected rollback: ${scenario}`, (ctx) => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "focus-rollback-"));
    ctx.after(() => rmSync(dir, { recursive: true, force: true }));
    prepareRollbackFixture(dir);

    const result = spawnSync("bash", [script], {
      cwd: dir,
      encoding: "utf-8",
      env: {
        ...process.env,
        PATH: `${dir}:${process.env.PATH}`,
        TMPDIR: dir,
        SCENARIO: scenario,
        VERCEL_TOKEN: "fixture",
        LIVE_ORIGIN: origin,
        TARGET: "target",
        CANDIDATE: scenario === "ordinary" ? "" : "candidate",
        ZIP_SHA256: scenario === "ordinary" ? "" : "a".repeat(64),
      },
    });

    assert.equal(result.status === 0, success, result.stderr);
    assert.deepEqual(
      readdirSync(dir, { withFileTypes: true }).filter((entry) => entry.isDirectory()),
      [],
    );
    assert.deepEqual(readFileSync(path.join(dir, "trace"), "utf-8").trim().split("\n"), expected);
    assert.equal(existsSync(path.join(dir, "focus-mcp-rollback.json")), scenario === "rehearsal");
  });
}

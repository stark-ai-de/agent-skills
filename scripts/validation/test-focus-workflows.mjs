import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { load } from "js-yaml";

const root = path.resolve(import.meta.dirname, "../..");

test("Pages rebuilds when the Bionic Reading demo's formatter changes", () => {
  const workflow = load(readFileSync(path.join(root, ".github/workflows/pages.yml"), "utf-8"));

  assert.ok(workflow.on.push.paths.includes("packages/bionic-reading/**"));
});

test("Focus validation covers skill source selection on pushes and pull requests", () => {
  const workflow = load(
    readFileSync(path.join(root, ".github/workflows/focus-validation.yml"), "utf-8"),
  );

  for (const event of ["push", "pull_request"]) {
    assert.ok(workflow.on[event].paths.includes("scripts/lib/focus-skill-source.mjs"), event);
  }
});

const workflowRun = (file, job, name) =>
  load(readFileSync(path.join(root, ".github/workflows", file), "utf-8")).jobs[job].steps.find(
    (step) => step.name === name,
  ).run;

const fixture = (ctx) => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "focus-workflow-"));
  ctx.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(path.join(dir, "bin"));

  return dir;
};

const executable = (dir, name, source) =>
  writeFileSync(path.join(dir, "bin", name), source, { mode: 0o700 });

const runWorkflow = (script, dir, env) =>
  spawnSync("bash", ["-c", script], {
    cwd: dir,
    encoding: "utf-8",
    timeout: 10_000,
    env: {
      ...process.env,
      PATH: path.join(dir, "bin") + path.delimiter + process.env.PATH,
      RUNNER_TEMP: dir,
      TMPDIR: dir,
      GITHUB_REPOSITORY: "fixture/focus",
      TAG: "stark-ai-focus-v0.1.2",
      ...env,
    },
  });

const deploymentUrl = "https://focus-fixture.vercel.app";

const deployment = {
  id: "dpl_fixture",
  projectId: "prj_fixture",
  readyState: "READY",
  target: "production",
  url: "focus-fixture.vercel.app",
};

const prepareDeploy = (dir, output, observed) => {
  mkdirSync(path.join(dir, "prepared"));
  writeFileSync(path.join(dir, "deployment.json"), JSON.stringify(output));
  writeFileSync(path.join(dir, "observed.json"), JSON.stringify(observed));
  const archive = path.join(dir, "prepared/focus-mcp-build.tar");
  const tar = spawnSync("tar", ["-cf", archive, "--files-from", "/dev/null"]);
  assert.equal(tar.status, 0, String(tar.stderr));
  executable(dir, "gh", "#!/bin/sh\nexit 0\n");
  executable(
    dir,
    "vercel",
    '#!/bin/sh\necho "$1" >> trace\ncase "$1" in\n  deploy) cat deployment.json ;;\n  promote) test "$2" = dpl_fixture ;;\n  *) exit 2 ;;\nesac\n',
  );
  executable(dir, "curl", "#!/bin/sh\ncat observed.json\n");
  executable(dir, "node", "#!/bin/sh\necho qualify >> trace\n");

  return createHash("sha256").update(readFileSync(archive)).digest("hex");
};

for (const [name, output, observed, success] of [
  ["ordinary JSON", { url: deploymentUrl }, deployment, true],
  ["agent JSON", { status: "ok", deployment: { url: deploymentUrl } }, deployment, true],
  ["missing URL", { id: "dpl_fixture" }, deployment, false],
  ["foreign URL", { url: "https://other.invalid" }, deployment, false],
  ["wrong project", { url: deploymentUrl }, { ...deployment, projectId: "other" }, false],
  [
    "unfinished deployment",
    { url: deploymentUrl },
    { ...deployment, readyState: "BUILDING" },
    false,
  ],
  ["preview target", { url: deploymentUrl }, { ...deployment, target: "preview" }, false],
  ["replaced URL", { url: deploymentUrl }, { ...deployment, url: "other.vercel.app" }, false],
]) {
  test(`protected deployment: ${name}`, (ctx) => {
    const dir = fixture(ctx);
    const digest = prepareDeploy(dir, output, observed);

    const script = workflowRun(
      "deploy-focus-mcp.yml",
      "component",
      "Verify the signed build, deploy and qualify the same bytes",
    );

    const result = runWorkflow(script, dir, {
      BUILD_SHA256: digest,
      LIVE_ORIGIN: "https://focus.example",
      SOURCE_REVISION: "a".repeat(40),
      GITHUB_SHA: "a".repeat(40),
      GITHUB_REF: "refs/tags/focus-mcp-v0.1.6",
      VERCEL_TOKEN: "synthetic",
      VERCEL_ORG_ID: "team_fixture",
      VERCEL_PROJECT_ID: deployment.projectId,
    });

    assert.equal(result.status === 0, success, result.stderr);
    assert.deepEqual(
      readFileSync(path.join(dir, "trace"), "utf-8").trim().split("\n"),
      success ? ["deploy", "qualify", "promote", "qualify"] : ["deploy"],
    );
  });
}

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { load } from "js-yaml";

const root = path.resolve(import.meta.dirname, "../..");

const assets = [
  "focus-plugin.zip",
  "focus-release.json",
  "focus-mcp-signed.json",
  "focus-rollback-signed.json",
];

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

const releaseGh = [
  `#!${process.execPath}`,
  'const fs = require("node:fs");',
  'const path = require("node:path");',
  "const [, , group, action, , ...args] = process.argv;",
  'if (group !== "release") process.exit(2);',
  'const dir = "remote";',
  "const upload = (files) => {",
  "  for (const file of files) {",
  "    const target = path.join(dir, path.basename(file));",
  "    fs.copyFileSync(file, target, fs.constants.COPYFILE_EXCL);",
  '    fs.appendFileSync("trace", "upload " + path.basename(file) + "\\n");',
  "  }",
  "};",
  'const files = args.filter((arg) => arg.startsWith("release-files/"));',
  'if (action === "view") {',
  "  if (!fs.existsSync(dir)) process.exit(1);",
  "  console.log(JSON.stringify({assets: fs.readdirSync(dir).map(name => ({name}))}));",
  '} else if (action === "create") {',
  '  if (!args.includes("--draft") || !args.includes("--verify-tag")) process.exit(2);',
  "  fs.mkdirSync(dir);",
  '  fs.appendFileSync("trace", "create\\n");',
  "  upload(files);",
  '} else if (action === "upload") {',
  '  if (args.includes("--clobber")) process.exit(2);',
  "  upload(files);",
  '} else if (action === "download") {',
  '  const name = args[args.indexOf("--pattern") + 1];',
  '  const destination = args[args.indexOf("--dir") + 1];',
  "  fs.copyFileSync(path.join(dir, name), path.join(destination, name), fs.constants.COPYFILE_EXCL);",
  "} else process.exit(2);",
].join("\n");

const prepareRelease = (dir, scenario) => {
  mkdirSync(path.join(dir, "release-files"));

  for (const asset of assets) {
    writeFileSync(path.join(dir, "release-files", asset), `approved ${asset}`);
  }

  if (scenario !== "new") {
    mkdirSync(path.join(dir, "remote"));

    const present = {
      complete: assets,
      empty: [],
      partial: assets.slice(0, 1),
      conflict: assets.slice(0, 1),
    }[scenario];

    for (const asset of present) {
      copyFileSync(path.join(dir, "release-files", asset), path.join(dir, "remote", asset));
    }

    if (scenario === "conflict") {
      writeFileSync(path.join(dir, "remote", assets[0]), "different existing bytes");
    }
  }

  executable(dir, "gh", releaseGh);
  executable(dir, "node", "#!/bin/sh\nexit 0\n");

  return createHash("sha256")
    .update(readFileSync(path.join(dir, "release-files", assets[0])))
    .digest("hex");
};

for (const scenario of ["new", "empty", "partial", "complete", "conflict"]) {
  test(`component release assets: ${scenario}`, (ctx) => {
    const dir = fixture(ctx);
    const digest = prepareRelease(dir, scenario);

    const script = workflowRun(
      "release-focus-plugin.yml",
      "publish-component",
      "Attach exact artifact to component release",
    );

    const result = runWorkflow(script, dir, { ZIP_SHA256: digest });
    assert.equal(result.status === 0, scenario !== "conflict", result.stderr);

    if (scenario === "conflict") {
      assert.equal(
        readFileSync(path.join(dir, "remote", assets[0]), "utf-8"),
        "different existing bytes",
      );
      assert.equal(
        existsSync(path.join(dir, "trace")),
        false,
        "Conflict must not upload other assets",
      );
    } else {
      assert.deepEqual(readdirSync(path.join(dir, "remote")).toSorted(), assets.toSorted());

      for (const asset of assets) {
        assert.deepEqual(
          readFileSync(path.join(dir, "remote", asset)),
          readFileSync(path.join(dir, "release-files", asset)),
        );
      }

      const again = runWorkflow(script, dir, { ZIP_SHA256: digest });
      assert.equal(again.status, 0, again.stderr);
    }
  });
}

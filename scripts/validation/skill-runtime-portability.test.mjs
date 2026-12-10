import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const repositoryRoot = fileURLToPath(new URL("../..", import.meta.url));

const memoryProfiles = [
  { host: "claude", stem: "claude-memory", scan: "claude-memory", input: "CLAUDE.md" },
  { host: "codex", stem: "memories", scan: "memory", input: "memories/MEMORY.md" },
  { host: "cursor", stem: "cursor-context", scan: "cursor-context", input: "AGENTS.md" },
];

const imageProfiles = [
  { skill: "drawio-diagrams", module: "lib/render-png.mjs", method: "validatePng" },
  {
    skill: "animated-readme-logo",
    module: "lib/animated-image.mjs",
    method: "inspectAnimatedImageFile",
  },
];

const moduleInspection = [
  "const reader = await import(process.argv[1]);",
  "console.log(JSON.stringify(reader[process.argv[2]](process.argv[3])));",
].join("\n");

const isolatedCopy = (context, source) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "skill-runtime-portability-"));

  context.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const installed = path.join(root, "installed");
  const cwd = path.join(root, "unrelated-working-directory");

  fs.cpSync(path.join(repositoryRoot, source), installed, { recursive: true });
  fs.mkdirSync(cwd);
  assert.equal(fs.existsSync(path.join(installed, "node_modules")), false);

  return { root, installed, cwd };
};

const execute = (fixture, args, expectedStatus = 0) => {
  const result = spawnSync(process.execPath, args, {
    cwd: fixture.cwd,
    encoding: "utf-8",
    timeout: 15_000,
    env: { ...process.env, NODE_PATH: "", NODE_OPTIONS: "" },
  });

  assert.equal(result.error, undefined);
  assert.equal(result.status, expectedStatus, `${result.stdout}\n${result.stderr}`);

  return result;
};

const memoryFixture = (isolated, profile, installed = isolated.installed) => {
  const project = path.join(isolated.root, "project");
  const home = path.join(isolated.root, "agent-home");
  const file = path.join(profile.host === "codex" ? home : project, profile.input);
  const homeArgs = profile.host === "cursor" ? [] : [`--${profile.host}-home`, home];
  const backupArgs = ["--repo", project, ...homeArgs];
  const source = "Keep this context.\npassword=portability-example\n";

  fs.mkdirSync(project);
  fs.mkdirSync(home);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, source);

  return {
    ...isolated,
    installed,
    profile,
    file,
    source,
    backupArgs,
    readArgs: profile.host === "codex" ? homeArgs : backupArgs,
  };
};

const assertExactBackup = (fixture) => {
  const storage = path.join(fixture.root, "backups");
  const script = path.join(fixture.installed, "scripts", `backup-${fixture.profile.stem}.mjs`);

  const result = execute(fixture, [
    script,
    ...fixture.backupArgs,
    "--backup-root",
    storage,
    "--backup-root-alias",
    "portability",
    "--include",
    fixture.file,
  ]);

  const [backup] = fs.readdirSync(storage);
  const backupRoot = path.join(storage, backup);
  const manifest = JSON.parse(fs.readFileSync(path.join(backupRoot, "backup-manifest.json")));
  const [record] = manifest.files;

  assert.equal(result.stderr, "");
  assert.match(result.stdout, /Backup mode: exact/u);
  assert.equal(manifest.fileCount, 1);
  assert.equal(manifest.mode, "exact");
  assert.equal(record.source, fixture.file);
  assert.equal(record.size, Buffer.byteLength(fixture.source));
  assert.equal(record.sha256, createHash("sha256").update(fixture.source).digest("hex"));
  assert.equal(fs.readFileSync(path.join(backupRoot, record.destination), "utf-8"), fixture.source);
  assert.equal(fs.readFileSync(fixture.file, "utf-8"), fixture.source);
};

const assertMemoryOperations = (fixture) => {
  const scripts = path.join(fixture.installed, "scripts");

  const inventory = execute(fixture, [
    path.join(scripts, `inventory-${fixture.profile.stem}.mjs`),
    ...fixture.readArgs,
    "--json",
  ]);

  const { files } = JSON.parse(inventory.stdout);

  assert.equal(inventory.stderr, "");
  assert.ok(files.some((file) => file.path === fixture.file));

  const scan = execute(
    fixture,
    [path.join(scripts, `scan-${fixture.profile.scan}-risks.mjs`), ...fixture.readArgs, "--json"],
    1,
  );

  const { findings } = JSON.parse(scan.stdout);

  assert.equal(scan.stderr, "");
  assert.ok(
    findings.some(
      (finding) => finding.path === fixture.file && finding.redacted_line === "password=[REDACTED]",
    ),
  );
  assert.ok(!scan.stdout.includes("portability-example"));
  assertExactBackup(fixture);
};

const assertImageReader = (fixture, profile, installed = fixture.installed) => {
  const image = path.join(installed, "assets", "openai-icon.png");
  const before = fs.readFileSync(image);

  const result = execute(fixture, [
    "--input-type=module",
    "--eval",
    moduleInspection,
    pathToFileURL(path.join(installed, "scripts", profile.module)).href,
    profile.method,
    image,
  ]);

  const inspected = JSON.parse(result.stdout);

  assert.equal(result.stderr, "");

  if (profile.skill === "drawio-diagrams") {
    assert.equal(inspected.size, before.length);
    assert.equal(inspected.digest, createHash("sha256").update(before).digest("hex"));
  } else {
    assert.equal(inspected.format, "png");
    assert.equal(inspected.animated, false);
    assert.equal(inspected.width, before.readUInt32BE(16));
    assert.equal(inspected.height, before.readUInt32BE(20));
  }

  assert.deepEqual(fs.readFileSync(image), before);
};

for (const profile of memoryProfiles) {
  test(`standalone ${profile.host} memory scripts retain inventory, scanning and exact backup`, (context) => {
    const source = `skills/${profile.host}-operations/${profile.host}-memory-curator`;
    const isolated = isolatedCopy(context, source);

    assertMemoryOperations(memoryFixture(isolated, profile));
  });
}

for (const profile of imageProfiles) {
  test(`standalone ${profile.skill} validates PNG with only its installed files`, (context) => {
    const isolated = isolatedCopy(context, `skills/engineering-workflows/${profile.skill}`);

    assertImageReader(isolated, profile);
  });
}

test("the isolated portable plugin runs its Codex memory and animated-image readers", (context) => {
  const isolated = isolatedCopy(context, "plugins/stark-ai-developer");
  const codex = path.join(isolated.installed, "skills", "codex-memory-curator");
  const animated = path.join(isolated.installed, "skills", "animated-readme-logo");

  assertMemoryOperations(memoryFixture(isolated, memoryProfiles[1], codex));
  assertImageReader(isolated, imageProfiles[1], animated);
});

for (const missing of [
  {
    source: "codex-operations/codex-memory-curator",
    module: "shared/common/scan-files.mjs",
    script: "scan-memory-risks.mjs",
  },
  {
    source: "cursor-operations/cursor-memory-curator",
    module: "shared/context/file-metadata.mjs",
    script: "inventory-cursor-context.mjs",
  },
  {
    source: "engineering-workflows/animated-readme-logo",
    module: "png/png-format.mjs",
    script: "inspect-animated-image.mjs",
  },
]) {
  test(`missing projected ${missing.module} fails without a repository fallback`, (context) => {
    const isolated = isolatedCopy(context, `skills/${missing.source}`);
    const removed = path.join(isolated.installed, "scripts", "generated", missing.module);

    fs.unlinkSync(removed);

    const result = execute(isolated, [path.join(isolated.installed, "scripts", missing.script)], 1);

    assert.match(result.stderr, /ERR_MODULE_NOT_FOUND/u);
    assert.ok(result.stderr.includes(removed));
    assert.equal(result.stdout, "");
  });
}

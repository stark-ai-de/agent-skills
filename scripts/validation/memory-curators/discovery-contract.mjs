import { memoryCuratorNode } from "./fixture-runtime.mjs";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const write = function write(root, relative, text = "must retain this context\n") {
  const file = path.join(root, relative);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);

  return file;
};

const invoke = function invoke(runtime, script, args) {
  const result = spawnSync(
    memoryCuratorNode,
    [
      path.resolve(`skills/${runtime}-operations/${runtime}-memory-curator/scripts`, script),
      ...args,
      "--json",
    ],
    { encoding: "utf-8" },
  );

  assert.ok(result.status === 0 || result.status === 1, result.stderr);
  assert.equal(result.stderr, "");

  return JSON.parse(result.stdout);
};

const checkCodexDiscovery = function checkCodexDiscovery(temp) {
  const home = path.join(temp, "codex");
  const memories = path.join(home, "memories");

  const paths = [
    "MEMORY.md",
    "nested/context.md",
    "nested/deep/context.md",
    "rollout_summaries/run.md",
    "sessions/session.md",
    "node_modules/context.md",
  ];

  for (const relative of paths) {
    write(memories, relative);
  }

  const args = ["--codex-home", home];
  const inventory = invoke("codex", "inventory-memories.mjs", args);

  assert.deepEqual(
    inventory.files.map(({ relative_path }) => relative_path),
    paths.filter((relative) => relative !== "nested/deep/context.md").toSorted(),
  );

  const scan = invoke("codex", "scan-memory-risks.mjs", args);

  assert.equal(scan.files_considered, 6);
  assert.equal(scan.files_scanned, 4);
  assert.equal(scan.files_skipped, 2);
  assert.equal(scan.skipped_generated_evidence_count, 2);

  const complete = invoke("codex", "scan-memory-risks.mjs", [
    ...args,
    "--include-generated-evidence",
  ]);

  assert.equal(complete.files_scanned, 6);
  assert.equal(complete.files_skipped, 0);
};

const checkCursorDiscovery = function checkCursorDiscovery(temp) {
  const repo = path.join(temp, "cursor");

  for (const relative of [
    "AGENTS.md",
    ".cursorrules",
    ".cursor/rules/plain.md",
    "node_modules/AGENTS.md",
  ]) {
    write(repo, relative);
  }

  const args = ["--repo", repo];

  const limited = invoke("cursor", "scan-cursor-context-risks.mjs", [
    ...args,
    "--max-findings",
    "1",
  ]);

  assert.equal(limited.files_scanned, 0, "File-level findings apply before reading source lines");
  assert.equal(limited.truncated, true);
  assert.deepEqual(limited.findings[0].categories, ["ignored"]);

  const withoutAgents = invoke("cursor", "scan-cursor-context-risks.mjs", [
    ...args,
    "--exclude-agents",
  ]);

  assert.equal(withoutAgents.files_considered, 2);
  assert.ok(withoutAgents.findings.every((finding) => !finding.path.endsWith("AGENTS.md")));
  write(
    repo,
    ".cursor/rules/metadata.mdc",
    "---\ndescription: 'Context rule'\nglobs: '*.js'\nalwaysApply: false\n---\n",
  );
  const inventory = invoke("cursor", "inventory-cursor-context.mjs", args);
  const rule = inventory.files.find((record) => record.relative_path.endsWith("metadata.mdc"));

  assert.deepEqual(rule.frontmatter, {
    alwaysApply: "false",
    description: "Context rule",
    globs: "*.js",
  });
  assert.equal(inventory.files_count, 4);
};

const checkCursorFileBackup = function checkCursorFileBackup(temp) {
  const repo = path.join(temp, "backup-repo");
  const root = path.join(temp, "backup-store");
  const source = write(temp, "file-bank/notes.md", "# Standalone memory bank\n");
  fs.mkdirSync(repo);

  const result = spawnSync(
    memoryCuratorNode,
    [
      path.resolve(
        "skills/cursor-operations/cursor-memory-curator/scripts/backup-cursor-context.mjs",
      ),
      "--repo",
      repo,
      "--backup-root",
      root,
      "--backup-root-alias",
      "fixture",
      "--memory-bank",
      source,
    ],
    { encoding: "utf-8" },
  );

  assert.equal(result.status, 0, result.stderr);
  const backups = fs.readdirSync(root);

  assert.equal(backups.length, 1);
  const backup = path.join(root, backups[0]);
  const manifest = JSON.parse(fs.readFileSync(path.join(backup, "backup-manifest.json"), "utf-8"));

  assert.equal(manifest.files.length, 1);
  assert.equal(manifest.files[0].destination, "files/external-memory-bank/001-file-bank/notes.md");
  assert.equal(
    fs.readFileSync(path.join(backup, manifest.files[0].destination), "utf-8"),
    fs.readFileSync(source, "utf-8"),
  );
};

export const runDiscoveryContracts = function runDiscoveryContracts() {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "memory-discovery-"));

  try {
    checkCodexDiscovery(temp);
    checkCursorDiscovery(temp);
    checkCursorFileBackup(temp);
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
};

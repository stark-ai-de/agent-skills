import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { memoryCuratorNode } from "./fixture-runtime.mjs";
import { snapshotTree } from "./fixture-tree.mjs";

const curators = [
  {
    host: "claude",
    scripts: ["inventory-claude-memory", "scan-claude-memory-risks", "backup-claude-memory"],
    input: "repo/CLAUDE.md",
    args: (temp) => ["--repo", path.join(temp, "repo"), "--claude-home", path.join(temp, "home")],
  },
  {
    host: "codex",
    scripts: ["inventory-memories", "scan-memory-risks", "backup-memories", "locate-memory-config"],
    input: "home/memories/MEMORY.md",
    args: (temp) => ["--codex-home", path.join(temp, "home")],
  },
  {
    host: "cursor",
    scripts: ["inventory-cursor-context", "scan-cursor-context-risks", "backup-cursor-context"],
    input: "repo/AGENTS.md",
    args: (temp) => ["--repo", path.join(temp, "repo")],
  },
];

const checkCuratorCli = (root, temp, curator) => {
  const scriptDir = path.join(
    root,
    "skills",
    `${curator.host}-operations`,
    `${curator.host}-memory-curator`,
    "scripts",
  );

  const input = path.join(temp, curator.input);

  fs.mkdirSync(path.dirname(input), { recursive: true });
  fs.writeFileSync(input, "# Synthetic memory fixture\n");

  const before = snapshotTree(temp);

  for (const script of curator.scripts) {
    const help = spawnSync(memoryCuratorNode, [path.join(scriptDir, `${script}.mjs`), "--help"], {
      encoding: "utf-8",
    });

    assert.equal(help.status, 0, `${script} --help: ${help.error?.message ?? help.stderr}`);
    assert.equal(help.stderr, "", `${script} --help stderr`);
    assert.match(help.stdout, /Usage:/u);
  }

  const inventory = spawnSync(
    memoryCuratorNode,
    [path.join(scriptDir, `${curator.scripts[0]}.mjs`), ...curator.args(temp), "--json"],
    { encoding: "utf-8" },
  );

  assert.equal(
    inventory.status,
    0,
    `${curator.host} inventory: ${inventory.error?.message ?? inventory.stderr}`,
  );
  assert.equal(inventory.stderr, "", `${curator.host} inventory stderr`);
  assert.ok(
    JSON.parse(inventory.stdout).files.some((file) => file.path === input),
    `${curator.host} inventory must discover the selected fixture`,
  );
  assert.deepEqual(
    snapshotTree(temp),
    before,
    `${curator.host} CLI inspection must remain read-only`,
  );
};

export const runStandaloneCliContract = (root) => {
  const version = spawnSync(memoryCuratorNode, ["--version"], { encoding: "utf-8" });

  assert.equal(
    version.status,
    0,
    `Cannot execute memory-curator runtime: ${version.error?.message ?? version.stderr}`,
  );

  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "memory-curator-cli-"));

  try {
    fs.mkdirSync(path.join(temp, "repo"));
    fs.mkdirSync(path.join(temp, "home"));

    for (const curator of curators) {
      checkCuratorCli(root, temp, curator);
    }
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }

  console.log(`Standalone memory-curator runtime: ${version.stdout.trim()}`);
};

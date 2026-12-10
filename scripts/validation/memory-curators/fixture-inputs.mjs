import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

export const makeFixture = (temp, curator, name) => {
  const fixture = {
    backupRoot: path.join(temp, name, "safe-backups"),
    backupRootAlias: `${curator.runtime}-${name}`,
    repo: path.join(temp, name, "repo"),
    runtimeHome: path.join(temp, name, `${curator.runtime}-home`),
  };

  fs.mkdirSync(fixture.repo, { recursive: true });
  fs.mkdirSync(fixture.runtimeHome, { recursive: true });

  return fixture;
};

export const writeFixture = (file, content) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content, "utf-8");

  return path.resolve(file);
};

export const makeFifo = (file) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });

  const result = spawnSync("sh", ["-c", 'mkfifo "$1"', "memory-curator-mkfifo", file], {
    encoding: "utf-8",
    timeout: 2000,
  });

  if (result.status !== 0) {
    throw new Error(
      `could not create POSIX FIFO ${file}: ${result.error?.message ?? result.stderr.trim()}`,
    );
  }

  return path.resolve(file);
};

export const createLegacySources = (curator, fixture) => {
  if (curator.runtime === "codex") {
    return [
      writeFixture(
        path.join(fixture.runtimeHome, "memories", "MEMORY.md"),
        "# Legacy Codex memory\n",
      ),
    ];
  }

  if (curator.runtime === "claude") {
    return [
      writeFixture(path.join(fixture.repo, "CLAUDE.md"), "# Project Claude context\n"),
      writeFixture(path.join(fixture.runtimeHome, "CLAUDE.md"), "# User Claude context\n"),
    ];
  }

  return [
    writeFixture(path.join(fixture.repo, ".cursor", "rules", "project.mdc"), "---\n---\n"),
    writeFixture(path.join(fixture.repo, "AGENTS.md"), "# Project agents\n"),
  ];
};

export const createClaudeCandidateFixture = function createClaudeCandidateFixture(
  temp,
  curator,
  root,
) {
  const repo = path.join(temp, "repo");
  const home = path.join(temp, "claude");
  const ancestorAgents = path.join(temp, "AGENTS.md");
  writeFixture(ancestorAgents, "Always use synthetic policy.\n");
  const allowed = ["AGENTS.md", ".claude/AGENTS.md", "nested/AGENTS.md"];
  const excluded = ["AGENTS.local.md", "AGENTS.override.md", ".agents/AGENTS.md"];

  for (const file of [...allowed, ...excluded]) {
    writeFixture(path.join(repo, file), "Always use synthetic policy.\n");
  }

  writeFixture(path.join(repo, "CLAUDE.local.md"), "# Local instruction candidate\n");

  const rulePaths = [
    ".claude/rules/nested/AGENTS.md",
    "packages/sample/.claude/rules/AGENTS.md",
    "packages/sample/.claude/rules/testing.md",
  ];

  for (const file of rulePaths) {
    writeFixture(
      path.join(repo, file),
      "---\npaths: src/**\n---\nAlways preserve this path-scoped rule.\n",
    );
  }

  const userSettings = {
    pluginConfigs: {
      "agents-md@builtin": { options: { instructionFiles: "claude-md-and-agents-md" } },
    },
    disableAllHooks: false,
    allowManagedHooksOnly: false,
    enabledPlugins: { "agents-md@builtin": true },
    apiKey: "synthetic-never-print-settings",
  };

  writeFixture(path.join(home, "settings.json"), JSON.stringify(userSettings));
  writeFixture(path.join(repo, ".claude", "settings.json"), JSON.stringify(userSettings));
  const script = path.join(root, curator.dir, "scripts", "inventory-claude-memory.mjs");
  const args = [script, "--repo", repo, "--claude-home", home, "--json"];

  return { repo, home, ancestorAgents, allowed, excluded, rulePaths, userSettings, args };
};

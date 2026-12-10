import { memoryCuratorNode } from "./fixture-runtime.mjs";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { createClaudeCandidateFixture, writeFixture } from "./fixture-inputs.mjs";
import { verifyClaudeCandidateScan } from "./scanner-output-cases.mjs";

const verifyNestedRule = function verifyNestedRule(files, repo, fail) {
  const nestedRule = files.find(
    (candidate) => candidate.path === path.join(repo, "packages/sample/.claude/rules/testing.md"),
  );

  if (nestedRule?.surface !== "claude-project-rule" || nestedRule.loading !== null) {
    fail(
      "Claude inventory: nested .claude/rules Markdown files must be discovered as project rules",
    );
  }
};

const verifyRuleFiles = function verifyRuleFiles(files, repo, rulePaths, fail) {
  for (const file of rulePaths) {
    const rule = files.find((candidate) => candidate.path === path.join(repo, file));

    if (
      rule?.surface !== "claude-project-rule" ||
      rule.frontmatter?.paths !== "src/**" ||
      rule.loading !== null
    ) {
      fail(
        "Claude inventory: AGENTS.md inside .claude/rules must retain rule metadata, not native candidate classification",
      );
    }
  }

  verifyNestedRule(files, repo, fail);
};

const verifyExcludedFiles = function verifyExcludedFiles(files, repo, excluded, fail) {
  for (const file of excluded) {
    if (files.some((candidate) => candidate.path === path.join(repo, file))) {
      fail(`Claude inventory: unsupported AGENTS name included: ${file}`);
    }
  }
};

export const verifyInventoryCandidates = function verifyInventoryCandidates(
  payload,
  { status, ancestorAgents, repo, allowed, excluded, rulePaths },
  fail,
) {
  const candidates = payload.files.filter((file) => file.surface === "claude-agents-md-candidate");

  if (
    status !== 0 ||
    candidates.length < allowed.length + 1 ||
    !candidates.some((file) => file.path === ancestorAgents) ||
    candidates.some((file) => file.loading !== "unverified")
  ) {
    fail("Claude inventory: repo and ancestor AGENTS candidates must remain unverified");
  }

  for (const file of allowed) {
    if (!candidates.some((candidate) => candidate.path === path.join(repo, file))) {
      fail(`Claude inventory: missing AGENTS candidate ${file}`);
    }
  }

  verifyRuleFiles(payload.files, repo, rulePaths, fail);

  verifyExcludedFiles(payload.files, repo, excluded, fail);
};

const verifySettingsSignals = function verifySettingsSignals(context) {
  const { payload, home, repo, result, before, temp, snapshotTree, fail } = context;
  const user = payload.files.find((file) => file.path === path.join(home, "settings.json"));

  const project = payload.files.find(
    (file) => file.path === path.join(repo, ".claude", "settings.json"),
  );

  if (
    ![
      user?.settings?.instructionFiles === "claude-md-and-agents-md",
      user?.instruction_files_setting_scope === "eligible",
      project?.instruction_files_setting_scope === "ignored",
    ].every(Boolean)
  ) {
    fail(
      "Claude inventory: instructionFiles setting scope must distinguish user from ignored project values",
    );
  }

  if (result.stdout.includes("synthetic-never-print-settings")) {
    fail("Claude inventory: unrelated settings value leaked");
  }

  if (JSON.stringify(before) !== JSON.stringify(snapshotTree(temp))) {
    fail("Claude inventory: must be read-only");
  }
};

const verifyRestrictedSettings = function verifyRestrictedSettings({
  home,
  userSettings,
  args,
  fail,
}) {
  writeFixture(
    path.join(home, "settings.json"),
    JSON.stringify({
      ...userSettings,
      disableAllHooks: true,
      allowManagedHooksOnly: true,
      enabledPlugins: { "agents-md@builtin": false },
    }),
  );
  const restricted = JSON.parse(spawnSync(memoryCuratorNode, args, { encoding: "utf-8" }).stdout);
  const blocked = restricted.files.find((file) => file.path === path.join(home, "settings.json"));

  if (
    !blocked.settings.disableAllHooks ||
    !blocked.settings.allowManagedHooksOnly ||
    blocked.settings.agentsMdPluginEnabled !== false ||
    restricted.files.some(
      (file) => file.surface === "claude-agents-md-candidate" && file.loading !== "unverified",
    )
  ) {
    fail(
      "Claude inventory: hook/plugin restrictions must remain observed evidence, not a loading conclusion",
    );
  }
};

const verifyClaudeAnatomy = function verifyClaudeAnatomy(curator, { read, fail }) {
  const anatomy = read(path.join(curator.dir, "references", "context-surface-anatomy.md"));

  for (const marker of [
    "v2.1.277",
    "Bedrock",
    "telemetry",
    "disableAllHooks",
    "allowManagedHooksOnly",
    "instructionFiles",
    "@AGENTS.md",
    "InstructionsLoaded",
    "not proof of non-loading",
  ]) {
    if (!anatomy.includes(marker)) {
      fail(`Claude anatomy: missing conditional loading boundary ${marker}`);
    }
  }

  if (anatomy.includes("does not read `AGENTS.md` directly")) {
    fail("Claude anatomy: obsolete blanket denial of native AGENTS support");
  }

  read(path.join("skill-evals", curator.name, "cases", "conditional-agents-loading.md"));
};

export const runClaudeCandidateContract = function runClaudeCandidateContract(curator, context) {
  const { root, fail, read, snapshotTree } = context;
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "claude-agents-candidates-"));

  try {
    const fixture = createClaudeCandidateFixture(temp, curator, root);

    const { repo, home, ancestorAgents, allowed, excluded, rulePaths, userSettings, args } =
      fixture;

    const before = snapshotTree(temp);
    const result = spawnSync(memoryCuratorNode, args, { encoding: "utf-8" });

    if (!result.stdout.trim()) {
      throw new Error(
        `Claude inventory subprocess returned no JSON (status ${result.status}; error ${result.error?.message ?? "none"}; stderr: ${result.stderr.trim() || "empty"})`,
      );
    }

    const payload = JSON.parse(result.stdout);
    verifyInventoryCandidates(
      payload,
      { status: result.status, ancestorAgents, repo, allowed, excluded, rulePaths },
      fail,
    );
    verifySettingsSignals({ payload, home, repo, result, before, temp, snapshotTree, fail });
    verifyRestrictedSettings({ home, userSettings, args, fail });
    verifyClaudeCandidateScan({ root, curator, repo, home, ancestorAgents, fail });
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }

  verifyClaudeAnatomy(curator, { read, fail });
};

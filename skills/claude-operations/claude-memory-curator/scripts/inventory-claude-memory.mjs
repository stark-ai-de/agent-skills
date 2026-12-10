import { expandHome, fail, parseArgs } from "./scan-cli-options.mjs";
import {
  collectMemoryFiles,
  collectUserFiles,
  derivedMemoryCandidate,
  managedPolicyFiles,
} from "./scan-context-discovery.mjs";
import { relativeToBase, surfaceFor } from "./scan-context-surface.mjs";
import { formatBytes, parseFrontmatter } from "./inventory-file-metadata.mjs";
import { isString } from "./backup-memory-location.mjs";
import fs from "node:fs";
import path from "node:path";
import { collectProjectFiles, isDirectory, isFile } from "./memory-source-discovery.mjs";

const booleanSettings = new Set([true, false]);
const ruleSurfaces = new Set(["claude-project-rule", "claude-user-rule"]);
const managedSurfaces = new Set(["claude-managed-policy", "claude-managed-settings"]);

const usage = function usage() {
  console.log(`Usage: inventory-claude-memory.mjs [--repo PATH] [--claude-home PATH] [--memory-dir PATH] [--json]

List Claude Code memory and instruction files with size, modification metadata,
rule frontmatter, and visible settings signals.

Options:
  --repo PATH         Use PATH instead of the current working directory.
  --claude-home PATH  Use PATH instead of ~/.claude.
  --memory-dir PATH   Include an explicit auto memory directory.
  --json              Print structured JSON instead of text.
  -h, --help          Show this help.

This script is read-only. It does not print context file contents.`);
};

const readJson = function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf-8"));
  } catch {
    return null;
  }
};

const agentsMdSettings = (data) => {
  const mode = data.pluginConfigs?.["agents-md@builtin"]?.options?.instructionFiles;
  const agentsMdPluginEnabled = data.enabledPlugins?.["agents-md@builtin"];

  const knownModes = [
    "claude-md-or-agents-md",
    "claude-md-and-agents-md",
    "claude-md",
    "managed-only",
  ];

  return {
    instructionFiles: knownModes.includes(mode) ? mode : null,
    agentsMdPluginEnabled: booleanSettings.has(agentsMdPluginEnabled)
      ? agentsMdPluginEnabled
      : null,
  };
};

const settingsSignals = function settingsSignals(file) {
  const data = readJson(file);

  if (Object(data) !== data) {
    return null;
  }

  const booleanSignals = Object.fromEntries(
    ["disableAllHooks", "allowManagedHooksOnly"].map((name) => [
      name,
      booleanSettings.has(data[name]) ? data[name] : null,
    ]),
  );

  const objectCounts = Object.fromEntries(
    ["hooks", "permissions"].map((name) => [
      name,
      Object(data[name]) === data[name] ? Object.keys(data[name]).length : null,
    ]),
  );

  return {
    ...agentsMdSettings(data),
    ...booleanSignals,
    autoMemoryEnabled: Object.hasOwn(data, "autoMemoryEnabled")
      ? Boolean(data.autoMemoryEnabled)
      : null,
    autoMemoryDirectory: isString(data.autoMemoryDirectory) ? data.autoMemoryDirectory : null,
    claudeMdExcludes: Array.isArray(data.claudeMdExcludes) ? data.claudeMdExcludes.length : null,
    ...objectCounts,
  };
};

const expandConfiguredPath = function expandConfiguredPath(value) {
  return !value || !isString(value) ? null : expandHome(value);
};

const visibleSettingsFiles = function visibleSettingsFiles(repo, claudeHome) {
  return [
    { path: path.join(claudeHome, "settings.json"), precedence: 1, source: "user" },
    { path: path.join(repo, ".claude", "settings.json"), precedence: 2, source: "project" },
    { path: path.join(repo, ".claude", "settings.local.json"), precedence: 3, source: "local" },
    ...managedPolicyFiles()
      .filter((file) => path.basename(file) !== "CLAUDE.md")
      .map((file) => ({ path: file, precedence: 4, source: "managed-policy" })),
  ].filter((entry) => isFile(entry.path));
};

const configuredAutoMemory = function configuredAutoMemory(repo, claudeHome) {
  const [settings] = visibleSettingsFiles(repo, claudeHome)
    .map((entry) => ({ ...entry, signals: settingsSignals(entry.path) }))
    .filter((entry) => entry.signals?.autoMemoryDirectory)
    .toSorted((a, b) => b.precedence - a.precedence);

  return settings
    ? {
        dir: expandConfiguredPath(settings.signals.autoMemoryDirectory),
        source: settings.path,
        source_scope: settings.source,
      }
    : null;
};

const recordFor = function recordFor(repo, claudeHome, memoryDir, file) {
  let stats;

  try {
    stats = fs.statSync(file);
  } catch {
    return null;
  }

  const surface = surfaceFor(repo, claudeHome, memoryDir, file);
  let instructionFilesSettingScope = null;

  if (surface.includes("settings")) {
    instructionFilesSettingScope = ["claude-user-settings", "claude-managed-settings"].includes(
      surface,
    )
      ? "eligible"
      : "ignored";
  }

  return {
    path: file,
    relative_path: relativeToBase(repo, file),
    surface,
    size_bytes: stats.size,
    size: formatBytes(stats.size),
    modified_at: stats.mtime.toISOString(),
    frontmatter: ruleSurfaces.has(surface) ? parseFrontmatter(file) : null,
    settings: surface.includes("settings") ? settingsSignals(file) : null,
    loading: surface === "claude-agents-md-candidate" ? "unverified" : null,
    instruction_files_setting_scope: instructionFilesSettingScope,
    read_only: managedSurfaces.has(surface),
  };
};

const { claudeHome, explicitMemoryDir, format, repo } = parseArgs({
  showUsage: usage,
  allowMaxFindings: false,
});

if (!isDirectory(repo)) {
  fail(`repo path is not a directory: ${repo}`);
}

const configured = configuredAutoMemory(repo, claudeHome);
const derived = derivedMemoryCandidate(repo, claudeHome);
const memoryDir = explicitMemoryDir ?? configured?.dir ?? (isDirectory(derived) ? derived : null);

const candidateFiles = [
  ...collectProjectFiles(repo),
  ...collectUserFiles(claudeHome),
  ...managedPolicyFiles(),
  ...collectMemoryFiles(memoryDir),
].filter((file) => isFile(file));

const records = [...new Set(candidateFiles)].toSorted().flatMap((file) => {
  const record = recordFor(repo, claudeHome, memoryDir, file);

  return record ? [record] : [];
});

let memorySource = null;

if (explicitMemoryDir) {
  memorySource = "explicit --memory-dir";
} else if (configured) {
  memorySource = `${configured.source_scope}: ${configured.source}`;
} else if (isDirectory(derived)) {
  memorySource = "derived candidate";
}

const payload = {
  repo,
  claude_home: claudeHome,
  auto_memory_dir: memoryDir,
  auto_memory_source: memorySource,
  auto_memory_note: memoryDir
    ? null
    : "No auto memory directory found. Use /memory or pass --memory-dir when Claude Code uses a project-derived path that cannot be proven statically.",
  agents_md_note:
    "AGENTS.md candidates and observed settings do not prove effective loading. Confirm version, provider/feature flags, hook/plugin restrictions, and session evidence; preserve imports for unsupported hosts.",
  files_count: records.length,
  files: records,
  message:
    records.length === 0
      ? "No Claude context files found. Provide --claude-home, --memory-dir, or /memory evidence if needed."
      : undefined,
};

if (format === "json") {
  console.log(JSON.stringify(payload, null, 2));
} else {
  console.log(`Repo: ${repo}`);
  console.log(`Claude home: ${claudeHome}`);
  console.log(payload.agents_md_note);

  if (payload.auto_memory_dir) {
    console.log(`Auto memory: ${payload.auto_memory_dir}`);
  }

  if (payload.auto_memory_note) {
    console.log(payload.auto_memory_note);
  }

  if (records.length === 0) {
    console.log(payload.message);
  } else {
    for (const record of records) {
      const frontmatter = record.frontmatter?.paths
        ? ` paths=${JSON.stringify(record.frontmatter.paths)}`
        : "";

      const settings = record.settings
        ? ` settings=${JSON.stringify(Object.fromEntries(Object.entries(record.settings).filter(([, value]) => value !== null)))}`
        : "";

      const readOnly = record.read_only ? " read-only" : "";
      console.log(
        `${record.size} ${record.modified_at} ${record.surface}${readOnly} ${record.relative_path}${frontmatter}${settings}`,
      );
    }
  }
}

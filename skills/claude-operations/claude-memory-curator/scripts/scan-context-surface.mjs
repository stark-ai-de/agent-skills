import path from "node:path";
import { managedPolicyFiles } from "./scan-context-discovery.mjs";

export const relativeToBase = function relativeToBase(base, file) {
  const relative = path.relative(base, file);

  if (relative === "") {
    return ".";
  }

  if (relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    return file;
  }

  return relative;
};

const relativeInside = function relativeInside(base, file) {
  const relative = path.relative(base, file);

  if (relative === "") {
    return ".";
  }

  if (relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    return null;
  }

  return relative;
};

const homeSurfaces = new Map([
  ["CLAUDE.md", "claude-user-md"],
  ["settings.json", "claude-user-settings"],
]);

const projectSurfaces = new Map([
  ["CLAUDE.md", "claude-project-md"],
  [".claude/CLAUDE.md", "claude-project-md"],
  [".claude/settings.json", "claude-project-settings"],
  [".claude/settings.local.json", "claude-local-settings"],
]);

const homeSurface = function homeSurface(relative) {
  return homeSurfaces.get(relative) ?? (relative?.startsWith("rules/") ? "claude-user-rule" : null);
};

const projectSurface = function projectSurface(relative, basename) {
  if (relative && /(?:^|\/)\.claude\/rules\//u.test(relative)) {
    return "claude-project-rule";
  }

  if (basename === "AGENTS.md") {
    return "claude-agents-md-candidate";
  }

  return (
    projectSurfaces.get(relative) ??
    (relative?.endsWith("CLAUDE.local.md") ? "claude-local-md" : "unknown")
  );
};

const normalizedRelative = function normalizedRelative(base, file) {
  return relativeInside(base, file)?.replaceAll("\\", "/");
};

export const surfaceFor = function surfaceFor(repo, claudeHome, memoryDir, file) {
  const memoryRelative = memoryDir && relativeInside(memoryDir, file);

  if (memoryRelative) {
    return memoryRelative.replaceAll("\\", "/").toLowerCase() === "memory.md"
      ? "claude-auto-memory-entrypoint"
      : "claude-auto-memory-topic";
  }

  const basename = path.basename(file);

  if (managedPolicyFiles().includes(file)) {
    return basename === "CLAUDE.md" ? "claude-managed-policy" : "claude-managed-settings";
  }

  const homeRelative = normalizedRelative(claudeHome, file);
  const repoRelative = normalizedRelative(repo, file);

  return homeSurface(homeRelative) ?? projectSurface(repoRelative, basename);
};

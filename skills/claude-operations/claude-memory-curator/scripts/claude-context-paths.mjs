import path from "node:path";

export const projectCandidates = (repo) =>
  [
    "CLAUDE.md",
    ".claude/CLAUDE.md",
    "CLAUDE.local.md",
    ".claude/settings.json",
    ".claude/settings.local.json",
  ].map((relative) => path.join(repo, relative));

export const userCandidates = (claudeHome) => [
  path.join(claudeHome, "CLAUDE.md"),
  path.join(claudeHome, "settings.json"),
];

export const derivedMemoryCandidate = function derivedMemoryCandidate(repo, claudeHome) {
  const slug = repo.replace(/^[\\/]+/u, "").replaceAll(/[:\\/]+/gu, "-");

  return path.join(claudeHome, "projects", slug, "memory");
};

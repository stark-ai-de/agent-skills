import { readdirSync } from "node:fs";
import path from "node:path";

import { repoTreeUrl, repoUrl } from "./repository-links";
import type { SkillTreeNode } from "./skill-catalog-types";

const compareTreeNodes = function compareTreeNodes(a: SkillTreeNode, b: SkillTreeNode): number {
  if (a.kind !== b.kind) {
    return a.kind === "directory" ? -1 : 1;
  }

  return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" });
};

export const buildSkillTree = function buildSkillTree(
  repoRoot: string,
  relativeDir: string,
): SkillTreeNode {
  const normalizedDir = relativeDir.split(path.sep).join("/");
  const absoluteDir = path.join(repoRoot, normalizedDir);

  const children = readdirSync(absoluteDir, { withFileTypes: true })
    .filter((entry) => entry.name !== ".DS_Store")
    .map((entry) => {
      const childPath = path.join(normalizedDir, entry.name).split(path.sep).join("/");

      if (entry.isDirectory()) {
        return buildSkillTree(repoRoot, childPath);
      }

      return {
        kind: "file",
        name: entry.name,
        path: childPath,
        url: repoUrl(childPath),
      } satisfies SkillTreeNode;
    })
    .toSorted(compareTreeNodes);

  return {
    children,
    kind: "directory",
    name: path.basename(normalizedDir),
    path: normalizedDir,
    url: repoTreeUrl(normalizedDir),
  } satisfies SkillTreeNode;
};

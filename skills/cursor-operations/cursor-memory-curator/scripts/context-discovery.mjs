import path from "node:path";
import { isDirectory } from "./generated/shared/common/read-only-files.mjs";
import { isFile, walkWorkspace } from "./generated/shared/context/read-only-files.mjs";

const collectMemoryBankFiles = function collectMemoryBankFiles(inputPath) {
  const fullPath = path.resolve(inputPath);

  if (isFile(fullPath)) {
    return [fullPath];
  }

  return isDirectory(fullPath) ? walkWorkspace(fullPath) : [];
};

export const contextFiles = function contextFiles(repo, memoryBanks, includeAgents = true) {
  const files = [
    ...walkWorkspace(path.join(repo, ".cursor", "rules"), (file) =>
      /\.(?:[mM][dD][cC]|[mM][dD])$/u.test(file),
    ),
    path.join(repo, ".cursorrules"),
    ...(includeAgents ? walkWorkspace(repo, (file) => path.basename(file) === "AGENTS.md") : []),
  ].filter((file) => isFile(file));

  for (const memoryBank of memoryBanks) {
    files.push(...collectMemoryBankFiles(memoryBank));
  }

  return [...new Set(files)].toSorted();
};

export const relativeToRepo = function relativeToRepo(repo, file) {
  const relative = path.relative(repo, file);

  return relative.startsWith("..") ? file : relative || ".";
};

export const surfaceFor = function surfaceFor(repo, file, memoryBanks) {
  const relative = relativeToRepo(repo, file).replaceAll("\\", "/");

  if (memoryBanks.some((item) => file.startsWith(path.resolve(item)))) {
    return "memory-bank";
  }

  if (relative === ".cursorrules") {
    return "legacy-cursorrules";
  }

  if (path.basename(file) === "AGENTS.md") {
    return "agents-md";
  }

  if (relative.startsWith(".cursor/rules/")) {
    const ruleSurfaces = new Map([
      [".mdc", "cursor-project-rule"],
      [".md", "cursor-project-rule-plain-md"],
    ]);

    const suffix = [...ruleSurfaces.keys()].find((extension) => file.endsWith(extension));

    return ruleSurfaces.get(suffix) ?? "unknown";
  }

  return "unknown";
};

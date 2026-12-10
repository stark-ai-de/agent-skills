import { projectCandidates } from "./claude-context-paths.mjs";
import path from "node:path";
import { isFile, walkWorkspace as walk } from "./lib/shared/context/read-only-files.mjs";

export function collectAncestorAgentFiles(repo) {
  const files = [];
  let directory = path.dirname(path.resolve(repo));

  while (true) {
    const candidate = path.join(directory, "AGENTS.md");
    if (isFile(candidate)) files.push(candidate);

    const parent = path.dirname(directory);
    if (parent === directory) break;
    directory = parent;
  }

  return files;
}

export function collectProjectFiles(repo) {
  return [
    ...collectAncestorAgentFiles(repo),
    ...projectCandidates(repo),
    ...walk(repo, (file) => {
      const name = path.basename(file);
      const relative = path.relative(repo, file).split(path.sep);
      const isProjectRule = relative.some(
        (part, index) => part === ".claude" && relative[index + 1] === "rules",
      );
      return (
        (isProjectRule && file.endsWith(".md")) ||
        name === "CLAUDE.md" ||
        name === "CLAUDE.local.md" ||
        (name === "AGENTS.md" && !path.relative(repo, file).split(path.sep).includes(".agents"))
      );
    }),
  ];
}

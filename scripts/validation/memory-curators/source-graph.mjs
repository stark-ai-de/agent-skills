import fs from "node:fs";
import path from "node:path";

export const readLocalScriptGraph = function readLocalScriptGraph(entry, visited = new Set()) {
  const file = path.resolve(entry);

  if (visited.has(file)) {
    return "";
  }

  visited.add(file);
  const source = fs.readFileSync(file, "utf-8");

  const imports = [
    ...source.matchAll(/^import\s+(?:[\w\s*,{}$]+\s+from\s+)?["'](?<relative>\.[^"']+)["']/gmu),
    ...source.matchAll(/await import\(["'](?<relative>\.[^"']+)["']\)/gu),
  ];

  return [
    source,
    ...imports.map(({ groups }) =>
      readLocalScriptGraph(path.resolve(path.dirname(file), groups.relative), visited),
    ),
  ].join("\n");
};

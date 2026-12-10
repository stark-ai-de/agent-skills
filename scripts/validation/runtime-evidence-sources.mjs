import fs from "node:fs";
import path from "node:path";

const repositoryRoot = path.resolve(import.meta.dirname, "../..");

export const read = function read(relativePath) {
  return fs.readFileSync(path.join(repositoryRoot, relativePath), "utf-8");
};

export const readJson = function readJson(relativePath) {
  return JSON.parse(read(relativePath));
};

const walkRelativeFiles = function walkRelativeFiles(relativeDirectory, predicate) {
  const files = [];
  const start = path.join(repositoryRoot, relativeDirectory);

  if (!fs.existsSync(start)) {
    return files;
  }

  const visit = function visit(directory) {
    for (const entry of fs
      .readdirSync(directory, { withFileTypes: true })
      .toSorted((left, right) => left.name.localeCompare(right.name))) {
      const absolutePath = path.join(directory, entry.name);

      if (entry.isDirectory()) {
        visit(absolutePath);
      } else if (entry.isFile()) {
        const relativePath = path.relative(repositoryRoot, absolutePath).split(path.sep).join("/");

        if (predicate(relativePath)) {
          files.push(relativePath);
        }
      }
    }
  };

  visit(start);

  return files;
};

export const automationSources = function automationSources() {
  const workflows = walkRelativeFiles(".github/workflows", (relativePath) =>
    /\.ya?ml$/u.test(relativePath),
  );

  const actions = walkRelativeFiles(".github/actions", (relativePath) =>
    /\/action\.ya?ml$/u.test(relativePath),
  );

  return [...workflows, ...actions]
    .toSorted()
    .map((relativePath) => ({ relativePath, text: read(relativePath) }));
};

export const scriptSources = function scriptSources() {
  return walkRelativeFiles("scripts", (relativePath) => relativePath.endsWith(".mjs")).map(
    (relativePath) => ({ relativePath, text: read(relativePath) }),
  );
};

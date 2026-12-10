import fs from "node:fs";
import path from "node:path";

export const filesUnder = function filesUnder(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name);

    return entry.isDirectory() ? filesUnder(file) : [file];
  });
};

export const inspectLocalReferences = (text, { file, fileRel, dir }, errors) => {
  for (const match of text.matchAll(/\[[^\]]*\]\((?<reference>[^\s)]+\.md)(?:#[^)]*)?\)/gu)) {
    if (/^https?:/u.test(match.groups.reference)) {
      continue;
    }

    const destination = path.resolve(path.dirname(file), match.groups.reference);

    if (!destination.startsWith(`${dir}${path.sep}`) || !fs.existsSync(destination)) {
      errors.push(`${fileRel}: unresolved or non-local skill reference ${match.groups.reference}`);
    }
  }
};

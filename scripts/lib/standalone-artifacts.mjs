import fs from "node:fs";
import path from "node:path";
import { lstatIfPresent } from "./source-walk.mjs";

const directoryEntryErrors = (root, output, skills) => {
  const expectedNames = new Set([...skills.map((entry) => `${entry.name}.zip`), "SHA256SUMS"]);
  const errors = [];

  for (const entry of fs.readdirSync(output, { withFileTypes: true })) {
    if (!expectedNames.has(entry.name)) {
      errors.push(`unexpected ${path.relative(root, path.join(output, entry.name))}`);
    } else if (!entry.isFile()) {
      errors.push(`standalone output entry is not a regular file: ${entry.name}`);
    }
  }

  return errors;
};

export const inspectStandaloneOutput = (root, output, skills, { check = true } = {}) => {
  const stat = lstatIfPresent(output);

  if (!check || !stat) {
    return { stat, errors: [] };
  }

  if (stat.isSymbolicLink()) {
    return { stat, errors: [`standalone output is a symlink: ${path.relative(root, output)}`] };
  }

  if (!stat.isDirectory()) {
    return {
      stat,
      errors: [`standalone output is not a directory: ${path.relative(root, output)}`],
    };
  }

  return { stat, errors: directoryEntryErrors(root, output, skills) };
};

import { readStats, walkFiles } from "../common/read-only-files.mjs";
import { ignoredDirectories } from "../common/workspace-files.mjs";

export const isFile = (value) => readStats(value)?.isFile() ?? false;

export const walkWorkspace = (directory, predicate = () => true) =>
  walkFiles(directory, { predicate, ignoredDirectories });

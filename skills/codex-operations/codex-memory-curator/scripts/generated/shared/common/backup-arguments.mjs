import path from "node:path";
import { parseCliOptions } from "./cli-options.mjs";
import { expandHome } from "./cli-paths.mjs";
import { fail } from "./backup-cli-support.mjs";

const validateRootAlias = function validateRootAlias({ backupRoot, backupRootAlias }) {
  if (backupRoot && !backupRootAlias) {
    fail("--backup-root requires --backup-root-alias for portable recovery.");
  }

  if (!backupRoot && backupRootAlias) {
    fail("--backup-root-alias requires --backup-root.");
  }

  if (backupRootAlias && !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/u.test(backupRootAlias)) {
    fail("--backup-root-alias must be a portable name without path separators.");
  }
};

export const parseBackupArguments = function parseBackupArguments({
  usage,
  defaults,
  values,
  resolvePath = expandHome,
}) {
  const suppliedOptions = new Set();

  const options = parseCliOptions({
    usage,
    suppliedOptions,
    flags: new Map(),
    defaults: {
      repo: process.cwd(),
      backupRoot: null,
      backupRootAlias: null,
      includePaths: [],
      ...defaults,
    },
    values: new Map([
      ["--repo", ["repo"]],
      ["--backup-root", ["backupRoot"]],
      ["--backup-root-alias", ["backupRootAlias", "a name"]],
      ["--include", ["includePaths"]],
      ...values,
    ]),
  });

  validateRootAlias(options);

  return {
    ...options,
    suppliedOptions,
    repo: path.resolve(options.repo),
    backupRoot: options.backupRoot ? resolvePath(options.backupRoot) : null,
    includePaths: options.includePaths.map((value) => resolvePath(value)),
  };
};

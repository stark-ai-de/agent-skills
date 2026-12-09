import os from "node:os";
import path from "node:path";

const optionsByFlag = new Map([
  ["--repo", "repo"],
  ["--backup-root", "backupRoot"],
  ["--backup-root-alias", "backupRootAlias"],
  ["--include", "includePaths"],
  ["--codex-home", "codexHome"],
]);

const expandHome = (value) => {
  if (value === "~") {
    return os.homedir();
  }

  return value.startsWith("~/") ? path.join(os.homedir(), value.slice(2)) : path.resolve(value);
};

const assignOption = (options, flag, value, fail) => {
  const name = optionsByFlag.get(flag);

  if (!name) {
    fail(`unknown argument: ${flag}`);
  }

  if (!value) {
    const expected = flag === "--backup-root-alias" ? "a name" : "a path";

    fail(`${flag} requires ${expected}.`);
  }

  if (name === "includePaths") {
    options.includePaths.push(expandHome(value));
  } else {
    options[name] = value;
  }
};

const validateBackupRoot = ({ backupRoot, backupRootAlias }, fail) => {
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

export const parseArgs = (args, { fail, usage }) => {
  const options = {
    repo: process.cwd(),
    backupRoot: null,
    backupRootAlias: null,
    codexHome: process.env.CODEX_HOME || path.join(os.homedir(), ".codex"),
    includePaths: [],
  };

  for (let index = 0; index < args.length; index += 2) {
    const flag = args[index];

    if (flag === "-h" || flag === "--help") {
      usage();
      process.exit(0);
    }

    assignOption(options, flag, args[index + 1], fail);
  }

  validateBackupRoot(options, fail);

  return {
    backupRoot: options.backupRoot ? expandHome(options.backupRoot) : null,
    backupRootAlias: options.backupRootAlias,
    codexHome: expandHome(options.codexHome),
    includePaths: options.includePaths,

    repo: path.resolve(options.repo),
  };
};

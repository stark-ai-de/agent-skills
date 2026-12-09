import path from "node:path";

const optionsByFlag = new Map([
  ["--repo", "repo"],
  ["--backup-root", "backupRoot"],
  ["--backup-root-alias", "backupRootAlias"],
  ["--include", "includePaths"],
  ["--memory-bank", "memoryBanks"],
]);

const assignOption = (options, flag, value, fail) => {
  const name = optionsByFlag.get(flag);

  if (!name) {
    fail(`unknown argument: ${flag}`);
  }

  if (!value) {
    const expected = flag === "--backup-root-alias" ? "a name" : "a path";

    fail(`${flag} requires ${expected}.`);
  }

  if (name === "includePaths" || name === "memoryBanks") {
    options[name].push(path.resolve(value));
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
    memoryBanks: [],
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
    backupRoot: options.backupRoot ? path.resolve(options.backupRoot) : null,
    backupRootAlias: options.backupRootAlias,
    includePaths: options.includePaths,
    memoryBanks: options.memoryBanks,
    repo: path.resolve(options.repo),
  };
};

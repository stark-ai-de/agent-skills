import os from "node:os";
import path from "node:path";

const optionsByFlag = new Map([
  ["--repo", "repo"],
  ["--claude-home", "claudeHome"],
  ["--memory-dir", "explicitMemoryDir"],
  ["--backup-root", "backupRoot"],
  ["--backup-root-alias", "backupRootAlias"],
  ["--include", "includePaths"],
]);

export const expandHome = (value) => {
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

  if (name === "claudeHome") {
    options.claudeHomeWasExplicit = true;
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

const optionalPath = (value) => (value ? expandHome(value) : null);

export const parseArgs = (args, { fail, usage }) => {
  const options = {
    repo: process.cwd(),
    claudeHome: path.join(os.homedir(), ".claude"),
    claudeHomeWasExplicit: false,
    explicitMemoryDir: null,
    backupRoot: null,
    backupRootAlias: null,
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
    claudeHome: expandHome(options.claudeHome),
    claudeHomeWasExplicit: options.claudeHomeWasExplicit,
    backupRoot: optionalPath(options.backupRoot),
    backupRootAlias: options.backupRootAlias,
    explicitMemoryDir: optionalPath(options.explicitMemoryDir),
    includePaths: options.includePaths,
    repo: path.resolve(options.repo),
  };
};

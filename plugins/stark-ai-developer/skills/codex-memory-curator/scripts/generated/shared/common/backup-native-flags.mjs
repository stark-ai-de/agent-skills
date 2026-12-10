import fs from "node:fs";

const forceFallback =
  process.env.NODE_ENV === "test" &&
  process.env.AGENT_MEMORY_CURATOR_TEST_FORCE_NO_NOFOLLOW === "1";

const noFollow = forceFallback ? undefined : fs.constants.O_NOFOLLOW;

export const secureOpenFlags = function secureOpenFlags(base, label, { nonBlocking = false } = {}) {
  let flags = base;

  if (Number.isInteger(noFollow)) {
    flags += noFollow;
  }

  if (nonBlocking) {
    if (!Number.isInteger(fs.constants.O_NONBLOCK)) {
      throw new TypeError(`${label} cannot be opened safely because O_NONBLOCK is unavailable`);
    }

    flags += fs.constants.O_NONBLOCK;
  }

  return flags;
};

export const openExclusiveBackup = function openExclusiveBackup(name, label) {
  return fs.openSync(
    name,
    secureOpenFlags(fs.constants.O_RDWR + fs.constants.O_CREAT + fs.constants.O_EXCL, label),
    0o600,
  );
};

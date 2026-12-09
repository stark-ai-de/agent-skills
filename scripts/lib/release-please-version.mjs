export const FIRST_AUTOMATED_RELEASE_VERSION = "0.21.0";

export const automatedReleaseVersionSupported = function automatedReleaseVersionSupported(version) {
  if (!/^\d+\.\d+\.\d+$/u.test(version ?? "")) {
    return false;
  }

  const current = version.split(".").map(Number);
  const minimum = FIRST_AUTOMATED_RELEASE_VERSION.split(".").map(Number);

  for (let index = 0; index < 3; index += 1) {
    if (current[index] !== minimum[index]) {
      return current[index] > minimum[index];
    }
  }

  return true;
};

export const nextVersion = function nextVersion(version, kind) {
  const [major, minor, patch] = version.split(".").map(Number);

  if (kind === "patch") {
    return `${major}.${minor}.${patch + 1}`;
  }

  if (kind === "minor") {
    return `${major}.${minor + 1}.0`;
  }

  return major === 0 ? `0.${minor + 1}.0` : `${major + 1}.0.0`;
};

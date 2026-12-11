import compare from "semver/functions/compare.js";
import valid from "semver/functions/valid.js";

export const compareReleaseVersions = (candidate, previous) => {
  if (!valid(candidate) || (previous !== undefined && !valid(previous))) {
    throw new Error("Release version must be valid SemVer");
  }

  return previous === undefined ? 1 : compare(candidate, previous);
};

export const checkReleaseVersion = (candidate, previous) => {
  const order = compareReleaseVersions(candidate.version, previous?.version);
  const bytesChanged = candidate.payload !== previous?.payload;

  if (order < 0 || (order === 0 && bytesChanged)) {
    throw new Error(
      `${candidate.name} requires a new plugin or package version higher than ${previous.version}; got ${candidate.version}`,
    );
  }

  return order > 0;
};

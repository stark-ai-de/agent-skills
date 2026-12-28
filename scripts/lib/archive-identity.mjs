const REQUIRED_ARCHIVES = ["portable", "openai", "openaiSkillsOnly", "claude"];
const ALL_PLATFORMS = ["linux", "darwin", "win32"];
const DEFAULT_CI_PLATFORMS = ["linux", "win32"];

const checkArchiveEntries = (os, report, errors) => {
  for (const name of REQUIRED_ARCHIVES) {
    const entry = report.archives?.[name];

    if (
      !entry ||
      !/^[a-f0-9]{64}$/u.test(entry.sha256 ?? "") ||
      !Number.isSafeInteger(entry.bytes) ||
      entry.bytes <= 0
    ) {
      errors.push(`${os}: missing or invalid ${name} archive identity`);
    }
  }
};

const checkReports = (identities, platforms, errors) => {
  for (const { os, report } of identities) {
    if (!platforms.includes(report.os) || report.archiveProfile !== "zip-store-v1") {
      errors.push(`${os}: unsupported platform or archive profile`);
    }

    checkArchiveEntries(os, report, errors);
  }
};

const sameArchive = (expected, actual) =>
  expected?.sha256 === actual?.sha256 && expected?.bytes === actual?.bytes;

const compareReports = (identities, errors) => {
  const [reference] = identities;

  for (const current of identities.slice(1)) {
    for (const name of REQUIRED_ARCHIVES) {
      const expected = reference.report.archives?.[name];
      const actual = current.report.archives?.[name];

      if (!sameArchive(expected, actual)) {
        errors.push(
          `${name}: ${reference.os} ${expected?.sha256} != ${current.os} ${actual?.sha256}`,
        );
      }
    }
  }
};

export const archiveIdentityErrors = function archiveIdentityErrors(
  identities,
  { includeMacos = true } = {},
) {
  const platforms = includeMacos ? ALL_PLATFORMS : DEFAULT_CI_PLATFORMS;
  const errors = [];

  for (const os of platforms) {
    if (identities.filter(({ report }) => report.os === os).length !== 1) {
      errors.push(`need exactly one ${os} archive identity report`);
    }
  }

  checkReports(identities, platforms, errors);

  compareReports(identities, errors);

  return errors;
};

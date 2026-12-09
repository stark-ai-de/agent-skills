export const semverPattern = /^\d+\.\d+\.\d+$/u;

export const jsonDocument = (text) => {
  if (!text) {
    return null;
  }

  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

export const releaseDocumentVersion = (text, key) => jsonDocument(text)?.[key] ?? null;

export const compareSemver = (left, right) => {
  const leftParts = left.split(".").map(Number);
  const rightParts = right.split(".").map(Number);

  for (let index = 0; index < 3; index += 1) {
    if (leftParts[index] !== rightParts[index]) {
      return leftParts[index] - rightParts[index];
    }
  }

  return 0;
};

export const isVersionIncrease = (previous, next) =>
  [previous, next].every((version) => semverPattern.test(version ?? "")) &&
  compareSemver(next, previous) > 0;

import path from "node:path";

export const isString = function isString(value) {
  return Object.getPrototypeOf(value ?? false) === String.prototype && value === String(value);
};

const readSettingsJson = function readSettingsJson(file, { readStablePath, fail }) {
  let data;

  try {
    data = JSON.parse(readStablePath(file, "Claude settings").toString("utf-8"));
  } catch (error) {
    fail(`could not parse Claude settings JSON: ${file}: ${error.message}`, 1);
  }

  if (!data || Object.getPrototypeOf(data) !== Object.prototype) {
    fail(`Claude settings JSON must contain an object: ${file}`, 1);
  }

  return data;
};

export const configuredAutoMemory = function configuredAutoMemory(repo, claudeHome, context) {
  const { isLegacyRegularFile, expandHome, fail } = context;

  const settings = [
    path.join(claudeHome, "settings.json"),
    path.join(repo, ".claude", "settings.json"),
    path.join(repo, ".claude", "settings.local.json"),
  ];

  const existing = [];

  for (const file of settings) {
    if (isLegacyRegularFile(file)) {
      existing.push(file);
    }
  }

  const parsed = existing.map((file) => ({ data: readSettingsJson(file, context), file }));

  for (const { data, file } of parsed.toReversed()) {
    if (!Object.hasOwn(data, "autoMemoryDirectory")) {
      continue;
    }

    if (!isString(data.autoMemoryDirectory)) {
      fail(`configured autoMemoryDirectory must be a string: ${file}`, 1);
    }

    const configured = data.autoMemoryDirectory.trim();

    if (!configured) {
      fail(`configured autoMemoryDirectory must be a non-empty path: ${file}`, 1);
    }

    return expandHome(configured);
  }

  return null;
};

export const derivedMemoryCandidate = function derivedMemoryCandidate(repo, claudeHome) {
  const slug = repo.replace(/^[\\/]+/u, "").replaceAll(/[:\\/]+/gu, "-");

  return path.join(claudeHome, "projects", slug, "memory");
};

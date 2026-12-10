import { mkdir, open, readFile, lstat, realpath } from "node:fs/promises";
import path from "node:path";

export const regular = async function regular(file) {
  const stat = await lstat(file);

  if (!stat.isFile() || stat.isSymbolicLink()) {
    throw new Error("Store file must be regular");
  }
};

const verifyDirectory = async function verifyDirectory(directory, stat) {
  if (!stat.isDirectory() || stat.isSymbolicLink() || (await realpath(directory)) !== directory) {
    throw new Error("Store must be a real directory without symlink ancestors");
  }
};

const inspectAncestors = async function inspectAncestors(ancestors, index = 0) {
  const directory = ancestors[index];

  if (directory === undefined) {
    return [];
  }

  let stat;

  try {
    stat = await lstat(directory);
  } catch (error) {
    if (error.code !== "ENOENT") {
      throw error;
    }

    return ancestors.slice(index);
  }

  await verifyDirectory(directory, stat);

  return inspectAncestors(ancestors, index + 1);
};

const inspectDirectoryPath = (resolved) => {
  const volume = path.parse(resolved).root;
  const parts = resolved.slice(volume.length).split(path.sep).filter(Boolean);
  const ancestors = parts.map((_, index) => path.join(volume, ...parts.slice(0, index + 1)));

  return inspectAncestors(ancestors);
};

const createDirectory = async function createDirectory(directory) {
  try {
    await mkdir(directory, { mode: 0o700 });
  } catch (error) {
    if (error.code !== "EEXIST") {
      throw error;
    }
  }

  await verifyDirectory(directory, await lstat(directory));
};

export const root = async function root(directory, create = false) {
  const resolved = path.resolve(directory);
  const missing = await inspectDirectoryPath(resolved);

  if (missing.length && !create) {
    throw Object.assign(new Error("Store directory does not exist"), { code: "ENOENT" });
  }

  // Each parent must exist and pass verification before its child is created.
  let parentsReady = Promise.resolve();

  for (const directoryPath of missing) {
    parentsReady = parentsReady.then(() => createDirectory(directoryPath));
  }

  await parentsReady;

  return resolved;
};

export const readJson = async function readJson(file) {
  await regular(file);

  return JSON.parse(await readFile(file, "utf-8"));
};

export const put = async function put(file, value) {
  const handle = await open(file, "wx", 0o600);

  try {
    await handle.writeFile(value);
    await handle.sync();
  } finally {
    await handle.close();
  }
};

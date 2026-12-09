import {
  closeSync,
  constants,
  existsSync,
  fstatSync,
  linkSync,
  lstatSync,
  mkdtempSync,
  openSync,
  readSync,
  renameSync,
  rmdirSync,
  unlinkSync,
} from "node:fs";
import nodePath from "node:path";

import { sameFileIdentity } from "./render-artifact-identity.mjs";

export const defaultOperations = Object.freeze({
  closeSync,
  existsSync,
  fstatSync,
  linkSync,
  lstatSync,
  mkdtempSync,
  openSync,
  readSync,
  renameSync,
  rmdirSync,
  unlinkSync,
});

const stagingComponentPaths = function stagingComponentPaths(stagingDir) {
  const absolute = nodePath.resolve(stagingDir);
  const { root } = nodePath.parse(absolute);
  const components = [root];
  let current = root;

  for (const segment of absolute.slice(root.length).split(nodePath.sep).filter(Boolean)) {
    current = nodePath.join(current, segment);
    components.push(current);
  }

  return { absolute, components };
};

const inspectStagingComponent = function inspectStagingComponent(component, operations) {
  let stat;

  try {
    stat = operations.lstatSync(component);
  } catch (error) {
    throw new Error(`render staging path component could not be inspected: ${component}`, {
      cause: error,
    });
  }

  if (stat.isSymbolicLink?.() || !stat.isDirectory?.()) {
    throw new Error(`render staging path component is not a regular directory: ${component}`);
  }

  return { path: component, dev: stat.dev, ino: stat.ino };
};

const directoryIdentity = function directoryIdentity(handle, operations, description) {
  let stat;

  try {
    stat = operations.fstatSync(handle);
  } catch (error) {
    throw new Error(`${description} descriptor could not be inspected`, { cause: error });
  }

  if (!stat.isDirectory?.()) {
    throw new Error(`${description} descriptor is not a directory`);
  }

  return { dev: stat.dev, ino: stat.ino };
};

const verifyOpenedPath = (components, before, identity, { operations, description }) => {
  for (const [index, component] of components.entries()) {
    const current = inspectStagingComponent(component, operations);

    if (!sameFileIdentity(before[index], current)) {
      throw new Error(`${description} path changed while its descriptor was opened`);
    }
  }

  if (!sameFileIdentity(before.at(-1), identity)) {
    throw new Error(`${description} descriptor does not match its verified path`);
  }
};

export const verifyRenderDirectoryBinding = function verifyRenderDirectoryBinding(
  binding,
  { operations = defaultOperations, description = "render directory" } = {},
) {
  if (
    !binding ||
    !Number.isInteger(binding.handle) ||
    binding.descriptorPath !== `/proc/self/fd/${binding.handle}`
  ) {
    throw new Error(`${description} binding is missing or invalid`);
  }

  const current = directoryIdentity(binding.handle, operations, description);

  if (!sameFileIdentity(binding, current)) {
    throw new Error(`${description} descriptor identity changed`);
  }
};

export const openRenderDirectoryBinding = function openRenderDirectoryBinding(
  directoryPath,
  { operations = defaultOperations, description = "render output parent" } = {},
) {
  if (process.platform !== "linux" || !operations.existsSync("/proc/self/fd")) {
    throw new Error("descriptor-anchored rendering requires Linux /proc/self/fd support");
  }

  const { absolute, components } = stagingComponentPaths(directoryPath);
  const before = components.map((component) => inspectStagingComponent(component, operations));
  let handle;

  try {
    handle = operations.openSync(absolute, constants.O_DIRECTORY + constants.O_NOFOLLOW);
    const identity = directoryIdentity(handle, operations, description);

    verifyOpenedPath(components, before, identity, { operations, description });

    const binding = Object.freeze({
      handle,
      descriptorPath: `/proc/self/fd/${handle}`,
      lexicalPath: absolute,
      dev: identity.dev,
      ino: identity.ino,
    });

    verifyRenderDirectoryBinding(binding, { operations, description });

    return binding;
  } catch (error) {
    if (Number.isInteger(handle)) {
      operations.closeSync(handle);
    }

    throw error;
  }
};

export const createRenderStagingDirectory = function createRenderStagingDirectory(
  parentBinding,
  prefix = ".drawio-render-",
  { operations = defaultOperations } = {},
) {
  verifyRenderDirectoryBinding(parentBinding, {
    operations,
    description: "render output parent",
  });
  const createdPath = operations.mkdtempSync(nodePath.join(parentBinding.descriptorPath, prefix));
  const directoryName = nodePath.basename(createdPath);

  if (!directoryName.startsWith(prefix) || directoryName === prefix) {
    throw new Error("render staging directory has an unexpected name");
  }

  verifyRenderDirectoryBinding(parentBinding, {
    operations,
    description: "render output parent",
  });

  const directoryFlags = constants.O_DIRECTORY + constants.O_NOFOLLOW;
  let handle;

  try {
    handle = operations.openSync(
      nodePath.join(parentBinding.descriptorPath, directoryName),
      directoryFlags,
    );
    const identity = directoryIdentity(handle, operations, "render staging directory");

    const binding = Object.freeze({
      handle,
      descriptorPath: `/proc/self/fd/${handle}`,
      lexicalPath: nodePath.join(parentBinding.lexicalPath, directoryName),
      directoryName,
      dev: identity.dev,
      ino: identity.ino,
    });

    verifyRenderDirectoryBinding(binding, {
      operations,
      description: "render staging directory",
    });
    verifyRenderDirectoryBinding(parentBinding, {
      operations,
      description: "render output parent",
    });

    return binding;
  } catch (error) {
    if (Number.isInteger(handle)) {
      operations.closeSync(handle);
    }

    throw error;
  }
};

export const verifyRenderStagingIdentity = function verifyRenderStagingIdentity(
  stagingDir,
  expectedIdentity,
  { operations = defaultOperations } = {},
) {
  if (nodePath.resolve(stagingDir) !== expectedIdentity?.descriptorPath) {
    throw new Error("render staging descriptor path does not match its binding");
  }

  verifyRenderDirectoryBinding(expectedIdentity, {
    operations,
    description: "render staging directory",
  });
};

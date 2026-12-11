import { closeSync, fstatSync, mkdirSync, openSync } from "node:fs";
import { fail } from "./export-errors.mjs";
import { outputDirectoryIdentity } from "./export-directory-handles.mjs";

const openChild = function openChild(anchored, directoryFlags, label) {
  try {
    return openSync(anchored, directoryFlags);
  } catch (error) {
    if (error?.code !== "ENOENT") {
      fail("ROOT_ESCAPE", `${label} parent component could not be opened safely`, "io");
    }
  }

  // Mutate only below the held directory descriptor. A concurrent creator is
  // acceptable only when the no-follow open proves it created a real directory.
  try {
    mkdirSync(anchored);
  } catch (error) {
    if (error?.code !== "EEXIST") {
      fail("INVALID_OUTPUT", `${label} parent component could not be created`, "io");
    }
  }

  try {
    return openSync(anchored, directoryFlags);
  } catch {
    fail("ROOT_ESCAPE", `${label} parent component became unsafe`, "io");
  }
};

export const bindChildDirectory = function bindChildDirectory({
  root,
  next,
  anchored,
  directoryFlags,
  label,
}) {
  const childDescriptor = openChild(anchored, directoryFlags, label);
  const childStats = fstatSync(childDescriptor);

  if (!childStats.isDirectory()) {
    closeSync(childDescriptor);
    fail("INVALID_OUTPUT", `${label} parent component is not a directory`, "io");
  }

  let lexical;

  try {
    lexical = outputDirectoryIdentity(root, next, label);
  } catch (error) {
    closeSync(childDescriptor);
    throw error;
  }

  if (lexical.dev !== childStats.dev || lexical.ino !== childStats.ino) {
    closeSync(childDescriptor);
    fail("INVALID_OUTPUT", `${label} parent component changed during creation`, "io");
  }

  return childDescriptor;
};

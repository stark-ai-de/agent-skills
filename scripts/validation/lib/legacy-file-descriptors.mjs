import fs from "node:fs";

import { toPosix } from "./legacy-paths.mjs";

export const statDescriptor = (descriptor) => fs.fstatSync(descriptor, { bigint: true });

export const stableOpenFlags = () => {
  const { O_RDONLY, O_NOFOLLOW, O_NONBLOCK } = fs.constants;

  if (!Number.isInteger(O_NOFOLLOW) || !Number.isInteger(O_NONBLOCK)) {
    return null;
  }

  // These independent POSIX flags occupy disjoint bits.
  return O_RDONLY + O_NOFOLLOW + O_NONBLOCK;
};

export const readDescriptorBytes = (descriptor, buffer) => {
  const expectedLength = buffer.length;
  let offset = 0;

  while (offset < expectedLength) {
    const read = fs.readSync(descriptor, buffer, offset, expectedLength - offset, offset);

    if (read === 0) {
      break;
    }

    offset += read;
  }

  const extra = Buffer.alloc(1);
  const extraLength = fs.readSync(descriptor, extra, 0, 1, expectedLength);

  return offset === expectedLength && extraLength === 0;
};

export const closeDescriptor = (
  descriptor,
  errors,
  description,
  { ignoreBadDescriptor = false } = {},
) => {
  try {
    fs.closeSync(descriptor);
  } catch (error) {
    if (!ignoreBadDescriptor || error?.code !== "EBADF") {
      errors.push(`${description}: ${error.message}`);
    }
  }
};

const openRegularCandidate = (file, openFlags, errors, { relativePath, purpose }) => {
  try {
    return fs.openSync(file, openFlags);
  } catch (error) {
    if (purpose === "runtime payload entry" && error?.code === "ELOOP") {
      errors.push(
        `${relativePath}: runtime payload entries and path components must be symlink-free`,
      );
    } else {
      errors.push(
        `${relativePath}: unable to open ${purpose} without following symlinks or blocking: ${error.message}`,
      );
    }

    return null;
  }
};

export const openObservedFile = (
  inspected,
  errors,
  { relativePath, purpose, testOnlyReadPhaseHook },
) => {
  const openFlags = stableOpenFlags();

  if (openFlags === null) {
    errors.push(`${relativePath}: safe descriptor reads require O_NOFOLLOW and O_NONBLOCK`);

    return null;
  }

  const onPhase = (phase) =>
    testOnlyReadPhaseHook?.({
      file: inspected.file,
      openFlags,
      relativePath: toPosix(inspected.normalized),
      phase,
    });

  onPhase("before-open");

  const descriptor = openRegularCandidate(inspected.file, openFlags, errors, {
    relativePath,
    purpose,
  });

  if (descriptor === null) {
    return null;
  }

  return { descriptor, openFlags, onPhase };
};

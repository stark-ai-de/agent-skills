import { createHash } from "node:crypto";

const IO_BUFFER_BYTES = 64 * 1024;

export const sameFileIdentity = (left, right) =>
  left?.dev === right?.dev && left?.ino === right?.ino;

export const sameArtifactSnapshot = (left, right) =>
  sameFileIdentity(left, right) &&
  left.size === right.size &&
  left.mtimeMs === right.mtimeMs &&
  left.ctimeMs === right.ctimeMs;

export const readDescriptorDigest = (handle, size, options) => {
  const digest = createHash("sha256");
  const buffer = Buffer.allocUnsafe(Math.min(IO_BUFFER_BYTES, size));
  let position = 0;

  while (position < size) {
    const requested = Math.min(buffer.length, size - position);
    const bytesRead = options.operations.readSync(handle, buffer, 0, requested, position);

    if (
      (options.integerReads && !Number.isInteger(bytesRead)) ||
      bytesRead <= 0 ||
      bytesRead > requested
    ) {
      options.fail("changed");
    }

    digest.update(buffer.subarray(0, bytesRead));
    position += bytesRead;
  }

  const probe = Buffer.allocUnsafe(1);

  if (options.operations.readSync(handle, probe, 0, 1, size) !== 0) {
    options.fail("grew");
  }

  return digest.digest("hex");
};

import { createHash } from "node:crypto";

const IO_BUFFER_BYTES = 64 * 1024;
const MAX_RENDER_ARTIFACT_BYTES = 256 * 1024 * 1024;

const verifyReadCount = (bytesRead, requested) => {
  if (!Number.isInteger(bytesRead) || bytesRead <= 0 || bytesRead > requested) {
    throw new Error("installed render artifact changed while it was fingerprinted");
  }
};

export const descriptorDigest = function descriptorDigest(handle, size, operations) {
  if (!Number.isSafeInteger(size) || size < 0 || size > MAX_RENDER_ARTIFACT_BYTES) {
    throw new Error("installed render artifact size exceeds the fingerprint limit");
  }

  const digest = createHash("sha256");
  const buffer = Buffer.allocUnsafe(Math.min(IO_BUFFER_BYTES, size));
  let position = 0;

  while (position < size) {
    const requested = Math.min(buffer.length, size - position);
    const bytesRead = operations.readSync(handle, buffer, 0, requested, position);

    verifyReadCount(bytesRead, requested);

    digest.update(buffer.subarray(0, bytesRead));
    position += bytesRead;
  }

  const probe = Buffer.allocUnsafe(1);

  if (operations.readSync(handle, probe, 0, 1, size) !== 0) {
    throw new Error("installed render artifact grew while it was fingerprinted");
  }

  return digest.digest("hex");
};

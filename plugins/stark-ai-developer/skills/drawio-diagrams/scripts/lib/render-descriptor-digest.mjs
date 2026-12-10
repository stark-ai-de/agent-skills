import { readDescriptorDigest } from "./artifact-digest.mjs";

const MAX_RENDER_ARTIFACT_BYTES = 256 * 1024 * 1024;

export const descriptorDigest = function descriptorDigest(handle, size, operations) {
  if (!Number.isSafeInteger(size) || size < 0 || size > MAX_RENDER_ARTIFACT_BYTES) {
    throw new Error("installed render artifact size exceeds the fingerprint limit");
  }

  return readDescriptorDigest(handle, size, {
    operations,
    integerReads: true,
    fail: (change) => {
      throw new Error(`installed render artifact ${change} while it was fingerprinted`);
    },
  });
};

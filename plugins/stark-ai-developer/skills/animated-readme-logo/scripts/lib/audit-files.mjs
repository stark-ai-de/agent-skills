import fs from "node:fs";
import { auditFailure } from "./audit-errors.mjs";

export const formatBytes = function formatBytes(bytes) {
  if (bytes < 1024) {
    return `${bytes} B`;
  }

  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

export const readUtf8FileBounded = function readUtf8FileBounded(file, maxBytes, label) {
  const handle = fs.openSync(file, (fs.constants.O_RDONLY ?? 0) + (fs.constants.O_NONBLOCK ?? 0));

  try {
    const stat = fs.fstatSync(handle);

    if (!stat.isFile()) {
      throw auditFailure(`${label} must resolve to a regular file`, "NOT_REGULAR_FILE");
    }

    if (stat.size > maxBytes) {
      throw auditFailure(`${label} exceeds the ${maxBytes}-byte audit limit`, "FILE_TOO_LARGE");
    }

    const buffer = Buffer.alloc(stat.size);
    let offset = 0;

    while (offset < buffer.length) {
      const bytesRead = fs.readSync(handle, buffer, offset, buffer.length - offset, null);

      if (bytesRead === 0) {
        break;
      }

      offset += bytesRead;
    }

    return buffer.subarray(0, offset).toString("utf-8");
  } finally {
    fs.closeSync(handle);
  }
};

import { closeSync, fstatSync, openSync, readSync } from "node:fs";
import { TextDecoder } from "node:util";
import { ExportError, fail } from "./export-errors.mjs";

const readBytes = function readBytes(descriptor, size, maximumBytes, { label, code }) {
  const buffer = Buffer.allocUnsafe(size + 1);
  let bytesRead = 0;

  while (bytesRead < buffer.length) {
    const count = readSync(descriptor, buffer, bytesRead, buffer.length - bytesRead, null);

    if (count === 0) {
      break;
    }

    bytesRead += count;
  }

  if (bytesRead > size || bytesRead > maximumBytes) {
    fail(code, `${label} changed while reading or exceeds ${maximumBytes} bytes`);
  }

  return buffer.subarray(0, bytesRead);
};

const decodeUtf8 = function decodeUtf8(bytes, label, code) {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    fail(code, `${label} is not valid UTF-8`);
  }
};

export const readUtf8FileBounded = function readUtf8FileBounded(file, maximumBytes, label, code) {
  let descriptor;

  try {
    descriptor = openSync(file, "r");
    const stats = fstatSync(descriptor);

    if (!stats.isFile()) {
      fail(code, `${label} must be a regular file`);
    }

    if (stats.size > maximumBytes) {
      fail(code, `${label} exceeds ${maximumBytes} bytes`);
    }

    return decodeUtf8(
      readBytes(descriptor, stats.size, maximumBytes, { label, code }),
      label,
      code,
    );
  } catch (error) {
    if (error instanceof ExportError) {
      throw error;
    }

    fail("SOURCE_READ_FAILED", `${label} could not be read`, "io");
  } finally {
    if (descriptor !== undefined) {
      try {
        closeSync(descriptor);
      } catch {
        // Closing this read-only descriptor is best effort.
      }
    }
  }
};

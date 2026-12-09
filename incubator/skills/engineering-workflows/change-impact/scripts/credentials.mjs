import fs from "node:fs";
import { isPrimitiveString } from "./input-contract.mjs";

const readCredentialFile = function readCredentialFile(env) {
  let fd;

  try {
    fd = fs.openSync(
      env.TYPESAFE_API_KEY_FILE,
      (fs.constants.O_NOFOLLOW ?? 0) + (fs.constants.O_NONBLOCK ?? 0),
    );

    if (!fs.fstatSync(fd).isFile()) {
      return { reason: "credential-file-not-regular" };
    }

    const bytes = Buffer.alloc(4097);
    const size = fs.readSync(fd, bytes, 0, bytes.length, 0);

    if (size > 4096) {
      return { reason: "credential-file-too-large" };
    }

    return { key: new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, size)) };
  } catch {
    return { reason: "credential-file-unreadable" };
  } finally {
    if (fd !== undefined) {
      fs.closeSync(fd);
    }
  }
};

const validateCredential = (value, source) => {
  if (!isPrimitiveString(value) || !value.trim()) {
    return { source, reason: "credential-missing" };
  }

  const key = value.trim();

  return Buffer.byteLength(key) > 4096 || /\s/u.test(key)
    ? { source, reason: "credential-invalid" }
    : { source, key };
};

// Never include key material or user-specific file paths in diagnostics.
export const credential = function credential(env = process.env) {
  let source = null;

  if (env.TYPESAFE_API_KEY !== undefined) {
    source = "environment";
  } else if (env.TYPESAFE_API_KEY_FILE) {
    source = "file";
  }

  let key = env.TYPESAFE_API_KEY;

  if (source === "file") {
    const result = readCredentialFile(env);

    if (result.reason) {
      return { source, reason: result.reason };
    }

    ({ key } = result);
  }

  return validateCredential(key, source);
};

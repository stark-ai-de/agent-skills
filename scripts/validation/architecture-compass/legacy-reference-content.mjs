import crypto from "node:crypto";
import { TextDecoder } from "node:util";

const strictUtf8Decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

export const decodeUtf8 = (value, label, errors) => {
  try {
    return strictUtf8Decoder.decode(value);
  } catch {
    errors.push(`${label}: must be valid UTF-8`);

    return null;
  }
};

export const normalizeMarker = (value) => value.replaceAll(/\s+/gu, " ").trim();

export const gitBlobId = (value) =>
  crypto.createHash("sha1").update(`blob ${value.length}\0`).update(value).digest("hex");

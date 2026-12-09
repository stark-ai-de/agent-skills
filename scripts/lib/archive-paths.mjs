import Ajv2020 from "ajv/dist/2020.js";

const isPathString = new Ajv2020().compile({ type: "string", minLength: 1 });
const WINDOWS_RESERVED = /^(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\..*)?$/iu;
const INVALID_WINDOWS_CHARS = /[<>:"|?*\\]/u;

const assertSafeSegment = (segment, archivePath) => {
  if (["", ".", ".."].includes(segment)) {
    throw new Error(`[REP-001] archive path has an empty or traversal segment: ${archivePath}`);
  }

  if ([...segment].some((char) => char.codePointAt(0) < 32)) {
    throw new Error(`[REP-001] archive path contains a control character: ${archivePath}`);
  }

  if (segment.endsWith(" ") || segment.endsWith(".")) {
    throw new Error(`[REP-001] archive path has a trailing space or period: ${archivePath}`);
  }

  if (INVALID_WINDOWS_CHARS.test(segment) || WINDOWS_RESERVED.test(segment)) {
    throw new Error(`[REP-001] archive path is not a valid Windows name: ${archivePath}`);
  }

  if (Buffer.from(segment).length > 255) {
    throw new Error(`[REP-001] archive path segment exceeds 255 UTF-8 bytes: ${archivePath}`);
  }
};

export const assertSafeArchivePath = function assertSafeArchivePath(archivePath) {
  if (!isPathString(archivePath)) {
    throw new Error("[REP-001] archive path must be a non-empty relative POSIX path");
  }

  if (archivePath.includes("\\") || archivePath.includes("\0")) {
    throw new Error(`[REP-001] archive path contains a forbidden character: ${archivePath}`);
  }

  if (archivePath !== archivePath.normalize("NFC")) {
    throw new Error(`[REP-001] archive path must be NFC-normalized: ${archivePath}`);
  }

  const utf8 = Buffer.from(archivePath);

  if (utf8.length > 1024) {
    throw new Error(`[REP-001] archive path exceeds 1024 UTF-8 bytes: ${archivePath}`);
  }

  const segments = archivePath.split("/");

  if (segments.length > 20) {
    throw new Error(`[REP-001] archive path has more than 20 segments: ${archivePath}`);
  }

  for (const segment of segments) {
    assertSafeSegment(segment, archivePath);
  }
};

export const assertNoPathCollisions = function assertNoPathCollisions(paths) {
  const nfc = new Map();
  const folded = new Map();

  for (const archivePath of paths) {
    const normalized = archivePath.normalize("NFC");

    if (nfc.has(normalized) && nfc.get(normalized) !== archivePath) {
      throw new Error(
        `[REP-001] NFC path collision between ${nfc.get(normalized)} and ${archivePath}`,
      );
    }

    nfc.set(normalized, archivePath);
    const key = archivePath.toLowerCase();

    if (folded.has(key) && folded.get(key) !== archivePath) {
      throw new Error(
        `[REP-001] case-fold collision between ${folded.get(key)} and ${archivePath}`,
      );
    }

    folded.set(key, archivePath);
  }
};

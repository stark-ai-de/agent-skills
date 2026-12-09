import { assertSafeArchivePath } from "./archive-paths.mjs";

const classifyEntry = (name, versionMadeBy, externalAttributes) => {
  const createdOnUnix = Math.floor(versionMadeBy / 256) === 3;
  const unixType = createdOnUnix ? Math.floor(externalAttributes / 2 ** 28) * 0o01_0000 : 0;

  const isDirectory =
    name.endsWith("/") ||
    (!createdOnUnix && externalAttributes % 32 >= 16) ||
    unixType === 0o04_0000;

  const isRegularFile = !createdOnUnix || unixType === 0 || unixType === 0o10_0000;

  return { isDirectory, isRegularFile };
};

const readCentralEntry = (bytes, cursor) => {
  if (cursor + 46 > bytes.length || bytes.readUInt32LE(cursor) !== 0x02_01_4b_50) {
    throw new Error("ZIP central directory contains an invalid entry");
  }

  const versionMadeBy = bytes.readUInt16LE(cursor + 4);
  const compressedSize = bytes.readUInt32LE(cursor + 20);
  const uncompressedSize = bytes.readUInt32LE(cursor + 24);
  const nameLength = bytes.readUInt16LE(cursor + 28);
  const extraLength = bytes.readUInt16LE(cursor + 30);
  const commentLength = bytes.readUInt16LE(cursor + 32);
  const externalAttributes = bytes.readUInt32LE(cursor + 38);
  const end = cursor + 46 + nameLength + extraLength + commentLength;

  if (end > bytes.length) {
    throw new Error("ZIP central directory entry is truncated");
  }

  const name = bytes.subarray(cursor + 46, cursor + 46 + nameLength).toString("utf-8");
  const { isDirectory, isRegularFile } = classifyEntry(name, versionMadeBy, externalAttributes);

  return { end, entry: { name, compressedSize, uncompressedSize, isDirectory, isRegularFile } };
};

const EOCD_SIGNATURE = Buffer.from([0x50, 0x4b, 0x05, 0x06]);

export const inspectZipCentralDirectory = function inspectZipCentralDirectory(bytes) {
  const eocdOffset = bytes.lastIndexOf(EOCD_SIGNATURE);

  if (eocdOffset === -1 || eocdOffset + 22 > bytes.length) {
    throw new Error("OpenAI submission archive has no valid ZIP end record");
  }

  const entryCount = bytes.readUInt16LE(eocdOffset + 10);
  const centralDirectorySize = bytes.readUInt32LE(eocdOffset + 12);
  const centralDirectoryOffset = bytes.readUInt32LE(eocdOffset + 16);

  const zip64Fields = [
    entryCount === 0xff_ff,
    centralDirectorySize === 0xff_ff_ff_ff,
    centralDirectoryOffset === 0xff_ff_ff_ff,
  ];

  if (zip64Fields.includes(true)) {
    throw new Error("ZIP64 archives are not supported by the submission validator");
  }

  if (centralDirectoryOffset + centralDirectorySize > eocdOffset) {
    throw new Error("ZIP central directory is outside the archive");
  }

  const entries = [];
  let cursor = centralDirectoryOffset;

  for (let index = 0; index < entryCount; index += 1) {
    const { entry, end } = readCentralEntry(bytes, cursor);
    entries.push(entry);
    cursor = end;
  }

  if (cursor !== centralDirectoryOffset + centralDirectorySize) {
    throw new Error("ZIP central directory size does not match its entries");
  }

  return entries;
};

export const validateArchivePath = function validateArchivePath(name) {
  const directoryMarker = name.endsWith("/");
  const withoutDirectoryMarker = directoryMarker ? name.slice(0, -1) : name;
  const segments = withoutDirectoryMarker.split("/");

  if (segments.some((segment) => ["", ".", ".."].includes(segment))) {
    return "contains an empty, dot, or parent path segment";
  }

  if (segments.length > 20) {
    return "contains more than 20 path segments";
  }

  if (name.includes("\\")) {
    return "contains an absolute or Windows path";
  }

  try {
    assertSafeArchivePath(withoutDirectoryMarker);
  } catch (error) {
    return error.message.replace(/^\[[^\]]+\]\s*/u, "");
  }

  return null;
};

import { assertSafeArchivePath, assertNoPathCollisions } from "./archive-paths.mjs";
import { crc32 } from "node:zlib";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const LOCAL_HEADER = 0x04_03_4b_50;
const CENTRAL_HEADER = 0x02_01_4b_50;
const EOCD = 0x06_05_4b_50;
const DOS_DATE = 0x00_21;
const DOS_TIME = 0;
const VERSION_NEEDED = 20;
const VERSION_MADE_BY = 3 * 256 + 20;
const UTF8_FLAG = 0x08_00;
const METHOD_STORE = 0;
const S_IFREG = 0o10_0000;
const ZIP64_THRESHOLD = 0xff_ff_ff_ff;

export const ARCHIVE_PROFILE = "zip-store-v1";

const RELEASE_BUILD_ENV = {
  TZ: "UTC",
  LC_ALL: "C",
  SOURCE_DATE_EPOCH: "315532800",
};

const applyReleaseBuildEnvironment = function applyReleaseBuildEnvironment() {
  for (const [key, value] of Object.entries(RELEASE_BUILD_ENV)) {
    process.env[key] = value;
  }
};

const compareUtf8 = function compareUtf8(left, right) {
  return Buffer.from(left).compare(Buffer.from(right));
};

const localHeader = (file, nameLength) => {
  const local = Buffer.alloc(30);
  local.writeUInt32LE(LOCAL_HEADER, 0);
  local.writeUInt16LE(VERSION_NEEDED, 4);
  local.writeUInt16LE(UTF8_FLAG, 6);
  local.writeUInt16LE(METHOD_STORE, 8);
  local.writeUInt16LE(DOS_TIME, 10);
  local.writeUInt16LE(DOS_DATE, 12);
  local.writeUInt32LE(file.crc, 14);
  local.writeUInt32LE(file.data.length, 18);
  local.writeUInt32LE(file.data.length, 22);
  local.writeUInt16LE(nameLength, 26);
  local.writeUInt16LE(0, 28);

  return local;
};

const centralHeader = (file, nameLength, offset) => {
  const central = Buffer.alloc(46);
  central.writeUInt32LE(CENTRAL_HEADER, 0);
  central.writeUInt16LE(VERSION_MADE_BY, 4);
  central.writeUInt16LE(VERSION_NEEDED, 6);
  central.writeUInt16LE(UTF8_FLAG, 8);
  central.writeUInt16LE(METHOD_STORE, 10);
  central.writeUInt16LE(DOS_TIME, 12);
  central.writeUInt16LE(DOS_DATE, 14);
  central.writeUInt32LE(file.crc, 16);
  central.writeUInt32LE(file.data.length, 20);
  central.writeUInt32LE(file.data.length, 24);
  central.writeUInt16LE(nameLength, 28);
  central.writeUInt16LE(0, 30);
  central.writeUInt16LE(0, 32);
  central.writeUInt16LE(0, 34);
  central.writeUInt16LE(0, 36);
  central.writeUInt32LE((S_IFREG + file.mode) * 65_536, 38);
  central.writeUInt32LE(offset, 42);

  return central;
};

const endOfDirectory = (fileCount, centralSize, centralOffset) => {
  if (fileCount > 65_535 || centralOffset > ZIP64_THRESHOLD || centralSize > ZIP64_THRESHOLD) {
    throw new Error("[REP-001] zip-store-v1 rejects ZIP64 output");
  }

  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(EOCD, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(fileCount, 8);
  eocd.writeUInt16LE(fileCount, 10);
  eocd.writeUInt32LE(centralSize, 12);
  eocd.writeUInt32LE(centralOffset, 16);
  eocd.writeUInt16LE(0, 20);

  return eocd;
};

export const encodeZipStoreV1 = function encodeZipStoreV1(entries) {
  applyReleaseBuildEnvironment();

  const files = entries.map((entry) => {
    const data = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(entry.data);
    const mode = entry.mode === 0o755 ? 0o755 : 0o644;
    assertSafeArchivePath(entry.path);

    if (data.length > 100 * 1024 * 1024) {
      throw new Error(`[OAI-001] archive entry exceeds 100 MiB: ${entry.path}`);
    }

    return { path: entry.path, data, mode, crc: crc32(data) };
  });

  files.sort((left, right) => compareUtf8(left.path, right.path));
  assertNoPathCollisions(files.map((file) => file.path));

  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const file of files) {
    const name = Buffer.from(file.path, "utf-8");
    const local = localHeader(file, name.length);
    localParts.push(local, name, file.data);

    const central = centralHeader(file, name.length, offset);
    centralParts.push(central, name);

    offset += local.length + name.length + file.data.length;

    if (offset > ZIP64_THRESHOLD) {
      throw new Error("[REP-001] zip-store-v1 rejects ZIP64 output");
    }
  }

  const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);
  const eocd = endOfDirectory(files.length, centralSize, offset);

  return Buffer.concat([...localParts, ...centralParts, eocd]);
};

export const inspectZipStoreV1 = function inspectZipStoreV1(bytes) {
  const buffer = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes);
  const entries = [];
  let offset = 0;

  while (offset + 4 <= buffer.length && buffer.readUInt32LE(offset) === LOCAL_HEADER) {
    const flags = buffer.readUInt16LE(offset + 6);
    const method = buffer.readUInt16LE(offset + 8);
    const extraLength = buffer.readUInt16LE(offset + 28);
    const nameLength = buffer.readUInt16LE(offset + 26);
    const size = buffer.readUInt32LE(offset + 22);

    if (method !== METHOD_STORE || extraLength !== 0 || flags % 16 >= 8) {
      throw new Error("[REP-001] archive is not zip-store-v1 STORE-only");
    }

    const name = buffer.slice(offset + 30, offset + 30 + nameLength).toString("utf-8");
    entries.push({ path: name, method, extraLength, size });
    offset += 30 + nameLength + size;
  }

  return entries;
};

export const writeZipStoreV1 = function writeZipStoreV1({ entries, output }) {
  const bytes = encodeZipStoreV1(entries);
  fs.mkdirSync(path.dirname(output), { recursive: true, mode: 0o755 });
  const temp = `${output}.tmp-${process.pid}-${crypto.randomUUID()}`;
  fs.writeFileSync(temp, bytes);
  fs.renameSync(temp, output);

  return {
    output,
    bytes: bytes.length,
    sha256: crypto.createHash("sha256").update(bytes).digest("hex"),
    profile: ARCHIVE_PROFILE,
  };
};

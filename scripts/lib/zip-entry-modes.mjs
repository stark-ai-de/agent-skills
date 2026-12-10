const zipEndOffset = (bytes) => {
  for (let offset = bytes.length - 22; offset >= Math.max(0, bytes.length - 65_557); offset -= 1) {
    if (
      bytes.readUInt32LE(offset) === 0x06_05_4b_50 &&
      offset + 22 + bytes.readUInt16LE(offset + 20) === bytes.length
    ) {
      return offset;
    }
  }

  throw new Error("Package archive has no valid ZIP end record");
};

const zipDirectory = (bytes) => {
  const end = zipEndOffset(bytes);
  const count = bytes.readUInt16LE(end + 10);
  const size = bytes.readUInt32LE(end + 12);
  const offset = bytes.readUInt32LE(end + 16);
  const limit = offset + size;

  if (
    count === 0xff_ff ||
    size === 0xff_ff_ff_ff ||
    offset === 0xff_ff_ff_ff ||
    limit > end ||
    bytes.readUInt32LE(end + 4) !== 0 ||
    bytes.readUInt16LE(end + 8) !== count
  ) {
    throw new Error("Package archive has an unsupported ZIP central directory");
  }

  return { count, offset, limit };
};

const zipModeEntry = (bytes, offset, limit) => {
  if (offset + 46 > limit || bytes.readUInt32LE(offset) !== 0x02_01_4b_50) {
    throw new Error("Package archive has an invalid ZIP central entry");
  }

  const nameLength = bytes.readUInt16LE(offset + 28);

  const next =
    offset + 46 + nameLength + bytes.readUInt16LE(offset + 30) + bytes.readUInt16LE(offset + 32);

  if (next > limit) {
    throw new Error("Package archive has a truncated ZIP central entry");
  }

  const name = bytes.subarray(offset + 46, offset + 46 + nameLength).toString("utf-8");
  const unix = bytes.readUInt8(offset + 5) === 3;
  const mode = unix ? bytes.readUInt16LE(offset + 40) % 0o1000 : 0o644;

  return { name, mode, next };
};

export const readZipEntryModes = (bytes) => {
  const { count, offset: start, limit } = zipDirectory(bytes);
  let offset = start;
  const modes = new Map();

  for (let index = 0; index < count; index += 1) {
    const { name, mode, next } = zipModeEntry(bytes, offset, limit);

    if (modes.has(name)) {
      throw new Error("Package archive has a duplicate ZIP central entry");
    }

    modes.set(name, mode);
    offset = next;
  }

  if (offset !== limit) {
    throw new Error("Package archive ZIP central directory size does not match its entries");
  }

  return modes;
};

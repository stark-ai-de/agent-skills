import { crc32 } from "node:zlib";
import { fail, requireBytes } from "./animated-image-checks.mjs";

export const readPngChunk = (buffer, offset, maxChunkBytes) => {
  requireBytes(buffer, offset, 12, "PNG chunk");
  const length = buffer.readUInt32BE(offset);
  const type = buffer.toString("ascii", offset + 4, offset + 8);

  if (!/^[A-Za-z]{4}$/u.test(type) || type[2] >= "a") {
    fail("INVALID_PNG_CHUNK_TYPE", `PNG chunk type ${JSON.stringify(type)} is invalid`);
  }

  if (length > maxChunkBytes) {
    fail("CHUNK_LIMIT", `PNG ${type} chunk exceeds the configured limit`);
  }

  requireBytes(buffer, offset + 8, length + 4, `PNG ${type} chunk`);
  const data = buffer.subarray(offset + 8, offset + 8 + length);
  const expectedCrc = buffer.readUInt32BE(offset + 8 + length);
  const actualCrc = crc32(buffer.subarray(offset + 4, offset + 8 + length));

  if (actualCrc !== expectedCrc) {
    fail("PNG_CRC_MISMATCH", `PNG ${type} chunk CRC is invalid`);
  }

  return { type, length, data, nextOffset: offset + 12 + length };
};

export const checkPngSignature = (buffer) => {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  requireBytes(buffer, 0, signature.length, "PNG signature");

  if (!buffer.subarray(0, signature.length).equals(signature)) {
    fail("INVALID_PNG_SIGNATURE", "PNG signature is invalid");
  }
};

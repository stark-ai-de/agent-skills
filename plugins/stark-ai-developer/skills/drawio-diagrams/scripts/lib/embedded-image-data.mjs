import { decodeBase64 } from "./drawio-base64.mjs";

const MAX_EMBEDDED_IMAGE_BYTES = 2 * 1024 * 1024;

const percentBytes = (payload) => {
  const chunks = payload.match(/%[0-9A-Fa-f]{2}|[^%]+|%/gu);

  return Buffer.concat(
    chunks.map((chunk) =>
      chunk.startsWith("%") && chunk.length === 3
        ? Buffer.from([Number.parseInt(chunk.slice(1), 16)])
        : Buffer.from(chunk, "utf-8"),
    ),
  );
};

const decodePayload = (mediaType, payload, base64) => {
  if (base64) {
    return decodeBase64(payload);
  }

  if (/%[0-9A-Fa-f]{2}/u.test(payload)) {
    return percentBytes(payload);
  }

  if (mediaType === "svg+xml" && payload.trimStart().startsWith("<")) {
    return Buffer.from(payload, "utf-8");
  }

  return decodeBase64(payload);
};

export const decodeEmbeddedImage = function decodeEmbeddedImage(source) {
  const match = source.match(
    /^data:image\/(?<format>svg\+xml|png)(?<base64>;base64)?,(?<payload>.+)$/isu,
  );

  if (!match) {
    return null;
  }

  const mediaType = match.groups.format.toLowerCase();
  const { payload } = match.groups;
  let data = null;

  try {
    data = decodePayload(mediaType, payload, match.groups.base64);
  } catch {
    return null;
  }

  return data && data.length > 0 && data.length <= MAX_EMBEDDED_IMAGE_BYTES
    ? { mediaType, data }
    : null;
};

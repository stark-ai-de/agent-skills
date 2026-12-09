const MAX_EMBEDDED_SVG_BYTES = 2 * 1024 * 1024;

const checkPayloadSize = (length, maximum) => {
  if (!length || length > maximum) {
    throw new Error("SVG embedded image data is empty or exceeds the size limit");
  }
};

export const decodeEmbeddedSvgDataUrl = function decodeEmbeddedSvgDataUrl(parsed) {
  const { payload, base64 } = parsed;

  checkPayloadSize(payload.length, MAX_EMBEDDED_SVG_BYTES * 4);

  let bytes;

  try {
    if (base64) {
      if (
        payload.length % 4 === 1 ||
        !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}(?:==)?|[A-Za-z0-9+/]{3}=?)?$/u.test(payload)
      ) {
        throw new Error("invalid base64");
      }

      bytes = Buffer.from(payload, "base64");
    } else if (payload.trimStart().startsWith("<")) {
      bytes = Buffer.from(payload, "utf-8");
    } else if (/%(?![0-9A-Fa-f]{2})/u.test(payload)) {
      throw new Error("invalid percent encoding");
    } else {
      bytes = Buffer.from(decodeURIComponent(payload), "utf-8");
    }
  } catch {
    throw new Error("SVG embedded image data is not valid UTF-8 or encoded data");
  }

  checkPayloadSize(bytes.length, MAX_EMBEDDED_SVG_BYTES);

  return bytes;
};

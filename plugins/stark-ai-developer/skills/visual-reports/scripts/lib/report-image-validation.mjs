import { createHash } from "node:crypto";

const assert = (ok, field) => {
  if (!ok) {
    throw new TypeError(`${field}: invalid or missing value`);
  }
};

const https = (v) => {
  try {
    const u = new URL(v);

    return u.protocol === "https:" && !u.username && !u.password;
  } catch {
    return false;
  }
};

const signatures = {
  png: (value) =>
    value.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  jpeg: (value) => value.length >= 3 && value[0] === 0xff && value[1] === 0xd8 && value[2] === 0xff,
  webp: (value) =>
    value.length >= 12 &&
    value.toString("ascii", 0, 4) === "RIFF" &&
    value.toString("ascii", 8, 12) === "WEBP",
  "x-icon": (value) =>
    value.length >= 4 && value[0] === 0 && value[1] === 0 && value[2] === 1 && value[3] === 0,
};

export const validateRasterDataUrl = function validateRasterDataUrl(value, field = "image") {
  const match =
    /^data:image\/(?<mime>png|jpeg|webp);base64,(?<encoded>[A-Za-z0-9+/]+={0,2})$/u.exec(value);

  assert(match, `${field}: canonical PNG, JPEG or WebP data URL required`);
  const { mime, encoded } = match.groups;
  const bytes = Buffer.from(encoded, "base64");
  assert(bytes.toString("base64") === encoded, `${field}: canonical base64 required`);

  assert(signatures[mime](bytes), `${field}: image signature does not match declared MIME type`);

  return bytes;
};

const validateProvenance = function validateProvenance(d, field, { verify, text }) {
  text(d.alt, field);
  text(d.label, field);
  verify(d.reviewed === true, `${field}: explicit asset review required`);
  verify(https(d.identityUrl) && https(d.sourceUrl), `${field}: HTTPS provenance required`);

  if (d.licenseUrl !== undefined) {
    verify(https(d.licenseUrl), `${field}.licenseUrl`);
  }

  text(d.retrievedAt, field);
  verify(Number.isFinite(Date.parse(d.retrievedAt)), `${field}.retrievedAt`);
};

export const validateLogo = function validateLogo(d, field, { assert: verify, text, validateSvg }) {
  validateProvenance(d, field, { verify, text });

  verify(
    Object.getPrototypeOf(d.src ?? false) === String.prototype && d.src.length < 2_800_000,
    `${field}.src`,
  );

  const { mime, encoded } =
    d.src.match(
      /^data:image\/(?<mime>svg\+xml|png|jpeg|webp|x-icon);base64,(?<encoded>[A-Za-z0-9+/]+={0,2})$/u,
    )?.groups ?? {};

  verify(mime && encoded, `${field}.src: canonical base64 image required`);
  const bytes = Buffer.from(encoded, "base64");
  verify(bytes.toString("base64") === encoded, `${field}.src: canonical base64 image required`);

  if (mime !== "svg+xml") {
    verify(signatures[mime](bytes), `${field}.src: image signature does not match MIME type`);
  }

  verify(
    createHash("sha256").update(bytes).digest("hex") === d.sha256,
    `${field}: asset checksum mismatch`,
  );

  if (d.src.startsWith("data:image/svg+xml;")) {
    validateSvg(bytes.toString("utf-8"));
  }
};

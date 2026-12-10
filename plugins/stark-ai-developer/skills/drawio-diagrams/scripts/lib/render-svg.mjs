import fs from "node:fs";
import {
  descriptorDigest,
  invalidArtifact,
  MAX_RENDER_ARTIFACT_BYTES,
  openArtifact,
  validatedArtifactIdentity,
} from "./render-artifact-file.mjs";
import { validateSvgXml } from "./render-svg-parser.mjs";

const readBoundedDescriptor = function readBoundedDescriptor(handle, size, format) {
  if (!Number.isSafeInteger(size) || size <= 0 || size > MAX_RENDER_ARTIFACT_BYTES) {
    invalidArtifact(format, "file exceeds read size limit");
  }

  const bytes = Buffer.allocUnsafe(size);
  let position = 0;

  while (position < size) {
    const bytesRead = fs.readSync(handle, bytes, position, size - position, position);

    if (bytesRead <= 0 || bytesRead > size - position) {
      invalidArtifact(format, "file changed while it was read");
    }

    position += bytesRead;
  }

  const probe = Buffer.allocUnsafe(1);

  if (fs.readSync(handle, probe, 0, 1, size) !== 0) {
    invalidArtifact(format, "file grew while it was read");
  }

  return bytes;
};

export const validateSvg = function validateSvg(file) {
  const { handle, stat } = openArtifact(file, "SVG");

  try {
    if (stat.size > MAX_RENDER_ARTIFACT_BYTES) {
      invalidArtifact("SVG", "file exceeds size limit");
    }

    let source;

    try {
      source = new TextDecoder("utf-8", { fatal: true }).decode(
        readBoundedDescriptor(handle, stat.size, "SVG"),
      );
    } catch {
      invalidArtifact("SVG", "file is not valid UTF-8");
    }

    validateSvgXml(source);
    const digest = descriptorDigest(handle, stat.size, "SVG");

    return validatedArtifactIdentity(file, "SVG", { handle, stat }, digest);
  } finally {
    fs.closeSync(handle);
  }
};

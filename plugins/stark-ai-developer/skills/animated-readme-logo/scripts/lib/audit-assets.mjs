import fs from "node:fs";
import { inspectAnimatedImageFile } from "./animated-image.mjs";
import { resolveWithinRoot } from "./audit-path-resolution.mjs";
import { publicErrorMessage } from "./audit-errors.mjs";
import { markdownCode } from "./audit-format.mjs";
import { formatBytes } from "./audit-files.mjs";
import { inspectSvgReadiness } from "./audit-svg-readiness.mjs";

const MAX_SVG_AUDIT_BYTES = 5 * 1024 * 1024;
const MAX_RASTER_AUDIT_BYTES = 5 * 1024 * 1024;

const inspectRaster = function inspectRaster(file) {
  try {
    const inspected = inspectAnimatedImageFile(file, { maxFileBytes: MAX_RASTER_AUDIT_BYTES });

    return {
      status: inspected.animated ? "animated" : "static",
      format: inspected.format,
      frameCount: inspected.frameCount,
    };
  } catch (error) {
    const code = /^[A-Z0-9_]+$/u.test(error?.code || "") ? error.code : "INSPECTION_ERROR";

    return {
      status: ["FILE_LIMIT", "READ_ERROR"].includes(code) ? "unverified" : "invalid",
      reason: `raster inspection failed [${code}]`,
    };
  }
};

const classifyAsset = function classifyAsset(file, lowerPath, size) {
  if (lowerPath.endsWith(".svg")) {
    return size > MAX_SVG_AUDIT_BYTES
      ? { status: "unverified", reason: `SVG exceeds the ${MAX_SVG_AUDIT_BYTES}-byte audit limit` }
      : inspectSvgReadiness(file);
  }

  if (/\.(?:gif|png|apng|webp)$/u.test(lowerPath)) {
    return inspectRaster(file);
  }

  return { status: "unverified", reason: "format is not SVG, GIF, PNG/APNG, or WebP" };
};

const recordRejected = function recordRejected(ref, error, collection) {
  const { assetRows, assetNotes, assetStates, assetDisplayPaths } = collection;
  const displayPath = "rejected asset reference";
  collection.unsafeAssetCount += 1;
  assetDisplayPaths.set(ref, displayPath);
  assetStates.set(ref, {
    status: "unverified",
    reason: "unsafe path was rejected",
    display: displayPath,
  });
  assetRows.push({ displayPath, exists: false, size: "-", safety: "rejected" });
  assetNotes.push(
    `${markdownCode(displayPath)}: rejected unsafe path (${markdownCode(publicErrorMessage(error, "path resolution failed"))})`,
  );
};

const inspectResolved = function inspectResolved(ref, resolved, collection) {
  const { assetRows, assetNotes, assetStates, assetDisplayPaths } = collection;
  const fullPath = resolved.path;
  const { exists } = resolved;
  const displayPath = resolved.rootRelative || ".";
  assetDisplayPaths.set(ref, displayPath);
  let size = "-";

  if (!exists) {
    assetStates.set(ref, {
      status: "unverified",
      reason: "local asset is missing",
      display: displayPath,
    });
    assetNotes.push(`${markdownCode(displayPath)}: missing local asset`);
    assetRows.push({ displayPath, exists, size, safety: "safe" });

    return;
  }

  try {
    const stat = fs.statSync(fullPath);
    size = formatBytes(stat.size);
    const state = classifyAsset(fullPath, resolved.rootRelative.toLowerCase(), stat.size);
    assetStates.set(ref, { ...state, display: displayPath });
  } catch (error) {
    assetStates.set(ref, {
      status: "unverified",
      reason: publicErrorMessage(error, "filesystem inspection failed"),
      display: displayPath,
    });
  }

  assetRows.push({ displayPath, exists, size, safety: "safe" });
};

export const inspectAssets = function inspectAssets(rootPath, readmeDir, assetRefs) {
  const collection = {
    assetRows: [],
    assetNotes: [],
    assetStates: new Map(),
    assetDisplayPaths: new Map(),
    unsafeAssetCount: 0,
  };

  for (const ref of assetRefs) {
    let resolved;

    try {
      resolved = resolveWithinRoot(rootPath, readmeDir, ref, "asset reference");
    } catch (error) {
      recordRejected(ref, error, collection);
      continue;
    }

    inspectResolved(ref, resolved, collection);
  }

  return collection;
};

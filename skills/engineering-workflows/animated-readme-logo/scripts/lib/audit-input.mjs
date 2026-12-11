import fs from "node:fs";
import path from "node:path";
import { auditFailure, publicErrorMessage } from "./audit-errors.mjs";
import { resolveWithinRoot } from "./audit-path-resolution.mjs";
import { readUtf8FileBounded } from "./audit-files.mjs";
import { extractImageBlocks } from "./audit-image-blocks.mjs";
import { blockFindings } from "./audit-block-findings.mjs";
import { urlsFromBlock } from "./audit-asset-uses.mjs";
import { unique } from "./audit-utils.mjs";

const MAX_README_FILE_BYTES = 5 * 1024 * 1024;
const MAX_LOCAL_ASSET_REFERENCES = 256;

export const readInputs = function readInputs(args) {
  let rootPath;
  let readmeResolution;

  try {
    rootPath = fs.realpathSync(path.resolve(args.root));

    if (!fs.statSync(rootPath).isDirectory()) {
      throw auditFailure("--root must resolve to a directory", "INVALID_ROOT");
    }

    readmeResolution = resolveWithinRoot(rootPath, rootPath, args.readme, "README path");

    if (!readmeResolution.exists) {
      throw auditFailure("README path does not exist", "MISSING_README");
    }
  } catch (error) {
    console.error(
      `Unsafe or invalid input: ${publicErrorMessage(error, "repository boundary check failed")}`,
    );
    process.exit(2);
  }

  const readmePath = readmeResolution.path;
  let markdown;

  try {
    markdown = readUtf8FileBounded(readmePath, MAX_README_FILE_BYTES, "README");
  } catch (error) {
    console.error(
      `Unable to read declared README: ${publicErrorMessage(error, "README read failed")}`,
    );
    process.exit(error.auditCode === "FILE_TOO_LARGE" ? 2 : 1);
  }

  return { rootPath, readmeResolution, markdown, readmeDir: path.dirname(readmePath) };
};

export const parseReadme = function parseReadme(markdown) {
  try {
    const blocks = extractImageBlocks(markdown);
    const blockNotes = blocks.flatMap(blockFindings);
    const assetRefs = unique(blocks.flatMap((block) => urlsFromBlock(block)));

    if (assetRefs.length > MAX_LOCAL_ASSET_REFERENCES) {
      throw auditFailure(
        `README exceeds the ${MAX_LOCAL_ASSET_REFERENCES} local-asset limit`,
        "LOCAL_ASSET_LIMIT",
      );
    }

    return { blocks, blockNotes, assetRefs };
  } catch (error) {
    console.error(
      `Unable to parse declared README safely: ${publicErrorMessage(error, "README parse limit exceeded")}`,
    );
    process.exit(2);
  }
};

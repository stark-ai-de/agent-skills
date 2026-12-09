import { markdownCode } from "./audit-format.mjs";
import { urlsFromBlock } from "./audit-asset-uses.mjs";

const printImageBlocks = function printImageBlocks(blocks, assetDisplayPaths) {
  console.log("## Image blocks");
  console.log("");

  if (blocks.length === 0) {
    console.log("- None found.");

    return;
  }

  for (const block of blocks) {
    const refs = urlsFromBlock(block).map(
      (ref) => assetDisplayPaths.get(ref) || "unresolved asset reference",
    );

    console.log(
      `- Line ${block.line}: ${block.type}${refs.length ? ` (${refs.map(markdownCode).join(", ")})` : ""}`,
    );
  }
};

const printAssetRows = function printAssetRows(assetRows) {
  console.log("");
  console.log("## Local assets");
  console.log("");

  if (assetRows.length === 0) {
    console.log("- None found.");

    return;
  }

  console.log("| Path | Safe | Exists | Size |");
  console.log("| --- | --- | --- | --- |");

  for (const row of assetRows) {
    console.log(
      `| ${markdownCode(row.displayPath)} | ${row.safety === "safe" ? "yes" : "no"} | ${row.exists ? "yes" : "no"} | ${row.size} |`,
    );
  }
};

const printFindings = function printFindings(findings) {
  console.log("");
  console.log("## Findings");
  console.log("");

  if (findings.length === 0) {
    console.log("- No compatibility findings.");

    return;
  }

  for (const finding of findings) {
    console.log(`- ${finding}`);
  }
};

export const printReport = function printReport(data) {
  const {
    readmeResolution,
    blocks,
    assetRefs,
    assetRows,
    assetDisplayPaths,
    findings,
    unsafeAssetCount,
  } = data;

  console.log("# README Logo Asset Audit");
  console.log("");
  console.log("- Root boundary: declared repository root");
  console.log(`- README: ${markdownCode(readmeResolution.rootRelative)}`);
  console.log(`- Image blocks found: ${blocks.length}`);
  console.log(`- Local asset references found: ${assetRefs.length}`);
  console.log("");
  printImageBlocks(blocks, assetDisplayPaths);
  printAssetRows(assetRows);
  printFindings(findings);

  if (unsafeAssetCount > 0) {
    process.exitCode = 2;
  } else if (findings.length > 0) {
    process.exitCode = 1;
  }
};

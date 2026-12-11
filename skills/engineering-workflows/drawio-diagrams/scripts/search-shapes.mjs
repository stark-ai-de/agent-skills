#!/usr/bin/env node
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { parseArgs } from "./lib/drawio-search-arguments.mjs";
import { queryTerms } from "./lib/drawio-search-tokens.mjs";
import { searchCatalog } from "./lib/drawio-catalog-ranking.mjs";

const usage = function usage() {
  return [
    "Usage: node scripts/search-shapes.mjs <keywords...> [--type vertex|edge] [--limit N] [--index PATH] [--json]",
    'Example: node scripts/search-shapes.mjs "postgres database" --type vertex --limit 5 --json',
  ].join("\n");
};

const isFile = function isFile(file) {
  try {
    return fs.statSync(file).isFile();
  } catch {
    return false;
  }
};

const resolveIndex = function resolveIndex(explicitIndex) {
  const configured = explicitIndex || process.env.DRAWIO_SHAPE_INDEX;

  if (configured) {
    const resolved = path.resolve(configured);

    if (!isFile(resolved)) {
      throw new Error(`Shape index not found: ${resolved}`);
    }

    return resolved;
  }

  const cacheRoot = path.join(os.homedir(), ".cache", "drawio-diagrams");

  const candidates = [
    path.join(cacheRoot, "search-index.json"),
    path.join(cacheRoot, "search-index.json.gz"),
  ];

  const found = candidates.find(isFile);

  if (found) {
    return found;
  }

  throw new Error(
    "Shape index not configured. Pass --index, set DRAWIO_SHAPE_INDEX, or place search-index.json(.gz) in ~/.cache/drawio-diagrams. Download or create an index only after approval.",
  );
};

const loadIndex = function loadIndex(indexPath) {
  const raw = fs.readFileSync(indexPath);

  const json = indexPath.endsWith(".gz")
    ? zlib.gunzipSync(raw).toString("utf-8")
    : raw.toString("utf-8");

  const data = JSON.parse(json);

  if (!Array.isArray(data)) {
    throw new TypeError("Shape index must be a JSON array");
  }

  return data;
};

const printMatches = function printMatches(matches, json) {
  if (json) {
    console.log(JSON.stringify(matches, null, 2));

    return;
  }

  for (const item of matches) {
    const dimensions = item.w && item.h ? `${item.w}x${item.h}` : "unsized";
    console.log(`${item.title || "(untitled shape)"} [${item.type || "unknown"}] ${dimensions}`);
    console.log(`  style: ${item.style}`);
  }
};

const main = function main() {
  try {
    const args = parseArgs(process.argv.slice(2));

    if (args.help) {
      console.log(usage());

      return;
    }

    const terms = queryTerms(args.terms);

    if (terms.length === 0) {
      throw new Error("Provide at least one keyword");
    }

    const data = loadIndex(resolveIndex(args.index));

    const { matches, fallback } = searchCatalog(data, terms, args);

    if (matches.length === 0) {
      console.error(`No shapes matched: ${terms.join(" ")}`);
      process.exitCode = 1;

      return;
    }

    if (fallback) {
      console.error("No shape matched every term; showing ranked partial matches.");
    }

    printMatches(matches, args.json);
  } catch (error) {
    console.error(error.message);
    console.error(usage());
    process.exit(2);
  }
};

main();

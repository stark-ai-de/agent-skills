#!/usr/bin/env node
import { svgPathEndpoint, svgPathReader } from "./lib/embedded-svg-points.mjs";
import { checkVertexIcons } from "./lib/diagram-icon-rules.mjs";
import fs from "node:fs";
import path from "node:path";

import { isValidEmbeddedImage } from "./lib/embedded-image-data.mjs";
import { extractModels } from "./lib/drawio-models.mjs";
import { parseCells } from "./lib/drawio-cells.mjs";
import { checkEdge } from "./lib/drawio-segment-clipping.mjs";

const SVG_PATH_ARITY = new Map([
  ["m", 2],
  ["l", 2],
  ["h", 1],
  ["v", 1],
  ["c", 6],
  ["s", 4],
  ["q", 4],
  ["t", 2],
  ["a", 7],
]);

const SVG_PATH_COMMAND = /^[MmZzLlHhVvCcSsQqTtAa]$/u;

const svgPathGeometry = function svgPathGeometry(value) {
  const data = String(value || "").trim();

  if (!data) {
    return [false, false, false];
  }

  const reader = svgPathReader(data);
  let command = null;
  let relative = false;
  let sawCommand = false;
  let drewSegment = false;
  let drewZeroLengthSegment = false;
  let fillable = false;
  let current = [0, 0];
  let subpathStart = null;
  let fillDirection = null;

  const recordFillPoint = (candidate) => {
    if (!subpathStart || (candidate[0] === subpathStart[0] && candidate[1] === subpathStart[1])) {
      return;
    }

    if (!fillDirection) {
      fillDirection = [...candidate];

      return;
    }

    const first = [fillDirection[0] - subpathStart[0], fillDirection[1] - subpathStart[1]];
    const next = [candidate[0] - subpathStart[0], candidate[1] - subpathStart[1]];

    if (first[0] * next[1] !== first[1] * next[0]) {
      fillable = true;
    }
  };

  const recordCurve = (curveCommand, numbers, point, differs) => {
    const points = [point(numbers[0], numbers[1]), point(numbers[2], numbers[3])];

    if (curveCommand === "c") {
      points.push(point(numbers[4], numbers[5]));
    }

    const hasExtent = points.some(differs);
    drewSegment ||= hasExtent;
    drewZeroLengthSegment ||= !hasExtent;

    for (const candidate of points) {
      recordFillPoint(candidate);
    }

    current = points.at(-1);
  };

  const recordEndpoint = (endpoint, differs) => {
    if (!endpoint) {
      return;
    }

    drewSegment ||= differs(endpoint);
    drewZeroLengthSegment ||= !differs(endpoint);
    recordFillPoint(endpoint);
    current = endpoint;
  };

  const recordSegment = (numbers, groupCount) => {
    const origin = [...current];
    const relativeCoordinates = relative;
    const point = (x, y) => (relativeCoordinates ? [origin[0] + x, origin[1] + y] : [x, y]);
    const differs = (candidate) => candidate[0] !== origin[0] || candidate[1] !== origin[1];
    const endpoint = svgPathEndpoint(command, numbers, origin, point);

    if (command === "m" && groupCount === 0) {
      current = endpoint;
      subpathStart = [...current];
      fillDirection = null;

      return;
    }

    if (["c", "s", "q"].includes(command)) {
      recordCurve(command, numbers, point, differs);
    }

    if (command === "a" && numbers.slice(0, 2).every((radius) => radius > 0) && differs(endpoint)) {
      fillable = true;
    }

    recordEndpoint(endpoint, differs);
  };

  const readSegments = (parameterCount) => {
  let groupCount = 0;

  while (true) {
    const numbers = reader.consumeParameters(command, parameterCount, groupCount);

    if (!numbers || (command === "a" && numbers.slice(0, 2).some((number) => number < 0))) {
      return false;
    }

    recordSegment(numbers, groupCount);
    groupCount += 1;

    reader.skipWhitespace();

    if (reader.done()) {
      return true;
    }

    if (SVG_PATH_COMMAND.test(reader.peek())) {
      return true;
    }
  }
  };

  const readCommand = () => {
    const raw = reader.peek();

    if (!SVG_PATH_COMMAND.test(raw)) {
      return command !== null;
    }

    command = raw.toLowerCase();
    relative = raw === command;

    if (!sawCommand && command !== "m") {
      return false;
    }

    sawCommand = true;
    reader.advance();

    if (command === "z") {
      closeSubpath();
      command = null;
    }

    return true;
  };

  const closeSubpath = () => {
    if (subpathStart) {
      drewSegment ||= current[0] !== subpathStart[0] || current[1] !== subpathStart[1];
      current = [...subpathStart];
    }
  };

  const readPath = () => {
    while (!reader.done()) {
      reader.skipWhitespace();

      if (reader.done()) {
        break;
      }

      if (!readCommand()) {
        return [false, false, false];
      }

      if (command === null) {
        continue;
      }

      const parameterCount = SVG_PATH_ARITY.get(command);

      if (!parameterCount) {
        return [false, false, false];
      }

      if (!readSegments(parameterCount)) {
        return [false, false, false];
      }
    }

    return [drewSegment, fillable, drewZeroLengthSegment];
  };

  return readPath();
};

const USAGE = "Usage: node scripts/validate-drawio-diagram-rules.mjs path/to/file.drawio";

const cellRef = function cellRef(page, id) {
  return `${page.name}:${id || "?"}`;
};

const validatePage = function validatePage(page) {
  const cells = parseCells(page.xml);
  const byId = new Map(cells.filter((cell) => cell.attrs.id).map((cell) => [cell.attrs.id, cell]));
  const errors = [];
  const warnings = [];

  for (const cell of cells) {
    const reference = cellRef(page, cell.attrs.id);

    if (cell.attrs.edge === "1" && !checkEdge(cell, { cells, byId, reference }, { errors, warnings })) {
      continue;
    }

    if (cell.attrs.vertex === "1") {
      checkVertexIcons(cell, { cells, reference, isValidEmbeddedImage: (source) => isValidEmbeddedImage(source, svgPathGeometry) }, { errors, warnings });
    }
  }

  return { errors, warnings };
};

const main = function main() {
  const [input] = process.argv.slice(2);

  if (!input || ["--help", "-h"].includes(input)) {
    console.error(USAGE);
    process.exit(input ? 0 : 2);
  }

  const inputPath = path.resolve(input);
  let pages;

  try {
    const xml = fs.readFileSync(inputPath, "utf-8");
    pages = extractModels(xml);
  } catch (error) {
    console.error(`FATAL: cannot read or parse ${inputPath}: ${error.message}`);
    process.exit(2);
  }

  const results = pages.map(validatePage);
  const errors = results.flatMap((result) => result.errors);
  const warnings = results.flatMap((result) => result.warnings);

  for (const line of [...errors, ...warnings]) {
    console.log(line);
  }

  console.log(
    `${inputPath}: ${errors.length} diagram rule error(s), ${warnings.length} warning(s)`,
  );
  process.exit(errors.length ? 1 : 0);
};

main();

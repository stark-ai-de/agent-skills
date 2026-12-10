#!/usr/bin/env node
import { svgPathEndpoint } from "./lib/embedded-svg-points.mjs";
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

  const numberPattern = /[-+]?(?:\d*\.\d+|\d+\.?\d*)(?:[Ee][-+]?\d+)?/uy;
  const arcFlagPattern = /[01]/uy;
  let index = 0;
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

  const skipWhitespace = () => {
    while (index < data.length && /\s/u.test(data[index])) {
      index += 1;
    }
  };

  const consumeSeparator = (allowComma) => {
    skipWhitespace();

    if (data[index] === ",") {
      if (!allowComma) {
        return false;
      }

      index += 1;
      skipWhitespace();
    }

    return true;
  };

  const consumeParameters = (parameterCount, groupCount) => {
    const numbers = [];

    for (let parameter = 0; parameter < parameterCount; parameter += 1) {
      if (!consumeSeparator(parameter + groupCount > 0)) {
        return null;
      }

      const pattern =
        command === "a" && [3, 4].includes(parameter) ? arcFlagPattern : numberPattern;

      pattern.lastIndex = index;
      const match = pattern.exec(data);
      const number = Number(match?.[0]);

      if (!Number.isFinite(number)) {
        return null;
      }

      numbers.push(number);
      index = pattern.lastIndex;
    }

    return numbers;
  };

  while (index < data.length) {
    skipWhitespace();

    if (index >= data.length) {
      break;
    }

    if (SVG_PATH_COMMAND.test(data[index])) {
      const rawCommand = data[index];
      command = rawCommand.toLowerCase();
      relative = rawCommand === rawCommand.toLowerCase();

      if (!sawCommand && command !== "m") {
        return [false, false, false];
      }

      sawCommand = true;
      index += 1;

      if (command === "z" && subpathStart) {
        drewSegment ||= current[0] !== subpathStart[0] || current[1] !== subpathStart[1];
        current = [...subpathStart];
      }

      if (command === "z") {
        command = null;
        continue;
      }
    } else if (!command) {
      return [false, false, false];
    }

    const parameterCount = SVG_PATH_ARITY.get(command);

    if (!parameterCount) {
      return [false, false, false];
    }

    let groupCount = 0;

    while (true) {
      const numbers = consumeParameters(parameterCount, groupCount);

      if (!numbers || (command === "a" && numbers.slice(0, 2).some((number) => number < 0))) {
        return [false, false, false];
      }

      const origin = [...current];
      const relativeCoordinates = relative;
      const point = (x, y) => (relativeCoordinates ? [origin[0] + x, origin[1] + y] : [x, y]);
      const differs = (candidate) => candidate[0] !== origin[0] || candidate[1] !== origin[1];

      const endpoint = svgPathEndpoint(command, numbers, origin, point);

      if (command === "m" && groupCount === 0) {
        current = endpoint;
        subpathStart = [...current];
        fillDirection = null;
      } else if (["c", "s", "q"].includes(command)) {
        recordCurve(command, numbers, point, differs);
      } else if (command === "a") {
        fillable ||= numbers[0] > 0 && numbers[1] > 0 && differs(endpoint);
      }

      if (endpoint && !(command === "m" && groupCount === 0)) {
        drewSegment ||= differs(endpoint);
        drewZeroLengthSegment ||= !differs(endpoint);
        recordFillPoint(endpoint);
        current = endpoint;
      }

      groupCount += 1;

      skipWhitespace();

      if (index >= data.length) {
        return [drewSegment, fillable, drewZeroLengthSegment];
      }

      if (SVG_PATH_COMMAND.test(data[index])) {
        break;
      }
    }
  }

  return [sawCommand && drewSegment, sawCommand && fillable, sawCommand && drewZeroLengthSegment];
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

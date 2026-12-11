#!/usr/bin/env node
import { svgPathEndpoint, svgPathReader, walkSvgPath } from "./lib/embedded-svg-points.mjs";
import { checkVertexIcons } from "./lib/diagram-icon-rules.mjs";
import fs from "node:fs";
import { inputFileArgument } from "./lib/cli-input.mjs";
import { pathToFileURL } from "node:url";

import { isValidEmbeddedImage } from "./lib/embedded-image-data.mjs";
import { extractModels } from "./lib/drawio-models.mjs";
import { parseCells } from "./lib/drawio-cells.mjs";
import { checkEdge } from "./lib/drawio-segment-clipping.mjs";

const recordFillPoint = (state, candidate) => {
  if (
    !state.subpathStart ||
    (candidate[0] === state.subpathStart[0] && candidate[1] === state.subpathStart[1])
  ) {
    return;
  }

  if (!state.fillDirection) {
    state.fillDirection = [...candidate];

    return;
  }

  const first = [
    state.fillDirection[0] - state.subpathStart[0],
    state.fillDirection[1] - state.subpathStart[1],
  ];

  const next = [candidate[0] - state.subpathStart[0], candidate[1] - state.subpathStart[1]];

  if (first[0] * next[1] !== first[1] * next[0]) {
    state.fillable = true;
  }
};

const recordCurve = (state, numbers, point, differs) => {
  const points = [point(numbers[0], numbers[1]), point(numbers[2], numbers[3])];

  if (state.command === "c") {
    points.push(point(numbers[4], numbers[5]));
  }

  const hasExtent = points.some(differs);
  state.drewSegment ||= hasExtent;
  state.drewZeroLengthSegment ||= !hasExtent;

  for (const candidate of points) {
    recordFillPoint(state, candidate);
  }

  state.current = points.at(-1);
};

const recordEndpoint = (state, endpoint, differs) => {
  if (!endpoint) {
    return;
  }

  state.drewSegment ||= differs(endpoint);
  state.drewZeroLengthSegment ||= !differs(endpoint);
  recordFillPoint(state, endpoint);
  state.current = endpoint;
};

const recordSegment = (state, numbers, groupCount) => {
  const origin = [...state.current];
  const relativeCoordinates = state.relative;
  const point = (x, y) => (relativeCoordinates ? [origin[0] + x, origin[1] + y] : [x, y]);
  const differs = (candidate) => candidate[0] !== origin[0] || candidate[1] !== origin[1];
  const endpoint = svgPathEndpoint(state.command, numbers, origin, point);

  if (state.command === "m" && groupCount === 0) {
    state.current = endpoint;
    state.subpathStart = [...state.current];
    state.fillDirection = null;

    return;
  }

  if (["c", "s", "q"].includes(state.command)) {
    recordCurve(state.command, numbers, point, differs);
  }

  if (
    state.command === "a" &&
    numbers.slice(0, 2).every((radius) => radius > 0) &&
    differs(endpoint)
  ) {
    state.fillable = true;
  }

  recordEndpoint(state, endpoint, differs);
};

const svgPathGeometry = function svgPathGeometry(value) {
  const data = String(value || "").trim();

  const reader = svgPathReader(data);

  const state = {
    command: null,
    relative: false,
    sawCommand: false,
    drewSegment: false,
    drewZeroLengthSegment: false,
    fillable: false,
    current: [0, 0],
    subpathStart: null,
    fillDirection: null,
  };

  const readCommand = () => {
    const raw = reader.peek();

    if (!reader.atCommand()) {
      return state.command !== null;
    }

    state.command = raw.toLowerCase();
    state.relative = raw === state.command;

    if (!state.sawCommand && state.command !== "m") {
      return false;
    }

    state.sawCommand = true;
    reader.advance();

    if (state.command === "z") {
      closeSubpath();
      state.command = null;
    }

    return true;
  };

  const closeSubpath = () => {
    if (state.subpathStart) {
      state.drewSegment ||=
        state.current[0] !== state.subpathStart[0] || state.current[1] !== state.subpathStart[1];
      state.current = [...state.subpathStart];
    }
  };

  const valid = walkSvgPath(
    reader,
    readCommand,
    () => state.command,
    (numbers, count) => recordSegment(state, numbers, count),
  );

  return valid
    ? [state.drewSegment, state.fillable, state.drewZeroLengthSegment]
    : [false, false, false];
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

    if (
      cell.attrs.edge === "1" &&
      !checkEdge(cell, { cells, byId, reference }, { errors, warnings })
    ) {
      continue;
    }

    if (cell.attrs.vertex === "1") {
      checkVertexIcons(
        cell,
        {
          cells,
          reference,
          isValidEmbeddedImage: (source) => isValidEmbeddedImage(source, svgPathGeometry),
        },
        { errors, warnings },
      );
    }
  }

  return { errors, warnings };
};

const main = function main() {
  const inputPath = inputFileArgument(() => USAGE);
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

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}

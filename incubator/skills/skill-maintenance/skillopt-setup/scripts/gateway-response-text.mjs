import fs from "node:fs";

import { isNonemptyString } from "./gateway-config-values.mjs";

export const applyStopSequences = function applyStopSequences(text, stop) {
  const stops = Array.isArray(stop) ? stop : [stop];
  let cut = -1;

  for (const item of stops) {
    if (!isNonemptyString(item)) {
      continue;
    }

    const index = text.indexOf(item);

    if (index !== -1 && (cut === -1 || index < cut)) {
      cut = index;
    }
  }

  return cut === -1 ? text : text.slice(0, cut);
};

export const stripAnsi = function stripAnsi(text) {
  const escape = "\u001B";

  return text
    .split(escape)
    .map((part, index) => {
      if (index === 0) {
        return part;
      }

      return /^\[[0-9;]*m/u.test(part) ? part.replace(/^\[[0-9;]*m/u, "") : `${escape}${part}`;
    })
    .join("");
};

export const readFinalMessage = function readFinalMessage(finalPath, fallbackText) {
  try {
    const text = fs.readFileSync(finalPath, "utf-8").trim();

    if (text) {
      return text;
    }
  } catch {
    // Fallback to parsed JSON event text.
  }

  return fallbackText.trim();
};

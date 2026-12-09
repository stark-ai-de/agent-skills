import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

export const digest = (value: Buffer | null): string | null =>
  value === null ? null : createHash("sha256").update(value).digest("hex");

export const readOptional = async (file: string): Promise<Buffer | null> => {
  try {
    return await readFile(file);
  } catch (error) {
    // SAFETY: Node filesystem errors expose `code`; unexpected errors are rethrown.
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return null;
    }

    throw error;
  }
};

export const lineEnding = (value: string): string => (value.includes("\r\n") ? "\r\n" : "\n");

const start = "<!-- stark-ai:bionic-reading:start schema=1 -->";
const end = "<!-- stark-ai:bionic-reading:end -->";

interface BlockInspection {
  malformed: boolean;
  block: string | null;
}

export const inspectBlock = (source: string): BlockInspection => {
  const starts = source.split(start).length - 1;
  const ends = source.split(end).length - 1;
  const from = source.indexOf(start);
  const to = source.indexOf(end);
  const malformed = starts !== ends || starts > 1 || to < from;
  const block = !malformed && starts === 1 ? source.slice(from, to + end.length) : null;

  return { malformed, block };
};

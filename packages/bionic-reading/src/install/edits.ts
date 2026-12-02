import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

interface BlockReplacement {
  value: string;
  conflict: boolean;
}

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

export const replaceManagedBlock = (
  source: string,
  block: string,
): BlockReplacement => {
  const start = "<!-- stark-ai:bionic-reading:start schema=1 -->";
  const end = "<!-- stark-ai:bionic-reading:end -->";
  const starts = source.split(start).length - 1;
  const ends = source.split(end).length - 1;

  if (starts > 1 || ends > 1 || starts !== ends) {
    return { value: source, conflict: true };
  }

  if (starts === 1) {
    const from = source.indexOf(start);
    const to = source.indexOf(end, from) + end.length;

    return { value: source.slice(0, from) + block + source.slice(to), conflict: false };
  }

  const eol = lineEnding(source);

  return {
    value: `${source}${source.length && !source.endsWith(eol) ? eol : ""}${source.length ? eol : ""}${block}${eol}`,
    conflict: false,
  };
};

export const managedBlock = (source: string): string | null => {
  const start = "<!-- stark-ai:bionic-reading:start schema=1 -->";
  const end = "<!-- stark-ai:bionic-reading:end -->";
  const from = source.indexOf(start);
  const to = source.indexOf(end, from);

  if (from === -1 || to === -1) {
    return null;
  }

  return source.slice(from, to + end.length);
};

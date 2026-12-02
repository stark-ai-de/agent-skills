import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

export function digest(value: Buffer | null): string | null {
  return value === null ? null : createHash("sha256").update(value).digest("hex");
}

export async function readOptional(file: string): Promise<Buffer | null> {
  try {
    return await readFile(file);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {return null;}
    throw error;
  }
}

export function lineEnding(value: string): string {
  return value.includes("\r\n") ? "\r\n" : "\n";
}

export function replaceManagedBlock(
  source: string,
  block: string,
): { value: string; conflict: boolean } {
  const start = "<!-- stark-ai:bionic-reading:start schema=1 -->";
  const end = "<!-- stark-ai:bionic-reading:end -->";
  const starts = source.split(start).length - 1;
  const ends = source.split(end).length - 1;

  if (starts > 1 || ends > 1 || starts !== ends) {return { value: source, conflict: true };}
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
}

export function managedBlock(source: string): string | null {
  const start = "<!-- stark-ai:bionic-reading:start schema=1 -->";
  const end = "<!-- stark-ai:bionic-reading:end -->";
  const from = source.indexOf(start);
  const to = source.indexOf(end, from);

  if (from === -1 || to === -1) {return null;}
  return source.slice(from, to + end.length);
}

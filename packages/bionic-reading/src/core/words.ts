import type { BionicOptions } from "./options.js";

export interface WordEdit {
  start: number;
  end: number;
  prefix: string;
}

const wordSegmenter = new Intl.Segmenter("en", { granularity: "word" });
const graphemeSegmenter = new Intl.Segmenter("en", { granularity: "grapheme" });

// These expressions deliberately recognize only high-confidence technical forms.
const TECHNICAL_TOKEN =
  /^(?:https?:\/\/|www\.|--?\p{L}|[A-Za-z]:[\\/]|\.{0,2}\/|\/)|(?:@|[\\/]|_|\.[A-Za-z0-9]|[a-z][A-Z]|\d+\.\d+)|^\d+(?:[.,:]\d+)*$/u;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;

function tokenBounds(text: string, index: number, length: number): [number, number] {
  let start = index;
  let end = index + length;
  while (start > 0 && !/\s/u.test(text[start - 1] ?? "")) start -= 1;
  while (end < text.length && !/\s/u.test(text[end] ?? "")) end += 1;
  return [start, end];
}

function isTechnical(text: string, index: number, length: number): boolean {
  const [start, end] = tokenBounds(text, index, length);
  const token = text.slice(start, end).replace(/^[('"`]+|[),;:'"`!?]+$/gu, "");
  return TECHNICAL_TOKEN.test(token) || EMAIL.test(token);
}

export function wordEdits(
  text: string,
  options: Readonly<BionicOptions>,
  blockedAtStart: boolean,
  blockedAtEnd: boolean,
): WordEdit[] {
  const edits: WordEdit[] = [];
  for (const part of wordSegmenter.segment(text)) {
    if (!part.isWordLike || isTechnical(text, part.index, part.segment.length)) continue;
    const graphemes = [...graphemeSegmenter.segment(part.segment)].map((item) => item.segment);
    if (graphemes.length < options.minWordLength) continue;
    if (
      (blockedAtStart && part.index === 0) ||
      (blockedAtEnd && part.index + part.segment.length === text.length)
    )
      continue;
    if (!graphemes.every((value) => /\p{L}/u.test(value))) continue;
    const count = Math.min(
      graphemes.length - 1,
      Math.max(1, Math.ceil(graphemes.length * options.prefixRatio)),
    );
    const prefix = graphemes.slice(0, count).join("");
    edits.push({ start: part.index, end: part.index + prefix.length, prefix });
  }
  return edits;
}

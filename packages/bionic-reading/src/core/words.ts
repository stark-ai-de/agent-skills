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

function technicalRanges(text: string): Array<readonly [number, number]> {
  const ranges: Array<readonly [number, number]> = [];
  for (const match of text.matchAll(/\S+/gu)) {
    const raw = match[0];
    const token = raw.replace(/^[('"`]+|[),;:'"`!?]+$/gu, "");
    if (TECHNICAL_TOKEN.test(token) || EMAIL.test(token)) {
      ranges.push([match.index, match.index + raw.length]);
    }
  }
  return ranges;
}

export function wordEdits(
  text: string,
  options: Readonly<BionicOptions>,
  blockedAtStart: boolean,
  blockedAtEnd: boolean,
): WordEdit[] {
  const edits: WordEdit[] = [];
  const blocked = technicalRanges(text);
  let blockedIndex = 0;
  for (const part of wordSegmenter.segment(text)) {
    while ((blocked[blockedIndex]?.[1] ?? Number.POSITIVE_INFINITY) <= part.index)
      blockedIndex += 1;
    const blockedRange = blocked[blockedIndex];
    if (
      !part.isWordLike ||
      (blockedRange !== undefined &&
        part.index < blockedRange[1] &&
        part.index + part.segment.length > blockedRange[0])
    )
      continue;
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

import type { BionicOptions } from "./options.js";

export interface WordEdit {
  start: number;
  end: number;
  prefix: string;
}

interface WordCandidate {
  segment: string;
  index: number;
  isWordLike?: boolean;
}

interface WordContext {
  textLength: number;
  options: Readonly<BionicOptions>;
  blockedAtStart: boolean;
  blockedAtEnd: boolean;
  blockedRange?: readonly [number, number];
}

const wordSegmenter = new Intl.Segmenter("en", { granularity: "word" });
const graphemeSegmenter = new Intl.Segmenter("en", { granularity: "grapheme" });

const technicalToken =
  /^(?:https?:\/\/|www\.|--?\p{L}|[A-Za-z]:[\\/]|\.{0,2}\/|\/)|(?:@|[\\/]|_|\.[A-Za-z0-9]|[a-z][A-Z]|\d+\.\d+)|^\d+(?:[.,:]\d+)*$/u;

const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;

const technicalRanges = (text: string): (readonly [number, number])[] => {
  const ranges: (readonly [number, number])[] = [];

  for (const match of text.matchAll(/\S+/gu)) {
    const [raw] = match;
    const token = raw.replaceAll(/^[('"`]+|[),;:'"`!?]+$/gu, "");

    if (technicalToken.test(token) || email.test(token)) {
      ranges.push([match.index, match.index + raw.length]);
    }
  }

  return ranges;
};

const overlaps = (candidate: WordCandidate, range?: readonly [number, number]) =>
  range !== undefined &&
  candidate.index < range[1] &&
  candidate.index + candidate.segment.length > range[0];

const isEligible = (candidate: WordCandidate, graphemes: string[], context: WordContext) => {
  const atBlockedStart = context.blockedAtStart && candidate.index === 0;

  const atBlockedEnd =
    context.blockedAtEnd && candidate.index + candidate.segment.length === context.textLength;

  return (
    candidate.isWordLike === true &&
    !overlaps(candidate, context.blockedRange) &&
    graphemes.length >= context.options.minWordLength &&
    !atBlockedStart &&
    !atBlockedEnd &&
    graphemes.every((value) => /\p{L}/u.test(value))
  );
};

const toEdit = (candidate: WordCandidate, graphemes: string[], prefixRatio: number): WordEdit => {
  const count = Math.min(
    graphemes.length - 1,
    Math.max(1, Math.ceil(graphemes.length * prefixRatio)),
  );

  const prefix = graphemes.slice(0, count).join("");

  return { start: candidate.index, end: candidate.index + prefix.length, prefix };
};

export const wordEdits = (
  text: string,
  options: Readonly<BionicOptions>,
  blockedAtStart: boolean,
  blockedAtEnd: boolean,
): WordEdit[] => {
  const edits: WordEdit[] = [];
  const blocked = technicalRanges(text);
  let blockedIndex = 0;

  for (const candidate of wordSegmenter.segment(text)) {
    while ((blocked[blockedIndex]?.[1] ?? Number.POSITIVE_INFINITY) <= candidate.index) {
      blockedIndex += 1;
    }

    const graphemes = [...graphemeSegmenter.segment(candidate.segment)].map((item) => item.segment);

    const context: WordContext = {
      textLength: text.length,
      options,
      blockedAtStart,
      blockedAtEnd,
    };

    const range = blocked[blockedIndex];

    if (range !== undefined) {
      context.blockedRange = range;
    }

    if (isEligible(candidate, graphemes, context)) {
      edits.push(toEdit(candidate, graphemes, options.prefixRatio));
    }
  }

  return edits;
};

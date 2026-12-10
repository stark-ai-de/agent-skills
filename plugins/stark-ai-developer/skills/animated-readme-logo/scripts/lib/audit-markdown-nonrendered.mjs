import { openingFence, closeFence } from "./audit-markdown-fence.mjs";
import { isEscapedAt } from "./audit-markdown-inline.mjs";
import { scanHtmlTags } from "./audit-html-scan.mjs";
import { mergeRanges, indexInRanges } from "./audit-ranges.mjs";

const markdownLineRecords = function markdownLineRecords(markdown) {
  const records = [];
  let start = 0;

  while (start < markdown.length) {
    let contentEnd = start;

    while (
      contentEnd < markdown.length &&
      markdown[contentEnd] !== "\n" &&
      markdown[contentEnd] !== "\r"
    ) {
      contentEnd += 1;
    }

    let end = contentEnd;

    if (markdown[end] === "\r" && markdown[end + 1] === "\n") {
      end += 2;
    } else if (end < markdown.length) {
      end += 1;
    }

    records.push({ start, end, content: markdown.slice(start, contentEnd) });
    start = end;
  }

  return records;
};

const htmlTagRanges = function htmlTagRanges(markdown, excludedRanges) {
  return scanHtmlTags(markdown, excludedRanges, {
    failOnUnclosed: false,
  }).map(({ start, end }) => [start, end]);
};

const fencedAndIndentedRanges = function fencedAndIndentedRanges(markdown) {
  const ranges = [];
  let fence = null;

  for (const line of markdownLineRecords(markdown)) {
    if (fence) {
      fence = closeFence(line, fence, ranges);

      continue;
    }

    const opening = openingFence(line.content);

    if (opening) {
      fence = {
        start: line.start,
        character: opening[1][0],
        length: opening[1].length,
      };
      continue;
    }

    if (/^(?: {4}|\t)/u.test(line.content)) {
      ranges.push([line.start, line.end]);
    }
  }

  if (fence) {
    ranges.push([fence.start, markdown.length]);
  }

  return ranges;
};

const backtickRuns = function backtickRuns(markdown, excludedRanges) {
  const runs = [];

  for (let index = 0; index < markdown.length;) {
    if (markdown[index] !== "`") {
      index += 1;
      continue;
    }

    const start = index;

    while (markdown[index] === "`") {
      index += 1;
    }

    if (!isEscapedAt(markdown, start) && !indexInRanges(start, excludedRanges)) {
      runs.push({ start, end: index, length: index - start });
    }
  }

  return runs;
};

const addInlineCodeRanges = function addInlineCodeRanges(ranges, runs) {
  const nextByLength = new Map();
  const nextSame = Array.from({ length: runs.length });

  for (let index = runs.length - 1; index >= 0; index -= 1) {
    nextSame[index] = nextByLength.get(runs[index].length);
    nextByLength.set(runs[index].length, index);
  }

  for (let index = 0; index < runs.length;) {
    const closingIndex = nextSame[index];

    if (closingIndex === undefined) {
      index += 1;
      continue;
    }

    ranges.push([runs[index].start, runs[closingIndex].end]);
    index = closingIndex + 1;
  }
};

const commentsOutside = function commentsOutside(markdown, excluded) {
  const comments = [];
  let commentStart = markdown.indexOf("<!--");

  while (commentStart !== -1) {
    if (indexInRanges(commentStart, excluded)) {
      commentStart = markdown.indexOf("<!--", commentStart + 4);
      continue;
    }

    const close = markdown.indexOf("-->", commentStart + 4);
    const end = close === -1 ? markdown.length : close + 3;
    comments.push([commentStart, end]);
    commentStart = markdown.indexOf("<!--", end);
  }

  return mergeRanges(comments);
};

export const markdownNonRenderedRanges = function markdownNonRenderedRanges(markdown) {
  const ranges = fencedAndIndentedRanges(markdown);
  const tentativeBlockRanges = mergeRanges(ranges);
  const tagRanges = htmlTagRanges(markdown, tentativeBlockRanges);
  const blockRanges = tentativeBlockRanges.filter(([start]) => !indexInRanges(start, tagRanges));
  const inlineDelimiterExclusions = mergeRanges([...blockRanges, ...tagRanges]);
  addInlineCodeRanges(ranges, backtickRuns(markdown, inlineDelimiterExclusions));
  const codeRanges = mergeRanges(ranges);
  const initialComments = commentsOutside(markdown, mergeRanges([...codeRanges, ...tagRanges]));
  const filteredCodeRanges = codeRanges.filter(([start]) => !indexInRanges(start, initialComments));

  const commentRanges = commentsOutside(
    markdown,
    mergeRanges([...filteredCodeRanges, ...tagRanges]),
  );

  return mergeRanges([...filteredCodeRanges, ...commentRanges]);
};

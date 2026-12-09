import { decodeUtf8 } from "./legacy-reference-content.mjs";

const headingAt = (line, number) => {
  const match = /^(?<prefix>#{1,6})[ \t]+(?<heading>.+?)[ \t]*$/u.exec(line);

  if (!match) {
    return null;
  }

  const { prefix, heading } = match.groups;

  return {
    line: number,
    level: prefix.length,
    text: heading.replace(/[ \t]+#+[ \t]*$/u, "").trim(),
  };
};

const advanceFence = (fence, marker) => {
  if (!fence) {
    return marker;
  }

  return marker[0] === fence[0] && marker.length >= fence.length ? null : fence;
};

const scanMarkdown = (lines) => {
  const headings = [];
  const boundaryInFence = [false];
  let fence = null;
  let codeBlocks = 0;

  for (const [index, line] of lines.entries()) {
    const opener = /^ {0,3}(?<marker>`{3,}|~{3,})/u.exec(line);

    if (opener) {
      codeBlocks += Number(!fence);
      fence = advanceFence(fence, opener.groups.marker);
    } else if (!fence) {
      const heading = headingAt(line, index + 1);

      if (heading) {
        headings.push(heading);
      }
    }

    boundaryInFence.push(Boolean(fence));
  }

  return { headings, codeBlocks, boundaryInFence };
};

const lineSlice = (rawLines, startLine, endLine) => {
  const body = rawLines.slice(startLine - 1, endLine).join("\n");
  const terminated = endLine < rawLines.length;

  return Buffer.from(`${body}${terminated ? "\n" : ""}`, "utf-8");
};

export const markdownFacts = (buffer, label, errors) => {
  const text = decodeUtf8(buffer, label, errors);

  if (text === null) {
    return null;
  }

  const rawLines = text.split("\n");
  const endsWithNewline = rawLines.at(-1) === "";
  const lines = endsWithNewline ? rawLines.slice(0, -1) : rawLines;
  const { headings, codeBlocks, boundaryInFence } = scanMarkdown(lines);

  return {
    text,
    rawLines,
    lines,
    lineCount: lines.length,
    h2Headings: headings.filter(({ level }) => level === 2),
    headings,
    codeBlocks,
    boundaryInFence,
    endsWithNewline,
    slice: (startLine, endLine) => lineSlice(rawLines, startLine, endLine),
  };
};

const closingFence = (line) => {
  const opener = /^ {0,3}(?<marker>`{3,}|~{3,})(?<suffix>.*)$/u.exec(line);

  if (!opener) {
    return null;
  }

  const { marker, suffix } = opener.groups;
  const [character] = marker;

  if (character === "`" && suffix.includes("`")) {
    return null;
  }

  return new RegExp(`^ {0,3}${character}{${marker.length},}[ \t]*$`, "u");
};

export const fencedCodeBlocks = (text) => {
  const blocks = [];
  let codeLines = [];
  let fence = null;

  for (const line of text.split("\n")) {
    if (!fence) {
      fence = closingFence(line);
      continue;
    }

    if (fence.test(line)) {
      blocks.push(codeLines.join("\n"));
      codeLines = [];
      fence = null;
    } else {
      codeLines.push(line);
    }
  }

  if (fence) {
    blocks.push(codeLines.join("\n"));
  }

  return blocks;
};

export const metadataValue = (text, field) => {
  const prefix = `${field}:`;
  let value = null;

  for (const line of text.split("\n")) {
    if (!line.startsWith(prefix)) {
      continue;
    }

    if (value !== null) {
      return null;
    }

    value = line.slice(prefix.length).trim();
  }

  return value;
};

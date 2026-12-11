import { fenceTransition } from "../lib/markdown-contract.mjs";

const readHeading = (line, index) => {
  const match = /^ {0,3}(?<prefix>#{1,6})[ \t]+(?<heading>.+?)[ \t]*$/u.exec(line);

  if (!match) {
    return null;
  }

  const { prefix, heading } = match.groups;
  const text = heading.replace(/[ \t]+#+[ \t]*$/u, "").trim();

  return { index, level: prefix.length, text };
};

const markdownHeadings = (value) => {
  const headings = [];
  let fence = null;

  for (const [index, line] of value.split(/\r?\n/u).entries()) {
    const nextFence = fenceTransition(line, fence);

    if (nextFence !== undefined) {
      fence = nextFence;
      continue;
    }

    if (fence) {
      continue;
    }

    const heading = readHeading(line, index);

    if (heading) {
      headings.push(heading);
    }
  }

  return headings;
};

export const headingCount = (value, heading) => {
  const target = heading.toLowerCase();

  return markdownHeadings(value).filter(({ text }) => text.toLowerCase() === target).length;
};

const excludeSection = (excluded, headings, { index: start, level: sectionLevel }, lineCount) => {
  const next = headings.find(({ index, level }) => index > start && level <= sectionLevel);
  const end = next?.index ?? lineCount;

  for (let index = start; index < end; index += 1) {
    excluded.add(index);
  }
};

export const withoutHeadingSections = (value, heading) => {
  const lines = value.split(/\r?\n/u);
  const headings = markdownHeadings(value);
  const target = heading.toLowerCase();
  const excluded = new Set();

  for (const current of headings.filter(({ text }) => text.toLowerCase() === target)) {
    excludeSection(excluded, headings, current, lines.length);
  }

  return lines.filter((_, index) => !excluded.has(index)).join("\n");
};

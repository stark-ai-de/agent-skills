export const commonMarkIndent = (line) => {
  let columns = 0;
  let offset = 0;

  while (offset < line.length) {
    const character = line[offset];

    if (character !== " " && character !== "\t") {
      break;
    }

    columns += character === " " ? 1 : 4 - (columns % 4);
    offset += 1;
  }

  return { columns, offset };
};

export const commonMarkContainerCandidate = (line) => {
  let candidate = line;

  for (;;) {
    const indent = commonMarkIndent(candidate);

    if (indent.columns > 3) {
      return candidate;
    }

    const content = candidate.slice(indent.offset);
    const prefix = /^(?:>[ \t]?|(?:[-+*]|\d{1,9}[.)])[ \t]+)/u.exec(content);

    if (!prefix) {
      return candidate;
    }

    candidate = content.slice(prefix[0].length);
  }
};

export const markdownFenceOpener = (candidate) => {
  const opener = /^(?<fence>`{3,}|~{3,})(?<trailing>.*)$/u.exec(candidate);

  if (!opener) {
    return null;
  }

  const { fence, trailing } = opener.groups;
  const [char] = fence;

  if (char === "`" && trailing.includes("`")) {
    return null;
  }

  return { char, length: fence.length };
};

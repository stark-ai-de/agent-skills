const stripBlockquote = (line, depth = null) => {
  let value = line;
  let stripped = 0;

  for (let remaining = depth ?? Infinity; remaining > 0; remaining -= 1) {
    const match = /^[ \t]{0,3}>[ \t]?/u.exec(value);

    if (!match) {
      break;
    }

    value = value.slice(match[0].length);
    stripped += 1;
  }

  return { value, depth: stripped };
};

const openingFence = /^[ \t]*(?<marker>`{3,}|~{3,})[ \t]*(?<info>[^\n]*)$/u;

const readOpening = (line) => {
  const quoted = stripBlockquote(line);
  const candidate = quoted.value.replace(/^[ \t]*(?:[-+*]|\d+[.)])[ \t]+(?=`{3,}|~{3,})/u, "");
  const match = openingFence.exec(quoted.value) ?? openingFence.exec(candidate);

  if (!match) {
    return null;
  }

  const { marker, info } = match.groups;

  return {
    marker: marker[0],
    length: marker.length,
    language: info.trim().split(/\s+/u, 1)[0].toLowerCase(),
    quoteDepth: quoted.depth,
    body: [],
  };
};

const isClosing = (line, { marker, length }) =>
  new RegExp(`^[ \\t]*[${marker}]{${length},}[ \\t]*$`, "u").test(line);

export const fencedBlocks = (text) => {
  const blocks = [];
  let open = null;

  for (const rawLine of text.split(/\r?\n/u)) {
    if (!open) {
      open = readOpening(rawLine);

      continue;
    }

    const line = open.quoteDepth > 0 ? stripBlockquote(rawLine, open.quoteDepth).value : rawLine;

    if (isClosing(line, open)) {
      blocks.push({ language: open.language, body: open.body.join("\n") });
      open = null;
    } else {
      open.body.push(line);
    }
  }

  if (open) {
    blocks.push({ language: open.language, body: open.body.join("\n"), unclosed: true });
  }

  return blocks;
};

export const fencedCode = (text) =>
  fencedBlocks(text)
    .map((block) => block.body)
    .join("\n");

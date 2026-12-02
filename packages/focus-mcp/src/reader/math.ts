import type { TokenizerExtension } from "marked";

const dollarEnd = (source: string) => {
  const runs = source.matchAll(/\$+/gu);
  const opening = runs.next().value;

  if (!opening) {
    return;
  }

  for (const run of runs) {
    if (run[0] === opening[0]) {
      return run.index + run[0].length;
    }
  }
};

const inlineEnd = (source: string) => {
  if (source.startsWith("$")) {
    return dollarEnd(source);
  }

  if (source.startsWith("\\(") || source.startsWith("\\[")) {
    const closing = source.startsWith("\\(") ? "\\)" : "\\]";
    const index = source.indexOf(closing, 2);

    if (index !== -1) {
      return index + 2;
    }
  }
};

// Emit ordinary code tokens so neither HTML nor Markdown inside math is interpreted.
export const inlineMath: TokenizerExtension = {
  name: "readerInlineMath",
  level: "inline",
  start: (source) => source.search(/\$|\\[[(]/u),
  tokenizer(source) {
    const end = inlineEnd(source);

    if (end === undefined) {
      return;
    }

    const raw = source.slice(0, end);

    return { type: "codespan", raw, text: raw };
  },
};

const displayFence = /^ {0,3}(?:\\\[|(?<dollars>\${2,})[^$\n]*(?:\n|$))/u;

const displayEnd = (rest: string, dollars: string | undefined) => {
  if (!dollars) {
    const index = rest.indexOf("\\]");

    return index === -1 ? rest.length : index + 2;
  }

  for (const close of rest.matchAll(/^ {0,3}(?<dollars>\${2,})[\t ]*$/gmu)) {
    if (close.groups?.dollars?.startsWith(dollars)) {
      return close.index + close[0].length;
    }
  }

  return rest.length;
};

export const displayMath: TokenizerExtension = {
  name: "readerDisplayMath",
  level: "block",
  start(source) {
    const next = /\n(?= {0,3}(?:\\\[|\${2,}[^$\n]*(?:\n|$)))/u.exec(source);

    if (next) {
      return next.index + 1;
    }
  },
  tokenizer(source) {
    const open = displayFence.exec(source);

    if (!open) {
      return;
    }

    const end = displayEnd(source.slice(open[0].length), open.groups?.dollars);
    const raw = source.slice(0, open[0].length + end);

    return { type: "code", raw, text: raw };
  },
};

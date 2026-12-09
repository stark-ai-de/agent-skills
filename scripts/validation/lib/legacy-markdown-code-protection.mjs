import {
  backtickRunLength,
  hasClosingBacktickRun,
  isEscapedPunctuation,
} from "./legacy-markdown-code-spans.mjs";
import {
  commonMarkContainerCandidate,
  commonMarkIndent,
  markdownFenceOpener,
} from "./legacy-markdown-containers.mjs";

const tokensFor = (source, kind) => {
  const regions = [];

  const capture = (text) => {
    let token = `\0legacy-${kind}:${regions.length}\0`;

    while (source.includes(token)) {
      token = `\0${token}\0`;
    }

    regions.push({ text, token });

    return token;
  };

  const result = (text) => ({
    text,
    restore(transformed) {
      let restored = transformed;

      for (const region of regions) {
        restored = restored.replaceAll(region.token, () => region.text);
      }

      return restored;
    },
  });

  return { capture, result };
};

const activeStep = (line, cursor, state) => {
  const backtick = line[cursor] === "`";
  const length = backtick ? backtickRunLength(line, cursor) : 1;
  const next = cursor + length;

  state.active.text += line.slice(cursor, next);

  if (backtick && length === state.active.length) {
    state.rendered += state.tokens.capture(state.active.text);
    state.active = null;
  }

  return next;
};

const inlineStep = (line, cursor, state) => {
  if (state.active) {
    return activeStep(line, cursor, state);
  }

  if (isEscapedPunctuation(line, cursor)) {
    const next = cursor + 2;

    state.rendered += line.slice(cursor, next);

    return next;
  }

  const backtick = line[cursor] === "`";
  const length = backtick ? backtickRunLength(line, cursor) : 1;
  const next = cursor + length;
  const text = line.slice(cursor, next);

  if (backtick && hasClosingBacktickRun(state.lines, state.lineIndex, next, length)) {
    state.active = { length, text };
  } else {
    state.rendered += text;
  }

  return next;
};

const appendNewline = (state) => {
  if (state.active) {
    state.active.text += "\n";
  } else {
    state.rendered += "\n";
  }
};

export const protectMatchedCodeSpans = (value) => {
  const source = String(value);
  const lines = source.split(/\r?\n/u);
  const tokens = tokensFor(source, "code-span");
  const state = { active: null, lineIndex: 0, lines, rendered: "", tokens };

  for (const [lineIndex, line] of lines.entries()) {
    state.lineIndex = lineIndex;

    for (let cursor = 0; cursor < line.length;) {
      cursor = inlineStep(line, cursor, state);
    }

    if (lineIndex < lines.length - 1) {
      appendNewline(state);
    }
  }

  return tokens.result(state.rendered + (state.active?.text ?? ""));
};

const fenceCandidate = (line) => {
  const container = commonMarkContainerCandidate(line);
  const indent = commonMarkIndent(container);

  return indent.columns <= 3 ? container.slice(indent.offset) : container;
};

const closesFence = (active, candidate) => {
  const closing = new RegExp(`^${active.char === "`" ? "`" : "~"}{${active.length},}[ \\t]*$`, "u");

  return closing.test(candidate);
};

export const protectFencedCodeBlocks = (value) => {
  const source = String(value);
  const tokens = tokensFor(source, "fenced-code");
  const rendered = [];
  let active = null;

  for (const line of source.split(/\r?\n/u)) {
    const candidate = fenceCandidate(line);

    if (active) {
      active.lines.push(line);

      if (closesFence(active, candidate)) {
        rendered.push(tokens.capture(active.lines.join("\n")));
        active = null;
      }

      continue;
    }

    const opener = markdownFenceOpener(candidate);

    if (opener) {
      active = { ...opener, lines: [line] };
    } else {
      rendered.push(line);
    }
  }

  if (active) {
    rendered.push(...active.lines);
  }

  return tokens.result(rendered.join("\n"));
};

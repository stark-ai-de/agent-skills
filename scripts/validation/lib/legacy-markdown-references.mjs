const quotePrefix = /^>[ \t]?/u;
const itemPrefix = /^(?:[-+*]|\d{1,9}[.)])[ \t]+/u;

const containerContent = (line) => {
  let content = line.replace(/^[ \t]{0,3}/u, "");
  let hadContainer = false;

  while (quotePrefix.test(content)) {
    content = content.replace(quotePrefix, "");
    hadContainer = true;
  }

  if (itemPrefix.test(content)) {
    content = content.replace(itemPrefix, "");
    hadContainer = true;
  }

  return { content, hadContainer };
};

const afterLinkLabel = (destination) => (destination.trim() ? "title" : "destination");

const consumeContinuation = (content, state) => {
  if (state.titleEnd) {
    if (content.trimEnd().endsWith(state.titleEnd)) {
      state.titleEnd = null;
    }

    return true;
  }

  if (state.phase === "destination") {
    const present = Boolean(content.trim());
    state.phase = present ? "title" : null;

    return present;
  }

  return false;
};

const consumeTitle = (content, state) => {
  state.phase = null;

  const trimmed = content.trim();
  const [opener] = trimmed;

  if (!['"', "'", "("].includes(opener)) {
    return false;
  }

  const closer = opener === "(" ? ")" : opener;

  if (trimmed.length === 1 || !trimmed.endsWith(closer)) {
    state.titleEnd = closer;
  }

  return true;
};

const consumesReference = (content, state, atBlockBoundary) => {
  if (state.pendingLabel) {
    const closing = /(?:\\.|[^\]\\])*\]:[ \t]*(?<destination>.*)$/u.exec(content);

    if (closing) {
      state.pendingLabel = false;
      state.phase = afterLinkLabel(closing.groups.destination);
    }

    return true;
  }

  if (!atBlockBoundary) {
    return false;
  }

  const definition = /^\[(?:\\.|[^\]\\])+\]:[ \t]*(?<destination>.*)$/u.exec(content);

  if (definition) {
    state.phase = afterLinkLabel(definition.groups.destination);

    return true;
  }

  state.pendingLabel = content.startsWith("[") && !content.includes("]");

  return state.pendingLabel;
};

const startsNewBlock = (state, hadContainer) => !state.paragraphOpen || hadContainer;

const visibleLine = (line, state, boundary) => {
  const { content, hadContainer } = containerContent(line);

  if (state.titleEnd || state.phase === "destination") {
    return consumeContinuation(content, state) ? boundary : line;
  }

  if (state.phase === "title" && consumeTitle(content, state)) {
    return boundary;
  }

  if (consumesReference(content, state, startsNewBlock(state, hadContainer))) {
    return boundary;
  }

  state.paragraphOpen = content.trim() !== "" && !hadContainer;

  return line;
};

export const stripLinkReferenceDefinitions = (value, excludedBoundary) => {
  const state = { phase: null, pendingLabel: false, titleEnd: null, paragraphOpen: false };

  return value
    .split(/\r?\n/u)
    .map((line) => visibleLine(line, state, excludedBoundary))
    .join("\n");
};

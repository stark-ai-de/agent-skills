export const section = (text, heading) => {
  const lines = text.split(/\r?\n/u);

  const start = lines.findIndex(
    (line) => line.trim().toLowerCase() === `## ${heading}`.toLowerCase(),
  );

  if (start === -1) {
    return "";
  }

  const collected = [];

  for (const line of lines.slice(start + 1)) {
    if (/^##\s+/u.test(line)) {
      break;
    }

    collected.push(line);
  }

  return collected.join("\n").trim();
};

const appendBulletLine = (state, line) => {
  const bullet = line.match(/^\s*[-*]\s+(?<text>.+)$/u);

  if (bullet) {
    if (state.current) {
      state.items.push(state.current);
    }

    state.current = bullet.groups.text.trim();
  } else if (state.current && /^\s+\S/u.test(line)) {
    state.current = `${state.current} ${line.trim()}`;
  } else if (state.current) {
    state.items.push(state.current);
    state.current = null;
  }
};

export const bullets = (text) => {
  const state = { items: [], current: null };

  for (const line of text.split(/\r?\n/u)) {
    appendBulletLine(state, line);
  }

  if (state.current) {
    state.items.push(state.current);
  }

  return state.items;
};

export const singleLineBullets = (text) =>
  text
    .split(/\r?\n/u)
    .map((line) => line.match(/^\s*[-*]\s+(?<text>.+)$/u)?.groups?.text?.trim())
    .filter(Boolean);

export const isNoneAssertion = (value) => /^none\.?$/iu.test(String(value || "").trim());

export const shouldTrigger = (text) => {
  const value = section(text, "Should Trigger")
    .trim()
    .split(/\s+/u)[0]
    ?.replaceAll(".", "")
    .toLowerCase();

  return value !== "no" && value !== "false";
};

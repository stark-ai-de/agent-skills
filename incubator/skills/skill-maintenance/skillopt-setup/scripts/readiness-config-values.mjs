const unquote = (value) => value?.trim().replaceAll(/^["']|["']$/gu, "") || "";

export const extractYamlValue = (text, key) => {
  const pattern = new RegExp(`^[ \\t]*${key}:[ \\t]*(?<value>.*?)[ \\t]*$`, "mu");

  return unquote(pattern.exec(text)?.groups.value);
};

export const extractYamlLeafValue = (text, key) => {
  const pattern = new RegExp(`^[ \\t]+${key}:[ \\t]*(?<value>.*?)[ \\t]*$`, "gmu");
  const matches = [...text.matchAll(pattern)];

  return unquote(matches.at(-1)?.groups.value);
};

export const pinState = (value) => {
  const clean = String(value || "").trim();
  const match = /^\$\{(?<name>[A-Z0-9_]+)\}$/u.exec(clean);

  if (!clean) {
    return { value: "", status: "inherited_default" };
  }

  if (match) {
    const { name: env } = match.groups;

    return { value: clean, status: process.env[env] ? "env_present" : "env_missing", env };
  }

  return { value: clean, status: "pinned" };
};

export const parseYamlKeys = (text) => {
  const keys = [];
  const stack = [];

  for (const line of text.split(/\r?\n/u)) {
    const match = /^(?<whitespace>\s*)(?<key>[A-Za-z0-9_<>-]+):/u.exec(line);

    if (!match) {
      continue;
    }

    const { whitespace, key } = match.groups;
    const { length: indent } = whitespace;

    while (stack.length && stack.at(-1).indent >= indent) {
      stack.pop();
    }

    const parent = stack.at(-1)?.path;
    const current = parent ? `${parent}.${key}` : key;

    keys.push({ key, path: current, indent });
    stack.push({ indent, path: current });
  }

  return keys;
};

export const parseCliOptions = (helpText) =>
  new Set(
    Array.from(
      String(helpText || "").matchAll(/--(?<name>[a-z0-9_]+)/gu),
      ({ groups }) => groups.name,
    ),
  );

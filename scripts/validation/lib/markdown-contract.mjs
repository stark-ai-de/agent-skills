export const isIsoDate = (value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(value ?? "")) {
    return false;
  }

  const parsed = new Date(`${value}T00:00:00.000Z`);

  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
};

export const sectionText = (value, heading) => {
  const lines = value.split(/\r?\n/u);
  const start = lines.indexOf(`## ${heading}`);

  if (start === -1) {
    return "";
  }

  const collected = [];

  for (const line of lines.slice(start + 1)) {
    if (line.startsWith("## ")) {
      break;
    }

    collected.push(line);
  }

  return collected.join("\n").trim();
};

export const fenceTransition = (line, previous) => {
  const match = /^ {0,3}(?<marker>`{3,}|~{3,})/u.exec(line);

  if (!match) {
    return;
  }

  const { marker } = match.groups;
  const [character] = marker;

  if (!previous) {
    return { character, length: marker.length };
  }

  return character === previous.character && marker.length >= previous.length ? null : previous;
};

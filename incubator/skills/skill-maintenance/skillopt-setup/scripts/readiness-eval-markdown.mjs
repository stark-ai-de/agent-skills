export const section = (text, heading) => {
  const lines = text.split(/\r?\n/u);
  const target = `## ${heading}`.toLowerCase();
  const start = lines.findIndex((line) => line.trim().toLowerCase() === target);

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

const pushBullet = (items, bullet) => {
  if (bullet) {
    items.push(bullet);
  }
};

export const bullets = (text) => {
  const items = [];
  let current = null;

  for (const line of text.split(/\r?\n/u)) {
    const bullet = /^\s*[-*]\s+(?<item>.+)$/u.exec(line);

    if (bullet) {
      pushBullet(items, current);

      current = bullet.groups.item.trim();
      continue;
    }

    if (!current) {
      continue;
    }

    if (/^\s+\S/u.test(line)) {
      current = `${current} ${line.trim()}`;
    } else {
      items.push(current);
      current = null;
    }
  }

  pushBullet(items, current);

  return items;
};

export const isNoneBullet = (value) => /^none\.?$/iu.test(String(value || "").trim());

export const visualAssertionBullets = (text) => bullets(text).filter((bullet) => !isNoneBullet(bullet));

export const shouldTrigger = (text) => {
  const [first] = section(text, "Should Trigger").trim().split(/\s+/u);
  const value = first?.replaceAll(".", "").toLowerCase();

  return value !== "no" && value !== "false";
};

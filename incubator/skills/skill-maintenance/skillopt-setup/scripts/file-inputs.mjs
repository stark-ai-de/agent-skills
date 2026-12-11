import fs from "node:fs";
import path from "node:path";

export const walk = (dir, predicate, excludedNames = []) => {
  if (!fs.existsSync(dir)) {
    return [];
  }

  const files = [];

  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (excludedNames.includes(entry.name)) {
      continue;
    }

    const full = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      files.push(...walk(full, predicate, excludedNames));
    } else if (predicate(full, entry)) {
      files.push(full);
    }
  }

  return files;
};

export const resolveSkillFrom = (root, skill) => {
  if (!skill) {
    return null;
  }

  const direct = path.resolve(root, skill);

  if (fs.existsSync(direct) && path.basename(direct) === "SKILL.md") {
    return direct;
  }

  const nested = path.join(direct, "SKILL.md");

  if (fs.existsSync(nested)) {
    return nested;
  }

  return walk(root, (file) => path.basename(file) === "SKILL.md").find((file) => {
    const relative = path.relative(root, file).replaceAll("\\", "/");

    return (
      (relative.startsWith("skills/") || relative.startsWith("incubator/skills/")) &&
      path.basename(path.dirname(file)) === skill
    );
  });
};

export const readJson = (file, fallback = null) => {
  if (!fs.existsSync(file)) {
    return fallback;
  }

  try {
    return JSON.parse(fs.readFileSync(file, "utf-8"));
  } catch {
    return fallback;
  }
};

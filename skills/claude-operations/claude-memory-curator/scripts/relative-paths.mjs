import path from "node:path";

export const relativeInside = function relativeInside(base, file) {
  const relative = path.relative(base, file);

  if (relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    return null;
  }

  return relative || ".";
};

export const relativeToBase = (base, file) => relativeInside(base, file) ?? file;

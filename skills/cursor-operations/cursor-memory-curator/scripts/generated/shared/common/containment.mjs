import path from "node:path";

export const isWithin = function isWithin(root, candidate) {
  const relative = path.relative(root, candidate);

  return (
    relative === "" ||
    (!path.isAbsolute(relative) && relative !== ".." && !relative.startsWith(`..${path.sep}`))
  );
};

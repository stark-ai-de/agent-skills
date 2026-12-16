import path from "node:path";
import { walkFiles } from "../lib/source-walk.mjs";

export const publicPortableSkills = (
  publicRoot,
  files = walkFiles(publicRoot, (file) => path.basename(file) === "SKILL.md"),
) =>
  files
    .filter((file) => {
      const [category] = path.relative(publicRoot, path.dirname(file)).split(path.sep);

      return !category.endsWith("-operations");
    })
    .map((file) => path.basename(path.dirname(file)))
    .toSorted();

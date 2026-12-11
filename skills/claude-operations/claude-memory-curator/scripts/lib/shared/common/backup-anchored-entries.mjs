import fs from "node:fs";

export const readAnchoredDirectory = () => ({
  parent: fs.statSync(".", { bigint: true }),
  entries: fs
    .readdirSync(".", { withFileTypes: true })
    .toSorted((left, right) => left.name.localeCompare(right.name)),
});

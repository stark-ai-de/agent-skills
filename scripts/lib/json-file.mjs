import fs from "node:fs";

export const readJsonFile = (filePath) => {
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf-8"));
  } catch (error) {
    throw new Error(`${filePath}: ${error.message}`, { cause: error });
  }
};

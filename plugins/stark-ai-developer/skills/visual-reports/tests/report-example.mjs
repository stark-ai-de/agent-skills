import { readFile } from "node:fs/promises";
import { parseMarkdown } from "./report-actions.mjs";

export const markdown = await readFile(
  new URL("../assets/completion-example.md", import.meta.url),
  "utf-8",
);

export const example = () => parseMarkdown(markdown);

export const section = (model, id) => model.sections.find((entry) => entry.id === id);

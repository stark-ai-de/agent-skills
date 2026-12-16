import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { walkFiles } from "../lib/source-walk.mjs";
import { readSkillMetadata } from "../lib/skill-metadata.mjs";

const repository = path.resolve(import.meta.dirname, "../..");

export const publicSkillRecords = () =>
  walkFiles(path.join(repository, "skills"), (file) => path.basename(file) === "SKILL.md")
    .map((file) => ({ file, rel: path.relative(repository, file).split(path.sep).join("/") }))
    .filter(({ rel }) => rel.split("/").length === 4)
    .map(({ file, rel }) => ({
      ...readSkillMetadata(path.dirname(file)),
      category: rel.split("/")[1],
      rel,
    }));

export const focusSourceFixture = (test, mutate) => {
  const root = mkdtempSync(path.join(tmpdir(), "focus-sources-"));
  test.after(() => rmSync(root, { recursive: true, force: true }));

  for (const relative of [
    "LICENSE",
    "plugin-sources/registry.json",
    ...["stark-ai-developer", "stark-ai-focus", "stark-ai-ads"].flatMap((family) => [
      `plugin-sources/${family}/source.json`,
      `plugin-sources/${family}/source.schema.json`,
    ]),
    "plugin-sources/stark-ai-focus/assets",
    "skills/productivity/bionic-reading",
    "skills/productivity/focus-mode",
  ]) {
    cpSync(path.join(repository, relative), path.join(root, relative), { recursive: true });
  }

  // Mutate before indexing: each case must qualify its actual tracked inventory.
  mutate?.(root);
  execFileSync("git", ["init", "--quiet"], { cwd: root });
  execFileSync("git", ["add", "."], { cwd: root });

  return root;
};

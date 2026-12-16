import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const repository = path.resolve(import.meta.dirname, "../..");

export const focusSourceFixture = (test, mutate) => {
  const root = mkdtempSync(path.join(tmpdir(), "focus-sources-"));
  test.after(() => rmSync(root, { recursive: true, force: true }));

  for (const relative of [
    "LICENSE",
    "plugins/stark-ai-focus.source.json",
    "plugins/stark-ai-focus.source.schema.json",
    "plugins/assets/stark-ai-focus",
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

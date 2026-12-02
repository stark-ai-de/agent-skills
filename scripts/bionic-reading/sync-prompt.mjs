import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";

const source = new URL("../../packages/bionic-reading/assets/fallback-prompt.md", import.meta.url);

const target = new URL(
  "../../incubator/skills/productivity/bionic-reading/assets/fallback-prompt.md",
  import.meta.url,
);

const canonical = await readFile(source);

if (process.argv.includes("--check")) {
  assert.deepEqual(
    await readFile(target),
    canonical,
    "Regenerate the skill prompt with node scripts/bionic-reading/sync-prompt.mjs",
  );
} else {
  await writeFile(target, canonical);
}

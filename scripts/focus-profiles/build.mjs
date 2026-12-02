#!/usr/bin/env node
import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { generateProfileEntries } from "./generate.mjs";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(scriptDir, "../..");
const args = process.argv.slice(2);
const value = (flag) => {
  const index = args.indexOf(flag);
  return index < 0 ? undefined : args[index + 1];
};
const output = resolve(repoRoot, value("--output") ?? "incubator/skills/productivity/focus-mode");
const inside = (root, target) => {
  const path = relative(root, target);
  return path === "" || (!path.startsWith(`..${sep}`) && path !== ".." && !isAbsolute(path));
};
if (!inside(repoRoot, output)) throw new Error(`output escapes repository: ${output}`);

const lock = JSON.parse(await readFile(join(scriptDir, "source-lock.json"), "utf8"));
const sourceDir = value("--source-dir");
if (sourceDir) {
  for (const profile of lock.profiles) {
    const data = await readFile(join(resolve(sourceDir), `${profile.name}.source`));
    const digest = createHash("sha256").update(data).digest("hex");
    if (digest !== profile.sha256)
      throw new Error(`unreviewed drift for ${profile.name}: ${digest}`);
  }
}

const entries = (await generateProfileEntries(repoRoot)).filter(
  ({ path }) => path !== "SKILL.md" && path !== "agents/openai.yaml",
);
if (args.includes("--check")) {
  for (const { path, data } of entries) {
    const current = await readFile(join(output, path)).catch(() => undefined);
    if (!current?.equals(data)) throw new Error(`stale or missing generated file: ${path}`);
  }
  const expected = new Set(entries.map(({ path }) => path));
  for (const folder of ["references/profiles", "licenses"]) {
    for (const name of await readdir(join(output, folder))) {
      if (!expected.has(`${folder}/${name}`)) {
        throw new Error(`unexpected generated entry: ${folder}/${name}`);
      }
    }
  }
  console.log(`focus profiles current: ${entries.length} files`);
} else {
  await rm(join(output, "references/profiles"), { recursive: true, force: true });
  await rm(join(output, "licenses"), { recursive: true, force: true });
  for (const { path, data } of entries) {
    const target = join(output, path);
    if (!inside(output, target)) throw new Error(`generated path escape: ${path}`);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, data);
  }
  console.log(`generated ${entries.length} focus profile files in ${output}`);
}

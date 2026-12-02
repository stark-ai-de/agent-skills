#!/usr/bin/env node
import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { generateProfileEntries } from "./generate.mjs";

const scriptDir = import.meta.dirname;
const repoRoot = path.resolve(scriptDir, "../..");
const args = process.argv.slice(2);

const value = (flag) => {
  const index = args.indexOf(flag);

  return index === -1 ? undefined : args[index + 1];
};

const output = path.resolve(
  repoRoot,
  value("--output") ?? "incubator/skills/productivity/focus-mode",
);

const inside = (root, target) => {
  const relativePath = path.relative(root, target);

  return (
    relativePath === "" ||
    (!relativePath.startsWith(`..${path.sep}`) &&
      relativePath !== ".." &&
      !path.isAbsolute(relativePath))
  );
};

if (!inside(repoRoot, output)) {
  throw new Error(`output escapes repository: ${output}`);
}

const lock = JSON.parse(await readFile(path.join(scriptDir, "source-lock.json"), "utf-8"));
const sourceDir = value("--source-dir");

const verifySource = async (profile) => {
  const sourcePath = path.join(path.resolve(sourceDir), `${profile.name}.source`);
  const data = await readFile(sourcePath);
  const digest = createHash("sha256").update(data).digest("hex");

  if (digest !== profile.sha256) {
    throw new Error(`unreviewed drift for ${profile.name}: ${digest}`);
  }
};

if (sourceDir) {
  await Promise.all(lock.profiles.map(verifySource));
}

const generatedEntries = await generateProfileEntries(repoRoot);

const entries = generatedEntries.filter(
  ({ path: entryPath }) => entryPath !== "SKILL.md" && entryPath !== "agents/openai.yaml",
);

const checkEntry = async ({ path: entryPath, data }) => {
  const current = await readFile(path.join(output, entryPath)).catch(() => null);

  if (!current?.equals(data)) {
    throw new Error(`stale or missing generated file: ${entryPath}`);
  }
};

const checkFolder = async (folder, expected) => {
  const names = await readdir(path.join(output, folder));
  const unexpected = names.find((name) => !expected.has(`${folder}/${name}`));

  if (unexpected !== undefined) {
    throw new Error(`unexpected generated entry: ${folder}/${unexpected}`);
  }
};

const writeEntry = async ({ path: entryPath, data }) => {
  const target = path.join(output, entryPath);

  if (!inside(output, target)) {
    throw new Error(`generated path escape: ${entryPath}`);
  }

  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, data);
};

if (args.includes("--check")) {
  await Promise.all(entries.map(checkEntry));

  const expected = new Set(entries.map(({ path: entryPath }) => entryPath));

  await Promise.all(
    ["references/profiles", "licenses"].map((folder) => checkFolder(folder, expected)),
  );
  console.log(`focus profiles current: ${entries.length} files`);
} else {
  await Promise.all([
    rm(path.join(output, "references/profiles"), { recursive: true, force: true }),
    rm(path.join(output, "licenses"), { recursive: true, force: true }),
  ]);
  await Promise.all(entries.map(writeEntry));
  console.log(`generated ${entries.length} focus profile files in ${output}`);
}

#!/usr/bin/env node
import { createHash } from "node:crypto";
import {
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  renameSync,
  rmdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { generateProfileEntries } from "./generate.mjs";

const repoRoot = realpathSync(path.resolve(import.meta.dirname, "../.."));

const { values } = parseArgs({
  options: {
    check: { type: "boolean" },
    output: { type: "string" },
    "source-dir": { type: "string" },
  },
});

const output = path.resolve(repoRoot, values.output ?? "incubator/skills/productivity/focus-mode");

// Check every existing component, including the first one above a missing directory.
const directoryExists = (target) => {
  const relative = path.relative(repoRoot, target);

  if (relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    throw new Error(`output escapes repository: ${target}`);
  }

  let current = repoRoot;

  for (const segment of relative.split(path.sep).filter(Boolean)) {
    current = path.join(current, segment);
    const stat = lstatSync(current, { throwIfNoEntry: false });

    if (!stat) {
      return false;
    }

    if (!stat.isDirectory()) {
      throw new Error(`expected a real output directory: ${current}`);
    }
  }

  return true;
};

const verifySources = (sourceDir) => {
  const lock = JSON.parse(
    readFileSync(path.join(import.meta.dirname, "source-lock.json"), "utf-8"),
  );

  for (const profile of lock.profiles) {
    const data = readFileSync(path.resolve(sourceDir, `${profile.name}.source`));
    const digest = createHash("sha256").update(data).digest("hex");

    if (digest !== profile.sha256) {
      throw new Error(`unreviewed drift for ${profile.name}: ${digest}`);
    }
  }
};

const inspectDestinations = (entries) => {
  const expected = new Set(entries.map((entry) => entry.path));

  for (const folder of ["references/profiles", "licenses"]) {
    const target = path.join(output, folder);

    if (!directoryExists(target)) {
      continue;
    }

    for (const name of readdirSync(target).toSorted()) {
      if (!expected.has(`${folder}/${name}`)) {
        throw new Error(`unexpected generated entry: ${folder}/${name}`);
      }
    }
  }

  return entries.filter((entry) => {
    const target = path.join(output, entry.path);
    const stat = lstatSync(target, { throwIfNoEntry: false });

    if (!stat) {
      return true;
    }

    if (!stat.isFile()) {
      throw new Error(`expected a regular output file: ${entry.path}`);
    }

    return !readFileSync(target).equals(entry.data);
  });
};

const writeEntries = (entries) => {
  if (entries.length === 0) {
    return;
  }

  mkdirSync(output, { recursive: true });
  const staging = mkdtempSync(path.join(output, ".focus-profiles-"));
  const stagedFile = path.join(staging, "entry");

  try {
    for (const entry of entries) {
      const target = path.join(output, entry.path);
      mkdirSync(path.dirname(target), { recursive: true });
      writeFileSync(stagedFile, entry.data, { flag: "wx" });
      renameSync(stagedFile, target);
    }
  } finally {
    rmSync(stagedFile, { force: true });
    rmdirSync(staging);
  }
};

directoryExists(output);

if (values["source-dir"]) {
  verifySources(values["source-dir"]);
}

const generated = await generateProfileEntries(repoRoot);

const entries = generated.filter(
  (entry) => entry.path !== "agents/openai.yaml" && (!values.output || entry.path !== "SKILL.md"),
);

const stale = inspectDestinations(entries);

if (values.check) {
  if (stale.length > 0) {
    throw new Error(`stale or missing generated file: ${stale[0].path}`);
  }

  console.log(`focus profiles current: ${entries.length} files`);
} else {
  writeEntries(stale);
  console.log(`generated ${entries.length} focus profile files in ${output}`);
}

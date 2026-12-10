import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const splitNames = ["train", "val", "test"];

export const readJson = (...segments) =>
  JSON.parse(fs.readFileSync(path.join(...segments), "utf-8"));

const loadSplits = (work, variant) =>
  Object.fromEntries(splitNames.map((name) => [name, readJson(work, variant, name, "items.json")]));

const prepare = (directory, skillRoot, skillName, label) => {
  const result = spawnSync(
    process.execPath,
    [
      path.join(skillRoot, "scripts/prepare-skillopt-split.mjs"),
      "--skill",
      skillName,
      "--seed",
      "42",
      "--json",
    ],
    { cwd: directory, encoding: "utf-8", timeout: 30_000 },
  );

  if (result.status !== 0) {
    throw new Error(`${label} smoke failed: ${result.status}\n${result.stdout}\n${result.stderr}`);
  }
};

export const withPreparedSplit = (context, fixture) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), fixture.prefix));

  try {
    fixture.writeFixture(directory, fixture.skillName, context.writeFile);
    prepare(directory, context.skillRoot, fixture.skillName, fixture.label);

    const work = path.join(directory, ".agents/skillopt-work", fixture.skillName);

    fixture.check({ work, loadSplits: (variant) => loadSplits(work, variant) });
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
};

import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { promisify } from "node:util";
import { generateProfileEntries } from "../../scripts/focus-profiles/generate.mjs";
import { makeFixtureTrials, scoreTrials, validateCaseSet } from "./run-matched-fixtures.mjs";

const exec = promisify(execFile);
const root = path.resolve(import.meta.dirname, "../..");

test("package API exposes only the canonical skill and runtime references", async () => {
  const entries = await generateProfileEntries(root);
  const paths = entries.map(({ path: entryPath }) => entryPath);

  assert.equal(paths.length, 15);
  assert.deepEqual(
    paths.filter((entryPath) => entryPath === "SKILL.md" || entryPath.endsWith("/SKILL.md")),
    ["SKILL.md"],
  );
  assert.ok(
    !paths.some((entry) =>
      /(?:source-lock|templates|hooks?|state|installer|proxy|bin)/iu.test(entry),
    ),
  );
  assert.ok(paths.includes("THIRD_PARTY_NOTICES.md"));
  assert.ok(paths.includes("references/profiles/megacave.md"));
});

test("reviewed instruction snapshots match every locked digest", async () => {
  await exec(process.execPath, ["scripts/focus-profiles/build.mjs", "--check"], { cwd: root });
});

test("committed dependency inventory rejects tampered source bytes", async () => {
  const directory = await mkdtemp(path.resolve(tmpdir(), "focus-profile-tamper-"));

  try {
    const source = path.resolve(root, "scripts/focus-profiles/dependencies/v1/files.json");
    const inventory = JSON.parse(await readFile(source, "utf-8"));

    inventory["caveman.source"] = Buffer.from("tampered source").toString("base64");

    const dependencyFile = path.resolve(directory, "files.json");

    await writeFile(dependencyFile, JSON.stringify(inventory));
    await assert.rejects(
      () => generateProfileEntries(root, { dependencyFile }),
      /locked source drift: caveman/u,
    );
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("router encodes explicit activation and protected fallbacks", async () => {
  const entries = await generateProfileEntries(root);
  const skill = entries.find(({ path: entry }) => entry === "SKILL.md").data.toString("utf-8");

  assert.match(skill, /activate it only from a direct user request/iu);
  assert.match(skill, /Megacave.*explicit-only/iu);
  assert.match(skill, /Safety-sensitive.*normal clear prose/iu);
  assert.match(skill, /child cannot change parent or sibling state/iu);
  assert.match(skill, /Ponytail is off initially and independent/iu);
});

test("matched fixture runner covers all baselines and labels only synthetic measurements", async () => {
  const trials = await makeFixtureTrials();
  const scores = scoreTrials(trials);

  assert.equal(trials.length, 33);
  assert.equal(scores.length, 11);
  assert.ok(
    scores.every(
      ({ matched, repetitions, perBaseline }) =>
        matched &&
        repetitions === 1 &&
        Object.values(perBaseline).every(({ samples }) => samples === 1),
    ),
  );

  const { stdout } = await exec(
    process.execPath,
    ["skill-evals/stark-ai-focus/run-matched-fixtures.mjs"],
    { cwd: root },
  );

  assert.equal(JSON.parse(stdout).measurementKind, "synthetic-fixture");
});

test("scorer rejects mixed failures, unmatched settings, and unavailable usage coercion", async () => {
  const trials = await makeFixtureTrials();
  trials[0].quality.taskSuccess = false;
  trials[1].quality.ambiguity = true;
  trials[2].usage.parentOutput = "unavailable";
  trials[2].usage.childOutput = null;

  let score = scoreTrials(trials).find(({ caseId }) => caseId === trials[0].caseId);

  assert.equal(score.perBaseline.native.successRate, 0);
  assert.equal(score.perBaseline["handoff-contract"].successRate, 0);
  assert.equal(score.perBaseline["adaptive-focus"].meanOutput, "unavailable");
  trials[2].model = "other-model";
  score = scoreTrials(trials).find(({ caseId }) => caseId === trials[0].caseId);

  assert.equal(score.matched, false);
  assert.throws(
    () => validateCaseSet({ schemaVersion: 1, matched: true, baselines: [], cases: [] }),
    /invalid matched case-set header/u,
  );
});

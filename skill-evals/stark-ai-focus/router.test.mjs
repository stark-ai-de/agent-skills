import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import test from "node:test";
import { generateProfileEntries } from "../../scripts/focus-profiles/generate.mjs";
import { makeFixtureTrials, scoreTrials, validateCaseSet } from "./run-matched-fixtures.mjs";

const exec = promisify(execFile);
const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

test("package API exposes only the canonical skill and runtime references", async () => {
  const entries = await generateProfileEntries(root);
  const paths = entries.map(({ path }) => path);
  assert.equal(paths.length, 15);
  assert.deepEqual(
    paths.filter((path) => path === "SKILL.md" || path.endsWith("/SKILL.md")),
    ["SKILL.md"],
  );
  assert(
    !paths.some((path) => /(?:source-lock|templates|hooks?|state|installer|proxy|bin)/i.test(path)),
  );
  assert(paths.includes("THIRD_PARTY_NOTICES.md"));
  assert(paths.includes("references/profiles/megacave.md"));
});

test("reviewed instruction snapshots match every locked digest", async () => {
  const sourceDir = resolve(root, "..");
  await exec(
    process.execPath,
    ["scripts/focus-profiles/build.mjs", "--check", "--source-dir", sourceDir],
    { cwd: root },
  );
});

test("router encodes explicit activation and protected fallbacks", async () => {
  const entries = await generateProfileEntries(root);
  const skill = entries.find(({ path }) => path === "SKILL.md").data.toString("utf8");
  assert.match(skill, /activate it only from a direct user request/i);
  assert.match(skill, /Megacave.*explicit-only/i);
  assert.match(skill, /Safety-sensitive.*normal clear prose/i);
  assert.match(skill, /child cannot change parent or sibling state/i);
  assert.match(skill, /Ponytail is off initially and independent/i);
});

test("matched fixture runner covers all baselines and labels only synthetic measurements", async () => {
  const trials = await makeFixtureTrials();
  const scores = scoreTrials(trials);
  assert.equal(trials.length, 30);
  assert.equal(scores.length, 10);
  assert(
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
    /invalid matched case-set header/,
  );
});

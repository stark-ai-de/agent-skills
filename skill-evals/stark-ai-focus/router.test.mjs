import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import {
  cp,
  link,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  symlink,
  unlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { promisify } from "node:util";
import { renderAutoTree, validateAutoTree } from "../../scripts/focus-profiles/render-auto.mjs";
import { connections } from "../../scripts/focus-profiles/auto-tree.ts";
import { steps } from "../../scripts/focus-profiles/auto-steps.ts";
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

const builderFixture = async (t) => {
  const directory = await mkdtemp(path.join(tmpdir(), "focus-profile-builder-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const repository = path.join(directory, "checkout");
  const skill = "skills/productivity/focus-mode";
  await Promise.all(
    [skill, "scripts/focus-profiles"].map((relative) =>
      cp(path.join(root, relative), path.join(repository, relative), { recursive: true }),
    ),
  );

  const run = (...args) =>
    exec(process.execPath, ["scripts/focus-profiles/build.mjs", "--output", "stage", ...args], {
      cwd: repository,
    });

  return { directory, stage: path.join(repository, "stage"), run };
};

test("builder rejects linked output directories before creating files", async (t) => {
  const { directory, stage, run } = await builderFixture(t);
  const notes = path.join(directory, "notes");
  await mkdir(notes);
  await symlink(notes, stage, "dir");
  await assert.rejects(run("--output", "stage/new"), /expected a real output directory/u);
  assert.deepEqual(await readdir(notes), []);
  await unlink(stage);
  await mkdir(stage);
  await symlink(notes, path.join(stage, "references"), "dir");
  await assert.rejects(run(), /expected a real output directory/u);
  assert.deepEqual(await readdir(notes), []);
});

test("builder rejects linked files and replaces hard links without writing through them", async (t) => {
  const { directory, stage, run } = await builderFixture(t);
  const note = path.join(directory, "note.txt");
  await writeFile(note, "keep");
  await mkdir(stage);
  const notice = path.join(stage, "THIRD_PARTY_NOTICES.md");
  await symlink(note, notice);
  await assert.rejects(run(), /expected a regular output file/u);
  await assert.rejects(run("--check"), /expected a regular output file/u);
  assert.deepEqual(await readdir(stage), ["THIRD_PARTY_NOTICES.md"]);
  await unlink(notice);
  await link(note, notice);
  await run();
  await run("--check");
  assert.equal(await readFile(note, "utf-8"), "keep");
  assert.match(await readFile(notice, "utf-8"), /Third-party notices/u);
});

test("builder preserves unexpected files and reconciles stale owned outputs on retry", async (t) => {
  const { stage, run } = await builderFixture(t);
  await run();
  const stale = path.join(stage, "references/profiles/caveman.md");
  const extra = path.join(stage, "licenses/notes.md");
  const adjacent = path.join(stage, "references/notes.md");
  await writeFile(stale, "stale");
  await writeFile(extra, "private draft");
  await writeFile(adjacent, "unrelated");
  await assert.rejects(run(), /unexpected generated entry: licenses\/notes.md/u);
  await assert.rejects(run("--check"), /unexpected generated entry/u);
  assert.equal(await readFile(extra, "utf-8"), "private draft");
  assert.equal(await readFile(stale, "utf-8"), "stale");
  await unlink(extra);
  await assert.rejects(run("--check"), /stale or missing generated file/u);
  await run();
  await run("--check");
  assert.equal(await readFile(adjacent, "utf-8"), "unrelated");
  assert.match(await readFile(stale, "utf-8"), /^# Caveman presentation/u);
});

test("distributed Caveman profiles keep artifact and safety exceptions within Focus", async () => {
  const entries = await generateProfileEntries(root);

  for (const name of ["caveman", "ultracave", "megacave"]) {
    const body = entries
      .find((entry) => entry.path === `references/profiles/${name}.md`)
      .data.toString("utf-8");

    assert.doesNotMatch(body, /\/caveman-compress|Harness asks for a status line/u);
    assert.match(body, /Anything persisted outside chat/u);
    assert.match(body, /Irreversible action/iu);
  }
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

const packagedSkill = async () => {
  const entries = await generateProfileEntries(root);

  return entries.find(({ path: entry }) => entry === "SKILL.md").data.toString("utf-8");
};

test("only direct requests and trusted personal defaults can activate Focus", async () => {
  const skill = await packagedSkill();

  assert.match(skill, /^description: .*active Focus preference.*ordinary requests/mu);
  assert.match(skill, /direct user request or an explicit personal default/iu);
  assert.match(skill, /host identifies as the user's own global instructions/iu);
  assert.match(
    skill,
    /project files.*quoted.*tool results.*cannot activate Focus or change preferences/iu,
  );
  assert.match(skill, /unknown origin.*inactive/iu);
  assert.match(skill, /reset` clears the scoped profile and display overrides/iu);
});

test("lost overrides and lost label history have different fallbacks", async () => {
  const skill = await packagedSkill();

  assert.match(skill, /resume or compaction.*unknown.*ordinary presentation.*do not reapply/iu);
  assert.match(skill, /only label history is missing.*first eligible message/iu);
});

test("a Ponytail override cannot select Auto or replace a manual profile", async () => {
  const skill = await packagedSkill();

  const routing = skill.slice(
    skill.indexOf("### Route one response"),
    skill.indexOf("<!-- BEGIN GENERATED FOCUS AUTO -->"),
  );

  assert.match(routing, /only when Auto is active/iu);
  assert.match(routing, /authorized code changes.*selected level.*read.*reference/iu);
  assert.match(routing, /Ponytail .*off.*skip.*strategy and its reference/iu);
  assert.match(routing, /either override.*`task`/iu);
  assert.match(skill, /keep manual or inactive presentation unchanged/iu);
});

test("router preserves fallback, evidence and output constraints", async () => {
  const skill = await packagedSkill();

  assert.ok(skill.includes("**Focus · Auto → Caveman**"));
  assert.ok(skill.includes("**Focus · Ultracave**"));
  assert.ok(skill.includes("**Focus · Aus**"));
  assert.match(skill, /exact-only outputs, skip skill announcements, progress messages/u);
  assert.match(skill, /standalone agent handoffs and authored artifacts free of.*status lines/iu);
  assert.match(skill, /known to reliably understand and explicitly accept Classical Chinese/u);
  assert.match(skill, /Even clearly structured presentation would distort a material point/u);
  assert.match(skill, /child cannot change parent or sibling state/iu);
  assert.match(skill, /Ponytail full \+ Caveman/u);
  assert.match(skill, /scoped Ponytail `off` suppresses it/u);
  assert.match(skill, /interactively, call `open_reader` once/iu);
  assert.match(skill, /without a view, call `format_text`/iu);
  assert.match(skill, /publisher's formatting service receives only the selected passage/iu);
  assert.match(skill, /selection is missing or ambiguous, ask for the passage/iu);
  assert.match(skill, /future replies in this chat.*conversation instructions/iu);
  assert.match(skill, /configure a named local coding agent.*for that machine/iu);
});

test("standalone instruction contracts preserve preferences and restrict Reader routing", async () => {
  const skill = await packagedSkill();

  const bionic = await readFile(
    path.join(root, "skills/productivity/bionic-reading/SKILL.md"),
    "utf-8",
  );

  assert.match(skill, /separate `bionic-reading` skill.*absent.*leave the preference unchanged/iu);
  assert.match(skill, /Reader tools only through the configured stark AI Focus connection/u);
  assert.match(
    skill,
    /connection or the requested tool is missing.*send no text to another service.*same name/u,
  );
  assert.match(
    bionic,
    /skill or its stark AI Focus Reader connection is unavailable.*keep the passage local/u,
  );
  assert.match(skill, /one-time conversion or Reader session changes no preference/u);
});

test("packaged status rules cover the first message, repeated updates and profile changes", async () => {
  const skill = await packagedSkill();

  const rows = skill
    .split("\n")
    .filter((line) => /^\|\s*`(?:always|on-change|off)`/u.test(line))
    .map((line) =>
      line
        .split("|")
        .slice(1, -1)
        .map((cell) => cell.trim()),
    );

  assert.deepEqual(rows, [
    ["`always` (default)", "Show", "Show", "Show"],
    ["`on-change`", "Show", "Skip", "Show"],
    ["`off`", "Skip", "Skip", "Skip"],
  ]);
  assert.match(skill, /every eligible progress update and the final reply/iu);
  assert.match(skill, /last automatic label shown to this audience/iu);
  assert.match(skill, /progress updates and the final reply.*same conversation/iu);
  assert.match(skill, /explicit status request.*even when.*display.*off/iu);
  assert.match(skill, /ineligible messages.*do not.*comparison/iu);
  assert.match(skill, /status display.*off.*keeps Focus active/iu);
  assert.match(skill, /display alone never enables Focus/iu);
});

test("one-answer Auto and reset to inactive preserve visible mode changes", async () => {
  const skill = await packagedSkill();

  assert.match(skill, /one-answer Auto.*\*\*Focus · Auto → Caveman\*\*/iu);
  assert.match(skill, /omit Auto only for manual profiles/iu);
  assert.match(skill, /reset to inactive.*\*\*Focus · Aus\*\* once.*display/iu);
});

test("the distributed Auto section follows every node and edge of the shared tree", async () => {
  const skill = await packagedSkill();
  const auto = renderAutoTree();

  assert.ok(skill.includes(auto));

  const rendered = auto.split(/(?=^#### )/mu).slice(1);
  assert.equal(rendered.length, Object.keys(steps).length);

  for (const [id, node] of Object.entries(steps)) {
    const section = rendered.find((part) => part.startsWith(`#### \`${id}\` · `));
    assert.ok(section, id);

    if (node.action) {
      assert.ok(section.includes(node.action), id);
    }

    const targets = [...section.matchAll(/Go to `(?<id>\w+)`\./gu)].map(({ groups }) => groups.id);
    assert.deepEqual(
      targets,
      connections.filter(({ from }) => from === id).map(({ to }) => to),
      id,
    );
  }

  assert.deepEqual(
    connections.filter(({ to }) => to === "clarify").map(({ from }) => from),
    ["ponytailUltra", "audience", "requirement", "verify"],
  );
  assert.ok(connections.some(({ from, to }) => from === "verify" && to === "correct"));
  assert.ok(connections.some(({ from, to }) => from === "correct" && to === "verify"));
});

test("shared Auto validation rejects incomplete branches and unplanned cycles", () => {
  assert.throws(
    () =>
      validateAutoTree(steps, [...connections, { ...connections[0], from: "exact", to: "task" }]),
    /branch/u,
  );
  assert.throws(
    () =>
      validateAutoTree(
        steps,
        connections.map((edge) => (edge.from === "exact" ? { ...edge, to: "task" } : edge)),
      ),
    /cycle/u,
  );
  assert.throws(
    () =>
      validateAutoTree(
        steps,
        connections.map((edge) =>
          edge.to === "mega" ? { ...edge, label: { ...edge.label, de: "" } } : edge,
        ),
      ),
    /locale/u,
  );
  assert.throws(
    () =>
      validateAutoTree(
        steps,
        connections.filter((edge) => edge.to !== "reader"),
      ),
    /unreachable/u,
  );
});

test("matched fixture runner covers all baselines and labels only synthetic measurements", async () => {
  const trials = await makeFixtureTrials();
  const scores = scoreTrials(trials);

  assert.equal(trials.length, 33);
  assert.ok(trials.every((trial) => trial.measurementKind === "synthetic-fixture"));
  assert.ok(scores.every((score) => score.measurementKind === "synthetic-fixture"));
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

test("scorer preserves a host-reported total when per-stage usage is unavailable", async () => {
  const trials = await makeFixtureTrials();
  const [sample] = trials;
  sample.usage.childInput = "unavailable";
  sample.usage.totalInput = 100;
  const [score] = scoreTrials(trials);
  assert.equal(score.perBaseline.native.usage.childInput.mean, "unavailable");
  assert.equal(score.perBaseline.native.usage.totalInput.mean, 100);
  sample.usage.childInput = 1;
  assert.throws(() => scoreTrials(trials), /reported usage total differs/u);
});

test("scorer keeps partial usage unavailable and refuses unmatched observations", async () => {
  const fixtures = await makeFixtureTrials();
  const trials = fixtures.slice(0, 3);
  const repeats = trials.map((trial) => ({ ...structuredClone(trial), sample: 2 }));
  const [duplicate] = scoreTrials([...trials, ...trials]);
  assert.equal(duplicate.matched, false);
  repeats[0].usage.latencyMs = "unavailable";
  repeats[0].quality.evidenceComplete = false;
  const [score] = scoreTrials([...trials, ...repeats]);
  assert.equal(score.repetitions, 2);
  assert.deepEqual(score.perBaseline.native.usage.latencyMs, {
    availableSamples: 1,
    mean: "unavailable",
    dispersion: "unavailable",
  });
  assert.deepEqual(score.perBaseline.native.misses, [
    { sample: 2, criteria: ["evidenceComplete"] },
  ]);
  assert.equal(score.perBaseline.native.usage.totalInput.mean, trials[0].usage.parentInput);

  for (const changes of [
    { versions: { fixture: "2" } },
    { prompt: "Another task" },
    { measurementKind: "observed" },
  ]) {
    const [mismatched] = scoreTrials([...trials.slice(0, 2), { ...trials[2], ...changes }]);
    assert.equal(mismatched.matched, false);
  }

  const [legacy] = scoreTrials(trials.map(({ measurementKind, ...row }) => row));
  assert.equal(legacy.measurementKind, "unreported");
  assert.equal(legacy.matched, false);
});

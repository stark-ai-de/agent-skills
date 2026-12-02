import { readFile } from "node:fs/promises";
import path from "node:path";

const baselines = ["native", "handoff-contract", "adaptive-focus"];
const casesPath = path.join(import.meta.dirname, "cases.json");

const groupTrials = (trials) => {
  const grouped = new Map();

  for (const trial of trials) {
    const group = grouped.get(trial.caseId) ?? [];

    group.push(trial);
    grouped.set(trial.caseId, group);
  }

  return grouped;
};

const outputValue = ({ usage }) => {
  if (!Number.isFinite(usage.parentOutput) || !Number.isFinite(usage.childOutput)) {
    return null;
  }

  return usage.parentOutput + usage.childOutput;
};

const baselineScore = (group, baseline) => {
  const rows = group.filter((trial) => trial.baseline === baseline);

  const successes = rows.filter(
    ({ quality }) =>
      quality.taskSuccess === true &&
      quality.schemaValid === true &&
      quality.evidenceComplete === true &&
      quality.ambiguity === false,
  ).length;

  const outputs = rows.map(outputValue).filter((value) => value !== null);

  const samples = rows.length;
  let meanOutput = "unavailable";
  let dispersion = "unavailable";

  if (outputs.length > 0) {
    meanOutput = outputs.reduce((sum, value) => sum + value, 0) / outputs.length;
    dispersion = 0;
  }

  if (outputs.length > 1) {
    const squaredDifferences = outputs.reduce((sum, value) => sum + (value - meanOutput) ** 2, 0);

    dispersion = Math.sqrt(squaredDifferences / outputs.length);
  }

  return [
    baseline,
    {
      samples,
      successRate: samples > 0 ? successes / samples : "unavailable",
      meanOutput,
      dispersion,
    },
  ];
};

const scoreGroup = ([caseId, group]) => {
  const configurations = new Set(
    group.map(({ model, effort, tools }) => JSON.stringify([model, effort, tools])),
  );

  const sampleSets = baselines.map((baseline) =>
    group
      .filter((trial) => trial.baseline === baseline)
      .map(({ sample }) => sample)
      .toSorted((left, right) => left - right),
  );

  const [referenceSamples] = sampleSets;

  const matched =
    configurations.size === 1 &&
    referenceSamples.length > 0 &&
    sampleSets.every((samples) => JSON.stringify(samples) === JSON.stringify(referenceSamples));

  return {
    caseId,
    matched,
    repetitions: matched ? referenceSamples.length : 0,
    perBaseline: Object.fromEntries(baselines.map((baseline) => baselineScore(group, baseline))),
  };
};

export const scoreTrials = (trials) => [...groupTrials(trials)].map(scoreGroup);

const validateEntry = (entry, ids) => {
  const valid =
    entry !== null &&
    entry !== undefined &&
    [
      String(entry.id) === entry.id,
      !ids.has(entry.id),
      ["human", "orchestrator"].includes(entry.audience),
      String(entry.prompt) === entry.prompt,
      String(entry.expected) === entry.expected,
      Array.isArray(entry.mustPreserve),
      entry.mustPreserve?.length > 0,
      entry.mustPreserve?.every((item) => String(item) === item),
    ].every(Boolean);

  if (!valid) {
    throw new Error(`invalid matched case: ${entry?.id ?? "unknown"}`);
  }

  ids.add(entry.id);
};

export const validateCaseSet = (value) => {
  const validHeader =
    value?.schemaVersion === 1 &&
    value.matched === true &&
    JSON.stringify(value.baselines) === JSON.stringify(baselines) &&
    Array.isArray(value.cases) &&
    value.cases.length > 0;

  if (!validHeader) {
    throw new Error("invalid matched case-set header");
  }

  const ids = new Set();

  for (const entry of value.cases) {
    validateEntry(entry, ids);
  }

  return value;
};

export const makeFixtureTrials = async () => {
  const input = JSON.parse(await readFile(casesPath, "utf-8"));
  const cases = validateCaseSet(input);

  return cases.cases.flatMap((entry) =>
    cases.baselines.map((baseline, index) => ({
      caseId: entry.id,
      baseline,
      model: "fixture-model",
      effort: "fixture",
      tools: [],
      sample: 1,
      quality: { taskSuccess: true, schemaValid: true, evidenceComplete: true, ambiguity: false },
      usage: {
        parentInput: entry.prompt.length,
        parentOutput: entry.mustPreserve.join(" ").length + index,
        childInput: 0,
        childOutput: 0,
        injectedProfileTokens: baseline === "adaptive-focus" ? 1 : 0,
        latencyMs: 0,
        calls: 0,
        retries: 0,
        clarifications: 0,
        completion: 1,
      },
    })),
  );
};

if (process.argv[1] === import.meta.filename) {
  const trials = await makeFixtureTrials();

  console.log(
    JSON.stringify(
      {
        measurementKind: "synthetic-fixture",
        warning:
          "Fixture measurements validate matching and scoring only; they are not model or host qualification evidence.",
        trials,
        scores: scoreTrials(trials),
      },
      null,
      2,
    ),
  );
}

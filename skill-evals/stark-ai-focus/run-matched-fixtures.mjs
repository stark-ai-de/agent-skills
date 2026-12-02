import { readFile } from "node:fs/promises";
import path from "node:path";
import Ajv2020 from "ajv/dist/2020.js";
import trialSchema from "./trial.schema.json" with { type: "json" };

const baselines = ["native", "handoff-contract", "adaptive-focus"];
const casesPath = path.join(import.meta.dirname, "cases.json");
const validateTrial = new Ajv2020({ strict: true }).compile(trialSchema);

const metrics = Object.keys(trialSchema.properties.usage.properties);

const measured = (value) => Number.isFinite(value) && value >= 0;

const total = (parent, child, reported) => {
  if (!measured(parent) || !measured(child)) {
    return reported ?? "unavailable";
  }

  const sum = parent + child;

  if (measured(reported) && reported !== sum) {
    throw new Error("reported usage total differs from its stage counts");
  }

  return sum;
};

const summarize = (values) => {
  const availableSamples = values.filter(measured).length;

  if (availableSamples === 0 || availableSamples !== values.length) {
    return { availableSamples, mean: "unavailable", dispersion: "unavailable" };
  }

  const mean = values.reduce((sum, value) => sum + value, 0) / availableSamples;

  const dispersion =
    availableSamples > 1
      ? Math.sqrt(values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / availableSamples)
      : "unavailable";

  return { availableSamples, mean, dispersion };
};

const qualityCriteria = {
  taskSuccess: true,
  schemaValid: true,
  evidenceComplete: true,
  ambiguity: false,
};

const baselineScore = (group, baseline) => {
  const rows = group.filter((trial) => trial.baseline === baseline);

  const misses = rows.flatMap(({ sample, quality }) => {
    const criteria = Object.keys(qualityCriteria).filter(
      (key) => quality?.[key] !== qualityCriteria[key],
    );

    return criteria.length > 0 ? [{ sample, criteria }] : [];
  });

  const readings = rows.map(({ usage = {} }) => ({
    ...usage,
    totalInput: total(usage?.parentInput, usage?.childInput, usage?.totalInput),
    totalOutput: total(usage?.parentOutput, usage?.childOutput, usage?.totalOutput),
  }));

  const usage = Object.fromEntries(
    metrics.map((key) => [key, summarize(readings.map((row) => row[key]))]),
  );

  const samples = rows.length;

  return [
    baseline,
    {
      samples,
      successRate: samples > 0 ? (samples - misses.length) / samples : "unavailable",
      misses,
      meanOutput: usage.totalOutput.mean,
      dispersion: usage.totalOutput.dispersion,
      usage,
    },
  ];
};

const scoreGroup = ([caseId, group]) => {
  const kinds = new Set(group.map((trial) => trial.measurementKind ?? "unreported"));
  const measurementKind = kinds.size === 1 ? [...kinds][0] : "mixed";

  const configurations = new Set(
    group.map(({ prompt, model, effort, tools, versions = {} }) =>
      JSON.stringify([
        prompt,
        model,
        effort,
        tools,
        Object.entries(versions ?? {}).toSorted(([a], [b]) => a.localeCompare(b)),
      ]),
    ),
  );

  const sampleSets = baselines.map((baseline) =>
    group
      .filter((trial) => trial.baseline === baseline)
      .map(({ sample }) => sample)
      .toSorted((left, right) => left - right),
  );

  const [referenceSamples] = sampleSets;

  const matched =
    group.every((trial) => validateTrial(trial)) &&
    kinds.size === 1 &&
    configurations.size === 1 &&
    referenceSamples.length > 0 &&
    new Set(referenceSamples).size === referenceSamples.length &&
    sampleSets.every((samples) => JSON.stringify(samples) === JSON.stringify(referenceSamples));

  return {
    caseId,
    measurementKind,
    matched,
    repetitions: matched ? referenceSamples.length : 0,
    perBaseline: Object.fromEntries(baselines.map((baseline) => baselineScore(group, baseline))),
  };
};

export const scoreTrials = (trials) =>
  [...Map.groupBy(trials, (trial) => trial.caseId)].map(scoreGroup);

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

  const validateEntry = (entry) => {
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

  for (const entry of value.cases) {
    validateEntry(entry);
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
      measurementKind: "synthetic-fixture",
      prompt: entry.prompt,
      versions: { fixture: "1" },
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

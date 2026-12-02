import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));

export function scoreTrials(trials) {
  const grouped = new Map();
  for (const trial of trials) {
    const key = trial.caseId;
    const group = grouped.get(key) ?? [];
    group.push(trial);
    grouped.set(key, group);
  }
  return [...grouped].map(([caseId, group]) => {
    const baselineNames = ["native", "handoff-contract", "adaptive-focus"];
    const configurations = new Set(
      group.map(({ model, effort, tools }) => JSON.stringify([model, effort, tools])),
    );
    const sampleSets = baselineNames.map((baseline) =>
      group
        .filter((trial) => trial.baseline === baseline)
        .map(({ sample }) => sample)
        .sort((a, b) => a - b),
    );
    const matched =
      configurations.size === 1 &&
      sampleSets[0].length > 0 &&
      sampleSets.every((samples) => JSON.stringify(samples) === JSON.stringify(sampleSets[0]));
    const perBaseline = Object.fromEntries(
      baselineNames.map((baseline) => {
        const rows = group.filter((trial) => trial.baseline === baseline);
        const successes = rows.filter(
          ({ quality }) =>
            quality.taskSuccess === true &&
            quality.schemaValid === true &&
            quality.evidenceComplete === true &&
            quality.ambiguity === false,
        ).length;
        const outputs = rows
          .map(({ usage }) =>
            Number.isFinite(usage.parentOutput) && Number.isFinite(usage.childOutput)
              ? usage.parentOutput + usage.childOutput
              : undefined,
          )
          .filter((value) => value !== undefined);
        const meanOutput = outputs.length
          ? outputs.reduce((sum, value) => sum + value, 0) / outputs.length
          : "unavailable";
        const dispersion =
          outputs.length > 1
            ? Math.sqrt(
                outputs.reduce((sum, value) => sum + (value - meanOutput) ** 2, 0) / outputs.length,
              )
            : outputs.length
              ? 0
              : "unavailable";
        return [
          baseline,
          {
            samples: rows.length,
            successRate: rows.length ? successes / rows.length : "unavailable",
            meanOutput,
            dispersion,
          },
        ];
      }),
    );
    return { caseId, matched, repetitions: matched ? sampleSets[0].length : 0, perBaseline };
  });
}

export function validateCaseSet(value) {
  if (
    value?.schemaVersion !== 1 ||
    value?.matched !== true ||
    JSON.stringify(value?.baselines) !==
      JSON.stringify(["native", "handoff-contract", "adaptive-focus"]) ||
    !Array.isArray(value?.cases) ||
    value.cases.length === 0
  )
    throw new Error("invalid matched case-set header");
  const ids = new Set();
  for (const entry of value.cases) {
    if (
      !entry ||
      typeof entry.id !== "string" ||
      ids.has(entry.id) ||
      !["human", "orchestrator"].includes(entry.audience) ||
      typeof entry.prompt !== "string" ||
      typeof entry.expected !== "string" ||
      !Array.isArray(entry.mustPreserve) ||
      entry.mustPreserve.length === 0 ||
      entry.mustPreserve.some((item) => typeof item !== "string")
    )
      throw new Error(`invalid matched case: ${entry?.id ?? "unknown"}`);
    ids.add(entry.id);
  }
  return value;
}

export async function makeFixtureTrials() {
  const cases = validateCaseSet(JSON.parse(await readFile(join(here, "cases.json"), "utf8")));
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
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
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

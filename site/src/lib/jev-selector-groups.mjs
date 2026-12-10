import { median } from "./jev-next-skill-evidence.mjs";

/**
 * @param {import("./jev-selector-schema.mjs").Observation[]} rows - Scored observations.
 * @param {"input_tokens" | "output_tokens" | "requests"} key - Recorded usage field.
 */
const sumKnown = (rows, key) =>
  rows.every((row) => row[key] !== null) ? rows.reduce((n, row) => n + (row[key] ?? 0), 0) : null;

/**
 * @param {import("./jev-selector-schema.mjs").Observation[]} rows - Scored observations.
 */
const group = (rows, includeTiming = true) => ({
  n: rows.length,
  correct: rows.filter((row) => row.correct).length,
  abstentions: rows.filter((row) => row.status === "abstained").length,
  errors: rows.filter((row) => row.error !== null).length,
  medianMs:
    !includeTiming || rows.some((row) => row.error !== null)
      ? null
      : median(rows.flatMap((row) => row.selector_ms ?? [])),
  p95Ms:
    !includeTiming || rows.some((row) => row.error !== null)
      ? null
      : rows.flatMap((row) => row.selector_ms ?? []).toSorted((a, b) => a - b)[
          Math.ceil(rows.length * 0.95) - 1
        ],
  inputTokens: sumKnown(rows, "input_tokens"),
  outputTokens: sumKnown(rows, "output_tokens"),
  requests: sumKnown(rows, "requests"),
  medianInputTokens: rows.every((row) => row.input_tokens !== null)
    ? median(rows.flatMap((row) => row.input_tokens ?? []))
    : null,
});

/**
 * @param {import("./jev-selector-schema.mjs").Observation[]} observations - Validated observations.
 * @param {string[]} selectorArms - Measured selector identities.
 */
export const groupSelectorObservations = (observations, selectorArms) =>
  Object.fromEntries(
    selectorArms.map((arm) => {
      const rows = observations.filter((row) => row.arm === arm);

      return [
        arm,
        Object.fromEntries(
          ["all", "skill", "none"].map((category) => [
            category,
            group(
              rows.filter((row) => category === "all" || row.category === category),
              arm !== "suggester",
            ),
          ]),
        ),
      ];
    }),
  );

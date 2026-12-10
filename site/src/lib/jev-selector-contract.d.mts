import type { groupSelectorObservations } from "./jev-selector-groups.mjs";

export type AssertReport = (condition: boolean, message: string) => asserts condition;

export interface SelectorChecks {
  assertReport: AssertReport;
  isText: (value: unknown) => value is string;
  digest: (value: string | undefined) => boolean;
}

export interface SelectorPresentationContext {
  grouped: ReturnType<typeof groupSelectorObservations>;
  chartArms: string[];
  factors: Record<string, number> | undefined;
  assertReport: AssertReport;
}

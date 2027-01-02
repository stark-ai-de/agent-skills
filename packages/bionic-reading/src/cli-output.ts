import type { InstallationPlan } from "./install/plan-types.js";
import type { Verification } from "./install/state-types.js";
import type { FormattingOptions, Target } from "./install/target-types.js";

export interface HumanOutput {
  schemaVersion?: number;
  operation?: string | null;
  status?: string;
  prompt?: string;
  markdown?: string;
  changed?: boolean;
  skippedReason?: string;
  inputBytes?: number;
  outputBytes?: number;
  message?: string;
  target?: Target | null;
  strategy?: string;
  changedPaths?: readonly string[];
  conflicts?: readonly { code: string; message: string; target?: string | undefined }[];
  plan?: InstallationPlan;
  verification?: Verification;
  nextActions?: readonly string[];
  options?: Partial<FormattingOptions>;
  requestedAgent?: string | null;
}

const details = (result: HumanOutput) => [
  ...(result.plan?.changes ?? []).map((change) => `Planned ${change.kind}: ${change.target}`),
  ...(result.changedPaths ?? []).map((file) => `Changed: ${file}`),
  ...(result.conflicts ?? []).map((item) => `${item.target ?? "Conflict"}: ${item.message}`),
  ...(result.nextActions ?? []).map((action) => `Next: ${action}`),
];

const heading = (result: HumanOutput) =>
  `${result.operation ?? "bionic-reading"}: ${result.status ?? "complete"}`;

const human = (result: HumanOutput): string => {
  if (result.prompt !== undefined) {
    return result.prompt;
  }

  const lines = [heading(result)];

  if (result.message !== undefined && result.message !== "") {
    lines.push(result.message);
  }

  if (result.target) {
    lines.push(`Personal profile: ${result.target.agent} at ${result.target.configRoot}`);
  }

  if (result.strategy !== undefined && result.strategy !== "") {
    lines.push(`Strategy: ${result.strategy}`);
  }

  if (result.verification) {
    const { artifact, effectiveConfig, hostLoad, observedOutput } = result.verification;
    lines.push(
      `Verification: artifact ${artifact}, effective configuration ${effectiveConfig}, host load ${hostLoad}, observed output ${observedOutput}.`,
    );
  }

  return [...lines, ...details(result)].join("\n");
};

export const print = (result: HumanOutput, json: boolean): void => {
  process.stdout.write(json ? `${JSON.stringify(result)}\n` : `${human(result)}\n`);
};

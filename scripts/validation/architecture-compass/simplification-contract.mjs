/**
 * Structural instruction-contract checks, not an agent-performance evaluation.
 * One pure owner is shared by the catalog validator and malformed-input tests.
 */
import { isText } from "../lib/legacy-lineage-values.mjs";

const link = "ac-adr-006-assign-workspace-ownership-and-source-roles.guide.md#simplification-loop";

const headings = [
  "1. Establish scope and evidence",
  "2. Compare the smallest supported alternatives",
  "3. Keep real boundaries while removing duplication",
  "4. Execute and re-evaluate a bounded slice",
  "5. Report attributable savings and limits",
];

const openingRequirements = [
  [
    "lifecycle",
    /ac-adr-006-assign-workspace-ownership-and-source-roles\.guide\.md#simplification-loop/u,
    "SIM-002",
    "Planning must link to the same simplification worksheet.",
  ],
  [
    "worksheet",
    /not a new adoptable policy, mandatory optimization pass, or sixth workflow/u,
    "SIM-003",
    "The optional worksheet must not introduce another workflow or policy.",
  ],
  [
    "worksheet",
    /An audit reports candidates without writing files; planning does not authorize implementation/u,
    "SIM-004",
    "Preserve audit and planning no-write authority.",
  ],
];

const closingRequirements = [
  [
    "worksheet",
    /tracked and non-ignored untracked files/u,
    "SIM-006",
    "Inventory must account for untracked source.",
  ],
  [
    "worksheet",
    /Do not follow symlinks outside the authorized scope/u,
    "SIM-007",
    "Inventory must preserve the authorized path boundary.",
  ],
  [
    "worksheet",
    /actual installed version\/runtime matrix/u,
    "SIM-008",
    "Library equivalence needs target-version evidence.",
  ],
  ["worksheet", /required behavior proved/u, "SIM-009", "Reduction claims need behavior proof."],
  [
    "worksheet",
    /Convergence requires a complete final pass/u,
    "SIM-010",
    "Convergence needs complete final-pass evidence.",
  ],
  [
    "worksheet",
    /blocked or bounded stops, not evidence of convergence/u,
    "SIM-011",
    "Blocked stops must not be reported as convergence.",
  ],
  [
    "worksheet",
    /Do not stage files to measure savings/u,
    "SIM-012",
    "Counting must preserve the Git index.",
  ],
  [
    "worksheet",
    /mark totals incomplete and do not claim a verified net reduction/u,
    "SIM-013",
    "Incomplete counts cannot prove a net reduction.",
  ],
  [
    "worksheet",
    /Keep the original cumulative baseline/u,
    "SIM-014",
    "Keep cumulative attribution across concurrent changes.",
  ],
  ["report", /untracked additions/u, "SIM-015", "The report must include untracked support code."],
  [
    "report",
    /distinguish convergence from blocked or incomplete work/u,
    "SIM-016",
    "The report must distinguish complete and bounded outcomes.",
  ],
];

const collectMatchErrors = function collectMatchErrors(requirements, sources) {
  const errors = [];

  for (const [source, pattern, code, message] of requirements) {
    if (!pattern.test(sources[source])) {
      errors.push(`[${code}] ${message}`);
    }
  }

  return errors;
};

const collectPhaseErrors = function collectPhaseErrors(worksheet) {
  const normalized = worksheet.replaceAll("\r\n", "\n");

  return headings.flatMap((heading) =>
    normalized.includes(`### ${heading}\n`)
      ? []
      : [`[SIM-005] Missing worksheet phase: ${heading}.`],
  );
};

const collectDispatchErrors = function collectDispatchErrors(skill) {
  const entry = skill.indexOf(link);
  const setup = skill.indexOf("### `setup`");

  if (entry === -1 || setup === -1 || entry >= setup || skill.includes(link, entry + 1)) {
    return ["[SIM-001] Dispatch once to the shared worksheet before route-specific steps."];
  }

  return [];
};

const text = function text(value) {
  return isText(value) ? value : "";
};

export const simplificationContractErrors = function simplificationContractErrors({
  skill,
  worksheet,
  lifecycle,
  report,
}) {
  const sources = {
    worksheet: text(worksheet).replaceAll(/\s+/gu, " "),
    lifecycle: text(lifecycle).replaceAll(/\s+/gu, " "),
    report: text(report).replaceAll(/\s+/gu, " "),
  };

  return [
    ...collectDispatchErrors(text(skill)),
    ...collectMatchErrors(openingRequirements, sources),
    ...collectPhaseErrors(text(worksheet)),
    ...collectMatchErrors(closingRequirements, sources),
  ];
};

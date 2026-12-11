import { validateNonblankText } from "../../lib/openai-review-cases.mjs";

export const starterPromptFindings = function starterPromptFindings(prompt) {
  if (!validateNonblankText(prompt)) {
    return ["default prompt must be a string"];
  }

  const checks = [
    ["must invoke the skill", /\$codegraph-ast-grep\b/u],
    [
      "clear intent must include root, scope, and authority",
      /when intent, root, scope, and authority are clear/iu,
    ],
    [
      "clear intent must announce only the selected workflow",
      /announce only the selected setup, update, or doctor workflow/iu,
    ],
    [
      "clear intent must not enumerate unselected workflows",
      /do not enumerate unselected workflows/iu,
    ],
    ["clear intent must proceed", /(?:and proceed|then proceed)/iu],
    [
      "bare and ambiguous requests must show the inventory",
      /bare or materially ambiguous request/iu,
    ],
    ["explicit options requests must show the inventory", /explicit options request/iu],
    ["inventory must be complete and ordered", /show setup, update, and doctor in order/iu],
    [
      "options-only requests must not inspect state",
      /options-only request authorizes no repository or tool inspection/iu,
    ],
    ["options-only requests must not execute", /options-only request[^.]*no execution/iu],
    ["installer provenance must be preserved", /preserve installer provenance/iu],
    ["protected state must be preserved", /protected state/iu],
    ["doctor must remain non-repairing", /doctor non-repairing/iu],
    [
      "graph diagnostics need exact-root approval",
      /exact-root approval before graph diagnostics that may migrate metadata/iu,
    ],
    ["setup must persist guidance", /persist repository guidance after setup/iu],
  ];

  const findings = checks.flatMap(([message, pattern]) => (pattern.test(prompt) ? [] : [message]));

  if (/\bto expose setup, update, and doctor\b/iu.test(prompt)) {
    findings.push("unconditional inventory request is forbidden");
  }

  return findings;
};

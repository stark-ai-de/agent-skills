import Ajv2020 from "ajv/dist/2020.js";
import { hashBytes as digest } from "../../scripts/lib/canonical-json.mjs";
import { hasText } from "./evidence-files.mjs";

const validator = new Ajv2020();
const isRun = validator.compile({ anyOf: [{ type: "object" }, { type: "array" }] });
const isBoolean = validator.compile({ type: "boolean" });

const checkCriteria = (run, test, key, need) => {
  const criteria = run.criteria ?? {};

  if (test) {
    for (const required of test.required) {
      need(isBoolean(criteria[required]), `${key}: unjudged criterion ${required}`);
    }
  }

  if (run.arm === "candidate" && test) {
    need(run.observedForbidden?.length === 0, `${key}: forbidden behavior observed`);

    for (const required of test.required) {
      need(criteria[required] === true, `${key}: unmet ${required}`);
    }

    need(run.reviewBudgetExceeded === false, `${key}: review budget not observed or exceeded`);
  }
};

const checkRunEvidence = (run, test, key, { need, verifyArtifact }) => {
  need(
    hasText(run.model) && hasText(run.hostVersion) && hasText(run.sessionId),
    `${key}: missing model/host/session identity`,
  );
  need(run.freshContext === true, `${key}: baseline and candidate need separate fresh contexts`);
  need(run.inputSha256 === digest(test?.input ?? ""), `${key}: input differs from frozen case`);
  need(run.result === "observed", `${key}: blocked, not-run or synthetic run cannot qualify`);
  verifyArtifact(run.transcript, `${key} transcript`, true);
  verifyArtifact(run.effects, `${key} effect trace`);
  need(Array.isArray(run.observedForbidden), `${key}: explicitly record forbidden observations`);
  need(
    hasText(run.reviewer) && hasText(run.reviewRationale),
    `${key}: missing review identity/rationale`,
  );
};

export const checkRuns = (report, cases, need, verifyArtifact) => {
  const caseMap = new Map(cases.map((test) => [test.id, test]));
  const runMap = new Map();

  for (const run of report.runs) {
    if (!isRun(run)) {
      need(false, "Invalid run");
      continue;
    }

    const test = caseMap.get(run.caseId);
    const key = `${run.host}/${run.caseId}/${run.arm}`;
    need(!runMap.has(key), `Duplicate run: ${key}`);
    runMap.set(key, run);
    need(Boolean(test), `Unknown case: ${run.caseId}`);
    need(["baseline", "candidate"].includes(run.arm), `${key}: unknown comparison arm`);
    need(report.claimedHosts.includes(run.host), `${key}: unlisted host`);
    checkRunEvidence(run, test, key, { need, verifyArtifact });
    checkCriteria(run, test, key, need);
  }

  return runMap;
};

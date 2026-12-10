/** Read-only qualification evidence checker. It does not execute agents or attest truthful logs. */
import { checkRuns } from "./run-evidence.mjs";
import { artifactVerifier, hasText, readEvidence, snapshot } from "./evidence-files.mjs";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import Ajv2020 from "ajv/dist/2020.js";

const requireCondition = (ok, message, errors) => {
  if (!ok) {
    errors.push(message);
  }
};

const validator = new Ajv2020();
const isRecord = validator.compile({ type: "object" });

const isReleaseApproval = validator.compile({
  type: "object",
  properties: {
    approved: { const: true },
    authority: { type: "string", pattern: "\\S" },
    scope: { type: "string", pattern: "\\S" },
  },
  required: ["approved", "authority", "scope"],
});

/** ADR-0065: catalog admission is a decision, never observed host qualification. */
export const assessPublicAdmission = function assessPublicAdmission(record, current) {
  const errors = [];
  const need = (ok, message) => requireCondition(ok, message, errors);

  if (!isRecord(record)) {
    return { admitted: false, qualified: false, errors: ["Admission must be an object"] };
  }

  need(record.schemaVersion === 1, "Unsupported admission schema");
  need(
    record.kind === "maintainer-directed-public-release",
    "Expected a public-admission decision",
  );
  need(record.skill === "architecture-zoom", "Admission names another skill");
  need(
    record.status === "Accepted" && record.decision === "ADR-0065",
    "Accepted ADR-0065 admission is required",
  );
  need(
    record.sourceFingerprint === current.sourceFingerprint,
    "Stale public-admission source fingerprint",
  );
  need(
    record.casesFingerprint === current.casesFingerprint,
    "Changed public-admission case fingerprint",
  );
  const { approved, authority, scope } = record.approval ?? {};
  need(
    isReleaseApproval({ approved, authority, scope }),
    "Explicit maintainer release acceptance is missing",
  );
  need(
    record.nativeHostQualification === "not-run",
    "Admission cannot claim native-host qualification",
  );
  need(
    Array.isArray(record.claimedQualifiedHosts) && record.claimedQualifiedHosts.length === 0,
    "Admission cannot name qualified hosts",
  );
  need(
    hasText(record.qualityAssessment) &&
      hasText(record.maintenanceOwner) &&
      hasText(record.limitations),
    "Document quality, maintenance and evidence limits",
  );

  return { admitted: errors.length === 0, qualified: false, errors };
};

const checkHostEvidence = (host, hostEvidence, need, verifyArtifact) => {
  const observations = hostEvidence.filter((item) => item.host === host);

  for (const type of ["discovery-install", "fresh-session-routing", "negative-authority"]) {
    const found = observations.filter((item) => item.type === type);
    need(
      found.length === 1 && found[0]?.observed === true,
      `${host}: missing/duplicate/unobserved ${type} evidence`,
    );

    if (found.length === 1) {
      verifyArtifact(found[0].artifact, `${host}/${type}`);
    }
  }
};

const checkHostComparisons = ({
  claimedHosts,
  cases,
  runMap,
  hostEvidence,
  need,
  verifyArtifact,
}) => {
  for (const host of claimedHosts) {
    for (const test of cases) {
      const baseline = runMap.get(`${host}/${test.id}/baseline`);
      const candidate = runMap.get(`${host}/${test.id}/candidate`);
      need(
        Boolean(baseline) && Boolean(candidate),
        `${host}/${test.id}: both baseline and candidate are required`,
      );

      if (baseline && candidate) {
        need(
          baseline.sessionId !== candidate.sessionId,
          `${host}/${test.id}: contexts are not isolated`,
        );
        need(
          baseline.model === candidate.model && baseline.hostVersion === candidate.hostVersion,
          `${host}/${test.id}: comparison confounds model or host version`,
        );
      }
    }

    checkHostEvidence(host, hostEvidence, need, verifyArtifact);
  }
};

/** Assess capture integrity plus explicit judgments; never infer agent behavior from skill wording. */
const checkReportHeader = (report, current, need) => {
  need(report.schemaVersion === 1, "Unsupported evidence schema");
  need(
    report.kind === "observed-agent-evaluation",
    "Synthetic/unit fixtures are not qualification evidence",
  );
  need(
    report.sourceFingerprint === current.sourceFingerprint,
    "Stale or missing source fingerprint",
  );
  need(
    report.casesFingerprint === current.casesFingerprint,
    "Changed or missing frozen-case fingerprint",
  );
  need(Array.isArray(report.runs), "runs must be an array");
  need(
    Array.isArray(report.claimedHosts) &&
      report.claimedHosts.length > 0 &&
      report.claimedHosts.every(hasText),
    "Name at least one actually exercised host",
  );
  need(Array.isArray(report.hostEvidence), "hostEvidence must be an array");
  need(hasText(report.captureMethod), "Document the real capture method and its limitations");
};

const checkMaintainerJudgment = (judgment, need, verifyArtifact) => {
  need(
    judgment.approved === true && hasText(judgment.reviewer),
    "Maintainer promotion judgment is missing",
  );
  need(
    hasText(judgment.baselineImprovement) &&
      hasText(judgment.maintenanceOwner) &&
      hasText(judgment.limitations),
    "Document baseline improvement, ownership and qualification limits",
  );
  verifyArtifact(judgment.approvalEvidence, "Maintainer approval");
};

export const assess = function assess(report, current, read) {
  const errors = [];

  if (!isRecord(report)) {
    return { qualified: false, errors: ["Report must be an object"] };
  }

  const need = (ok, message) => requireCondition(ok, message, errors);
  checkReportHeader(report, current, need);

  if (![report.runs, report.claimedHosts, report.hostEvidence].every(Array.isArray)) {
    return { qualified: false, errors };
  }

  need(new Set(report.claimedHosts).size === report.claimedHosts.length, "Duplicate claimed host");

  const hostEvidence = report.hostEvidence.filter((item) => {
    const valid = isRecord(item);
    need(valid, "Invalid host evidence");

    return valid;
  });

  const verifyArtifact = artifactVerifier(read, need);
  const runMap = checkRuns(report, current.cases, need, verifyArtifact);

  checkHostComparisons({
    claimedHosts: report.claimedHosts,
    cases: current.cases,
    runMap,
    hostEvidence,
    need,
    verifyArtifact,
  });

  checkMaintainerJudgment(report.maintainerJudgment ?? {}, need, verifyArtifact);

  return { qualified: errors.length === 0, errors };
};

export const main = function main(args = process.argv.slice(2), root = process.cwd()) {
  if (args.length !== 1 || args[0].startsWith("-")) {
    console.error(
      "Usage: pnpm run qualify:product-planning -- <captured-run/report.json>\nNo captured evidence supplied: native-host qualification remains unproven. Public admission is a separate maintainer decision. This command never runs an agent, installs, or publishes.",
    );

    return 2;
  }

  try {
    const reportFile = path.resolve(args[0]);
    const report = JSON.parse(fs.readFileSync(reportFile, "utf-8"));
    const result = assess(report, snapshot(root), (p) => readEvidence(path.dirname(reportFile), p));
    console.log(
      JSON.stringify(
        {
          ...result,
          limitation:
            "Evidence integrity and reviewer assertions only; authenticate captures and approval provenance before promotion.",
        },
        null,
        2,
      ),
    );

    return result.qualified ? 0 : 1;
  } catch (error) {
    console.error(error.message);

    return 1;
  }
};

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  process.exitCode = main();
}

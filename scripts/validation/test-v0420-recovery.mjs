import { PRE_PUBLICATION_RECOVERY_PATHS } from "../lib/release-management.mjs";
import assert from "node:assert/strict";
import { matchesRecoveryJobs } from "../release/v0420-recovery-validation.mjs";

const v0420MainJobs = [
  "helper-contracts",
  "contracts (planning)",
  "contracts (quality)",
  "contracts (projections)",
  "contracts (catalog)",
  "contracts (tooling)",
  "product-contracts",
  "shadcn-lint-profile",
  "testing-profile",
  "archive-identity (sengi-basic-2-ubuntu-2404)",
  "archive-identity (windows-2025)",
  "jev-hook-portability (sengi-basic-2-ubuntu-2404)",
  "jev-hook-portability (windows-2025)",
  "release-subjects",
  "validate",
  "plugin-selection",
  "optional-plugin (ads)",
].map((name) => ({ name, status: "completed", conclusion: "success" }));

v0420MainJobs.push(
  { name: "archive-identity-compare", status: "completed", conclusion: "skipped" },
  ...["archive-identity", "jev-hook-portability"].map((name) => ({
    name: `${name} (macos-15)`,
    status: "completed",
    conclusion: "cancelled",
    runner_id: 0,
    steps: [],
  })),
);

assert.equal(matchesRecoveryJobs(v0420MainJobs, true), true);

assert.equal(matchesRecoveryJobs(v0420MainJobs.slice(1), true), false);

assert.equal(
  matchesRecoveryJobs(
    v0420MainJobs.map((job) => (job.name === "validate" ? { ...job, conclusion: "failure" } : job)),
    true,
  ),
  false,
);

assert.equal(
  matchesRecoveryJobs(
    v0420MainJobs.map((job) => (job.conclusion === "cancelled" ? { ...job, runner_id: 100 } : job)),
    true,
  ),
  false,
);

assert.deepEqual(
  PRE_PUBLICATION_RECOVERY_PATHS.filter((filename) => filename.startsWith("docs/adrs/0078-")),
  [],
  "The general recovery allowlist remains unchanged",
);

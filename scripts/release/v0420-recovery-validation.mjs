import { ghApiJson } from "./prepublication-recovery-github.mjs";

const REPOSITORY = "stark-ai-de/agent-skills";
const MAIN_SHA = "7f0eb45b1366ebe6626870d7e9e8fe1f46b4e802";
const PR_SHA = "61c8c7894c10ded562e3ea67fa440177b8c774d9";
const MAIN_RUN = 52_290_670_761;
const PR_RUN = 52_288_663_414;
const MACOS_ARCHIVE = "archive-identity (macos-15)";
const MACOS_HOOK = "jev-hook-portability (macos-15)";

const commonJobs = [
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
];

const expectedJobs = (main) =>
  new Map([
    ...commonJobs.map((name) => [name, "success"]),
    [MACOS_ARCHIVE, "cancelled"],
    [MACOS_HOOK, main ? "cancelled" : "success"],
    ["archive-identity-compare", "skipped"],
    ["plugin-selection", main ? "success" : "skipped"],
    main ? ["optional-plugin (ads)", "success"] : ["optional-plugin", "skipped"],
  ]);

export const matchesRecoveryJobs = (jobs, main) => {
  const expected = expectedJobs(main);

  if (jobs.length !== expected.size) {
    return false;
  }

  return jobs.every(({ name, status, conclusion, runner_id: runner, steps }) => {
    const matches = status === "completed" && expected.get(name) === conclusion;

    expected.delete(name);

    return matches && (conclusion !== "cancelled" || wasNeverAssigned({ runner, steps }));
  });
};

const wasNeverAssigned = ({ runner, steps }) => runner === 0 && steps?.length === 0;

const matchesRun = (run, { id, sha, branch, event }) =>
  [
    run.id === id,
    run.head_sha === sha,
    run.head_branch === branch,
    run.event === event,
    run.path === ".github/workflows/validate.yml",
    run.status === "completed",
    run.conclusion === "failure",
    Number.isSafeInteger(run.run_attempt),
  ].every(Boolean);

const verifiedRun = (repository, specification) => {
  const { id, main } = specification;

  const endpoint = `repos/${repository}/actions/runs/${id}`;

  const run = ghApiJson(endpoint);

  if (!matchesRun(run, specification)) {
    return false;
  }

  const jobs = ghApiJson(`${endpoint}/attempts/${run.run_attempt}/jobs?per_page=100`);

  return jobs.total_count === jobs.jobs?.length && matchesRecoveryJobs(jobs.jobs, main);
};

export const verifiedMacosRecovery = (repository, evidence) => {
  if (
    ![
      repository === REPOSITORY,
      evidence.releaseOriginSha === MAIN_SHA,
      evidence.releasePullRequest?.number === 264,
      evidence.releasePullRequest?.head?.sha === PR_SHA,
    ].every(Boolean)
  ) {
    return null;
  }

  const mainRun = { id: MAIN_RUN, sha: MAIN_SHA, branch: "main", event: "push", main: true };

  const prRun = {
    id: PR_RUN,
    sha: PR_SHA,
    branch: "release-please--branches--main--components--agent-skills",
    event: "pull_request",
    main: false,
  };

  return verifiedRun(repository, mainRun) && verifiedRun(repository, prRun) ? MAIN_RUN : null;
};

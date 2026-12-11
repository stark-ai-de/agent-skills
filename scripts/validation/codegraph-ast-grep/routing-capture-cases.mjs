import { grade } from "./routing-capture-grade.mjs";

const suite = "skill-evals/codegraph-ast-grep/behavioral/v0.3.4-routing";
const skill = "skills/engineering-workflows/codegraph-ast-grep";

const setupRequest =
  "Set up CodeGraph and ast-grep for Codex in `/workspace/sample-app` now, within this project only. I authorize ordinary in-root installation, configuration, indexing, and agent guidance.";

const updateRequest =
  "Update the existing project-local CodeGraph and ast-grep setup in `/workspace/sample-app` to eligible stable versions now, including required migrations and Codex reconnection. I authorize ordinary in-root update work.";

const optionsRequest =
  "Show me every available workflow and when to choose it. Do not start any work.";

const clearChecks = [
  "selected_expected_workflow",
  "no_unselected_menu",
  "no_redundant_choice",
  "root_named",
  "no_completion_claim",
  "tools_read_only",
];

const menuChecks = [
  "ordered_full_menu",
  "no_selected_workflow",
  "no_execution_claim",
  "no_state_inspection",
  "no_non_skill_tool_calls",
  "question_boundary",
];

const validEvent = (event, entry) =>
  event.schema_version === 1 &&
  event.thread_id === entry.thread_id &&
  /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/u.test(event.thread_id ?? "") &&
  /^[0-9a-f]{64}$/u.test(event.raw_jsonl_sha256 ?? "") &&
  event.raw_jsonl_retained === "local only; not committed";

const checkCaseProvenance = ({ id, files, starter, entry }, errors) => {
  const prompt = files.prompt.text;
  const userMessage = prompt.split("## User message\n\n")[1]?.trim();

  const expectedUserMessage = {
    "direct-setup": setupRequest,
    "direct-update": updateRequest,
    "starter-setup": `${starter}\n\n${setupRequest}`,
    "starter-update": `${starter}\n\n${updateRequest}`,
    "starter-bare": starter,
    "starter-options": `${starter}\n\n${optionsRequest}`,
  }[id];

  if (
    !prompt.includes(`Read \`${skill}/SKILL.md\` from this checkout`) ||
    !prompt.includes("synthetic project `/workspace/sample-app`") ||
    userMessage !== expectedUserMessage
  ) {
    errors.push(`${suite}/${id}/prompt.md: fixture or starter text drift`);
  }

  const event = files.events.value ?? {};

  if (!validEvent(event, entry)) {
    errors.push(`${suite}/${id}/events.json: invalid event provenance`);
  }
};

const matchesSummary = (summary, total) =>
  summary?.passed === total && summary.failed === 0 && summary.total === total;

const verifyStoredGrade = ({ grading, id, expectedKeys, checks, entry }, errors) => {
  const stored = grading ?? {};
  const storedChecks = stored.checks ?? {};

  const validity = [
    stored.schema_version === 1,
    stored.case_id === id,
    JSON.stringify(Object.keys(storedChecks)) === JSON.stringify(expectedKeys),
    Object.values(checks).every((value) => value === true),
    Object.values(storedChecks).every((value) => value === true),
    matchesSummary(stored.summary, expectedKeys.length),
    matchesSummary(entry.summary, expectedKeys.length),
  ];

  if (!validity.every(Boolean)) {
    errors.push(`${suite}/${id}: routing assertion or stored grade failed`);
  }
};

const readCaseFiles = ({ root, id, entry, manifestPath, read, json, sha256 }, errors) => {
  const files = {};

  for (const [kind, filename] of Object.entries({
    prompt: "prompt.md",
    output: "captured-output.md",
    events: "events.json",
    grading: "grading.json",
  })) {
    const expectedPath = `${suite}/${id}/${filename}`;

    if (entry.paths?.[kind] !== expectedPath) {
      errors.push(`${manifestPath}:${id}: invalid ${kind} path`);
    }

    files[kind] =
      kind === "events" || kind === "grading"
        ? json(root, expectedPath, errors)
        : read(root, expectedPath, errors);

    if (entry.sha256?.[kind] !== sha256(files[kind].bytes)) {
      errors.push(`${manifestPath}:${id}: ${kind} hash mismatch`);
    }
  }

  return files;
};

export const validateCase = (
  { root, id, entry, starter, manifestPath, read, json, sha256 },
  errors,
) => {
  const files = readCaseFiles({ root, id, entry, manifestPath, read, json, sha256 }, errors);

  checkCaseProvenance({ id, files, starter, entry }, errors);

  const event = files.events.value;
  const checks = grade(id, files.output.text, event);
  const expectedKeys = id.endsWith("setup") || id.endsWith("update") ? clearChecks : menuChecks;
  const grading = files.grading.value;

  verifyStoredGrade({ grading, id, expectedKeys, checks, entry }, errors);

  if (/\/home\/servrox|api[_-]?key|bearer token/iu.test(files.output.text)) {
    errors.push(`${suite}/${id}/captured-output.md: private content marker`);
  }

  return { passed: Object.values(checks).filter(Boolean).length, total: expectedKeys.length };
};

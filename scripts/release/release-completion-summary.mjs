import process from "node:process";

const link = function link(label, url) {
  return url ? `[${label}](${url})` : label;
};

const renderNextAction = (result, runId) => {
  if (result.status !== "success") {
    return `Correct or retry Post-release Evidence as needed, then rerun only failed jobs with \`gh run rerun ${runId || "<run-id>"} --failed\`.`;
  }

  if (result.pluginVersionChanged) {
    return `Complete the manual OpenAI checklist in ${link("the handoff issue", result.issue?.url)}.`;
  }

  return "Review this report; no OpenAI portal action is required because the plugin version is unchanged.";
};

const renderEvidence = (result, expected) => [
  `- Evidence: ${link(result.evidence?.displayTitle ?? "not successful", result.evidence?.url)}`,
  `- Release PR: ${link(`#${expected.releasePullRequest}`, result.pullRequestUrl)}`,
  `- OpenAI handoff: \`${result.handoffReason ?? expected.handoff.reason}\``,
  `- OpenAI issue: ${result.issue ? link(`#${result.issue.number}`, result.issue.url) : "none"}`,
];

const renderHashes = (hashes = {}) => [
  ...Object.entries(hashes)
    .filter(([name]) => name !== "portable.zip")
    .map(([name, sha]) => `- ${name} SHA-256: \`${sha}\``),
  `- Portable SHA-256: \`${hashes["portable.zip"] ?? "unavailable"}\``,
];

export const renderReleaseCompletionSummary = (
  result,
  expected,
  runId = process.env.GITHUB_RUN_ID,
) => {
  const succeeded = result.status === "success";

  const lines = [
    `# ${succeeded ? "✅" : "❌"} Release completion`,
    "",
    succeeded
      ? "The published GitHub Release and its post-release evidence are complete."
      : "The GitHub Release may already be published; this read-only completion check did not pass.",
    "",
    `- Result: \`${result.reason}\``,
    `- Release: ${link(expected.tag, result.releaseUrl)}`,
    `- Commit: \`${expected.releaseSha}\``,
    ...renderHashes(result.hashes ?? {}),
    ...renderEvidence(result, expected),
    `- **Next action:** ${renderNextAction(result, runId)}`,
    "",
  ];

  if (!succeeded && result.message) {
    lines.splice(4, 0, `- Detail: ${result.message}`);
  }

  return lines.join("\n");
};

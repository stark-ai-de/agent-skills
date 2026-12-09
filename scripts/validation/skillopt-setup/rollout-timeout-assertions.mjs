export const validateTimeoutOutcome = function validateTimeoutOutcome(outcome, context) {
  const { stdout, taskMarker, skillMarker, resourceMarker, fail } = context;

  if (outcome.returncode !== 124 || !outcome.timeout) {
    fail(`partial prompt echo did not exercise rollout timeout: ${stdout}`);
  }

  if (outcome.response !== "[redacted-prompt]" || outcome.stdout !== "[redacted-prompt]") {
    fail(`rollout timeout retained captured stdout: ${stdout}`);
  }

  if (!outcome.stderr.includes("[redacted-prompt]")) {
    fail(`rollout timeout omitted redaction evidence: ${stdout}`);
  }

  const serialized = JSON.stringify({
    response: outcome.response,
    stdout: outcome.stdout,
    stderr: outcome.stderr,
  });

  for (const fragment of [
    taskMarker.slice(0, 1),
    skillMarker.slice(0, 5),
    resourceMarker.slice(3, 10),
  ]) {
    if (serialized.includes(fragment)) {
      fail(`rollout timeout leaked partial prompt fragment ${JSON.stringify(fragment)}`);
    }
  }
};

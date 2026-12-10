import { setTimeout as defaultSleep } from "node:timers/promises";
import { evaluateReleaseCompletion } from "./release-completion.mjs";

export const RELEASE_COMPLETION_MAX_WAIT_MS = 10 * 60 * 1000;
export const RELEASE_COMPLETION_POLL_INTERVAL_MS = 15 * 1000;

export class ReleaseCompletionError extends Error {
  constructor(result) {
    super(result.message);
    this.name = "ReleaseCompletionError";
    this.result = result;
  }
}

const isCallable = (value) => {
  try {
    Function.prototype.toString.call(value);

    return true;
  } catch {
    return false;
  }
};

const assertPollingOptions = ({ observe, maxWaitMs, pollIntervalMs }) => {
  if (!isCallable(observe)) {
    throw new TypeError("release completion requires an observer");
  }

  if (!Number.isInteger(maxWaitMs) || maxWaitMs < 1) {
    throw new Error("release completion maxWaitMs must be a positive integer");
  }

  if (!Number.isInteger(pollIntervalMs) || pollIntervalMs < 1) {
    throw new Error("release completion pollIntervalMs must be a positive integer");
  }
};

const pollUntilComplete = async (options, startedAt) => {
  const { observe, expected, onPoll, now, maxWaitMs, pollIntervalMs, sleep } = options;
  const result = evaluateReleaseCompletion(await observe(), expected);

  onPoll(result);

  if (result.status === "success") {
    return result;
  }

  if (result.status === "failure") {
    throw new ReleaseCompletionError(result);
  }

  const elapsed = now() - startedAt;

  if (elapsed >= maxWaitMs) {
    throw new ReleaseCompletionError({
      ...result,
      status: "failure",
      reason: "post_release_evidence_timeout",
      message: `Post-release Evidence did not succeed within ${Math.ceil(maxWaitMs / 1000)} seconds`,
    });
  }

  await sleep(Math.min(pollIntervalMs, maxWaitMs - elapsed));

  return pollUntilComplete(options, startedAt);
};

export const waitForReleaseCompletion = async ({
  observe,
  expected,
  maxWaitMs = RELEASE_COMPLETION_MAX_WAIT_MS,
  pollIntervalMs = RELEASE_COMPLETION_POLL_INTERVAL_MS,
  sleep = defaultSleep,
  now = Date.now,
  onPoll = () => {
    // Poll notifications are optional for callers that only need the result.
  },
}) => {
  assertPollingOptions({ observe, maxWaitMs, pollIntervalMs });

  return await pollUntilComplete(
    { observe, expected, maxWaitMs, pollIntervalMs, sleep, now, onPoll },
    now(),
  );
};

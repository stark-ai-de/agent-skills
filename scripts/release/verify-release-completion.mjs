#!/usr/bin/env node
import { argument } from "../lib/release-cli-arguments.mjs";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";

import {
  RELEASE_COMPLETION_MAX_WAIT_MS,
  RELEASE_COMPLETION_POLL_INTERVAL_MS,
  ReleaseCompletionError,
  waitForReleaseCompletion,
} from "../lib/release-completion-polling.mjs";
import { createGithubReadTransport } from "./release-completion-github.mjs";
import { collectReleaseCompletionObservation } from "./release-completion-observation.mjs";
import { renderReleaseCompletionSummary } from "./release-completion-summary.mjs";

const integerArgument = function integerArgument(argv, name, fallback) {
  const raw = argument(argv, name);

  if (raw === null) {
    return fallback;
  }

  if (!/^\d+$/u.test(raw) || Number(raw) < 1) {
    throw new Error(`${name} must be a positive integer`);
  }

  return Number(raw);
};

const parseArgs = function parseArgs(argv) {
  const pluginVersionChanged = argument(argv, "--plugin-version-changed");

  const options = {
    repository: argument(argv, "--repository"),
    tag: argument(argv, "--tag"),
    releaseSha: argument(argv, "--release-sha"),
    releasePullRequest: argument(argv, "--release-pr"),
    handoff: {
      profileId: argument(argv, "--profile"),
      status: argument(argv, "--handoff-status"),
      reason: argument(argv, "--handoff-reason"),
      pluginVersionChanged: ["true", "false"].includes(pluginVersionChanged)
        ? pluginVersionChanged === "true"
        : null,
      issueUrl: argument(argv, "--issue-url"),
      issueState: argument(argv, "--issue-state"),
      marker: argument(argv, "--marker"),
    },
    summaryFile: argument(argv, "--summary-file") ?? process.env.GITHUB_STEP_SUMMARY ?? null,
    maxWaitMs:
      integerArgument(argv, "--max-wait-seconds", RELEASE_COMPLETION_MAX_WAIT_MS / 1000) * 1000,
    pollIntervalMs:
      integerArgument(argv, "--poll-interval-seconds", RELEASE_COMPLETION_POLL_INTERVAL_MS / 1000) *
      1000,
  };

  const required = [
    options.repository,
    options.tag,
    options.releaseSha,
    options.releasePullRequest,
    options.handoff.status,
    options.handoff.reason,
    options.handoff.marker,
  ];

  if (required.some((value) => !value) || options.handoff.pluginVersionChanged === null) {
    throw new Error(
      "Usage: verify-release-completion.mjs --repository <owner/repo> --tag <vX.Y.Z> --release-sha <sha> --release-pr <number> --handoff-status <status> --handoff-reason <reason> --plugin-version-changed <true|false> --marker <marker> [--issue-url <url>] [--issue-state <state>] [--max-wait-seconds 600] [--poll-interval-seconds 15] [--summary-file <file>]",
    );
  }

  return options;
};

const writeSummary = function writeSummary(filePath, markdown) {
  if (!filePath) {
    return;
  }

  fs.appendFileSync(path.resolve(filePath), markdown);
};

export const runCli = async (argv = process.argv.slice(2), dependencies = {}) => {
  const options = parseArgs(argv);
  const transport = dependencies.transport ?? createGithubReadTransport();

  const expected = {
    repository: options.repository,
    tag: options.tag,
    releaseSha: options.releaseSha,
    releasePullRequest: options.releasePullRequest,
    handoff: options.handoff,
  };

  try {
    const result = await waitForReleaseCompletion({
      observe: () => collectReleaseCompletionObservation(expected, transport),
      expected,
      maxWaitMs: options.maxWaitMs,
      pollIntervalMs: options.pollIntervalMs,
      sleep: dependencies.sleep,
      now: dependencies.now,
      onPoll:
        dependencies.onPoll ??
        ((current) => {
          if (current.status === "pending") {
            console.log(`Waiting: ${current.reason} (${current.message})`);
          }
        }),
    });

    writeSummary(options.summaryFile, renderReleaseCompletionSummary(result, expected));
    console.log(JSON.stringify(result, null, 2));

    return result;
  } catch (error) {
    const result =
      error instanceof ReleaseCompletionError
        ? error.result
        : {
            status: "failure",
            reason: "release_completion_observation_failed",
            message: error.message,
          };

    writeSummary(options.summaryFile, renderReleaseCompletionSummary(result, expected));
    throw new ReleaseCompletionError(result);
  }
};

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    await runCli();
  } catch (error) {
    console.error(`Release completion failed: ${error.message}`);
    process.exitCode = 1;
  }
}

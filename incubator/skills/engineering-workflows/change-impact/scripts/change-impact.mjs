#!/usr/bin/env node
import path from "node:path";
import process from "node:process";
import { collect } from "./collect.mjs";
import { requireValue } from "./input-contract.mjs";
import { localDoctorStatus } from "./doctor-status.mjs";
import { credential } from "./credentials.mjs";
import { probe, rank } from "./rank.mjs";
import { queue, report } from "./review.mjs";

export const doctor = async function doctor(live = false) {
  const auth = credential();
  const result = localDoctorStatus(auth);

  if (live && result.status === "configured") {
    result.networkAttempted = true;
    result.probe = await probe({ apiKey: auth.key });
    result.status = result.probe.status === "ready" ? "connected" : "incomplete";
    result.meaning =
      "Synthetic connection check only; project data authority and repository review remain separate.";
  }

  return result;
};

const validateNetworkFlags = function validateNetworkFlags(operation, live, maxRequests) {
  requireValue(
    operation === "rank" || (maxRequests === undefined && (operation === "doctor" || !live)),
    "Network options only apply to rank or doctor",
  );
};

const parseOperation = function parseOperation(args) {
  const [operation, ...flags] = args;
  requireValue(
    ["doctor", "collect", "rank", "queue", "report"].includes(operation),
    "Unknown operation",
  );

  let live = false;
  let maxRequests;

  for (let i = 0; i < flags.length; i += 1) {
    if (flags[i] === "--live" && !live) {
      live = true;
    } else if (flags[i] === "--max-requests" && maxRequests === undefined) {
      i += 1;
      maxRequests = Number(flags[i]);
    } else {
      throw new Error("Unknown or duplicate option");
    }
  }

  validateNetworkFlags(operation, live, maxRequests);

  return { operation, live, maxRequests };
};

const readInput = async function readInput() {
  process.stdin.setEncoding("utf-8");
  let raw = "";

  for await (const chunk of process.stdin) {
    raw += chunk;
    requireValue(Buffer.byteLength(raw) <= 16_777_216, "Input is too large");
  }

  return JSON.parse(raw);
};

const runOperation = async function runOperation(operation, { live, maxRequests }) {
  const input = await readInput();

  if (operation === "collect") {
    return collect(input);
  }

  if (operation === "queue") {
    return queue(input);
  }

  if (operation === "report") {
    return report(input);
  }

  requireValue(
    live,
    "rank requires --live and existing project authority for transmitting these excerpts",
  );

  const auth = credential();
  const result = await rank(input, { maxRequests, apiKey: auth.key ?? "" });

  if (!auth.key) {
    result.credential = { source: auth.source, reason: auth.reason };
  }

  return result;
};

export const main = async function main(args = process.argv.slice(2)) {
  if (args.length === 0 || args[0] === "--help") {
    console.log(
      "change-impact <doctor|collect|rank|queue|report> [--live] [--max-requests N]\ncollect/rank/queue/report read one JSON object from stdin. doctor requires no input.\nOnly rank --live and doctor --live send data to TypeSafe. Doctor sends fixed synthetic text only.\nCredentials: TYPESAFE_API_KEY or TYPESAFE_API_KEY_FILE (a local raw key file).\nNo repository files, configuration or Git index are modified. See references/helper-contract.md for inputs and exit codes.",
    );

    return;
  }

  const { operation, live, maxRequests } = parseOperation(args);

  const result =
    operation === "doctor"
      ? await doctor(live)
      : await runOperation(operation, { live, maxRequests });

  console.log(JSON.stringify(result, null, 2));

  if (["rank", "doctor"].includes(operation) && result.status === "incomplete") {
    process.exitCode = 2;
  }
};

const failure = function failure(error) {
  let code = "invalid-input-or-repository";

  let message =
    "Check the JSON input, repository root, scope, revision availability and helper contract.";

  if (/Snapshot or packet changed/u.test(error.message)) {
    code = "snapshot-changed";
    message =
      "Recollect the current source and repeat ranking/confirmation; the saved packet is stale.";
  } else if (/[Rr][Aa][Nn][Kk][Ii][Nn][Gg]/u.test(error.message)) {
    code = "invalid-ranking";
    message =
      "Use the intact ranking from this exact packet; missing, altered or inconsistent results cannot be reused.";
  } else if (/Contract evidence is absent/u.test(error.message)) {
    code = "source-evidence-missing";
    message =
      "Inspect the exact before/after source and collection omissions; correct scope or evidence quotes.";
  } else if (/requires --live/u.test(error.message)) {
    code = "live-opt-in-required";
    message = "Use rank --live only within existing authority to send the chosen excerpts.";
  } else if (
    [
      "Unknown operation",
      "Unknown or duplicate option",
      "Network options only apply to rank or doctor",
    ].includes(error.message)
  ) {
    code = "invalid-option";
    message = "Run --help for supported operations and options.";
  }

  return { status: "incomplete", error: { code, message } };
};

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) {
  try {
    await main();
  } catch (error) {
    console.error(JSON.stringify(failure(error)));
    process.exitCode = 2;
  }
}

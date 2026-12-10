import os from "node:os";
import path from "node:path";
import { usage } from "./scan-reporting.mjs";

const fail = function fail(message) {
  console.error(`Error: ${message}`);
  process.exit(2);
};

const DEFAULT_MAX_FINDINGS = 100;

const createHandlers = (options, parseCount) =>
  new Map([
    [
      "--codex-home",
      [
        "a path",
        (value) => {
          options.codexHome = value;
        },
      ],
    ],
    [
      "--json",
      [
        null,
        () => {
          options.format = "json";
        },
      ],
    ],
    [
      "--include-generated-evidence",
      [
        null,
        () => {
          options.includeGeneratedEvidence = true;
        },
      ],
    ],
    ["--max-findings", ["a positive integer", parseCount]],
  ]);

export const parseArgs = function parseArgs() {
  const options = {
    codexHome: process.env.CODEX_HOME || path.join(os.homedir(), ".codex"),
    format: "text",
    includeGeneratedEvidence: false,
    maxFindings: DEFAULT_MAX_FINDINGS,
  };

  const parseCount = (value) => {
    const count = Number(/^[+-]?[0-9]+/u.exec(value.trimStart())?.[0]);

    if (!Number.isSafeInteger(count) || count < 1) {
      fail("--max-findings requires a positive integer.");
    }

    options.maxFindings = count;
  };

  const handlers = createHandlers(options, parseCount);

  const args = process.argv.slice(2).values();

  for (const arg of args) {
    if (["-h", "--help"].includes(arg)) {
      usage();
      process.exit(0);
    }

    const handler = handlers.get(arg);

    if (!handler) {
      fail(`unknown argument: ${arg}`);
    }

    const [expected, apply] = handler;
    const value = expected && args.next().value;

    if (expected && !value) {
      fail(`${arg} requires ${expected}.`);
    }

    apply(value);
  }

  return options;
};

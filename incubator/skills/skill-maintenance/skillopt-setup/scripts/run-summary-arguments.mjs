import { readOptions } from "./skillopt-cli-options.mjs";

const usage = `Usage: node summarize-skillopt-run.mjs --skill <skill> --run <run-dir> [options]

Options:
  --terminal
  --compact
  --write
  --date <yyyy-mm-dd>
  --json
  --help`;

const flags = new Map([
  ["--write", ["write", true]],
  ["--json", ["json", true]],
  ["--terminal", ["terminal", true]],
  ["--compact", ["terminal", true]],
]);

const values = new Map([
  ["--skill", "skill"],
  ["--run", "run"],
  ["--date", "date"],
]);

export const fail = function fail(message) {
  console.error(message);
  process.exit(2);
};

export const parseSummaryArgs = function parseSummaryArgs(argv) {
  const args = {
    write: false,
    json: false,
    terminal: false,
    date: new Date().toISOString().slice(0, 10),
  };

  readOptions(args, argv, { flags, values, usage });

  for (const name of ["skill", "run"]) {
    if (!args[name]) {
      fail(`--${name} is required`);
    }
  }

  return args;
};

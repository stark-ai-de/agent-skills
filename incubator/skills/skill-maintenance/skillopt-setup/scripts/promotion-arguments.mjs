const usage = `Usage: node apply-skillopt-best.mjs --skill <skill> --best <best_skill.md> [options]

Options:
  --dry-run
  --approved
  --version <x.y.z>
  --summary
  --json
  --help`;

const flags = new Map([
  ["--approved", { approved: true, dryRun: false }],
  ["--dry-run", { dryRun: true }],
  ["--json", { json: true }],
  ["--summary", { summary: true }],
  ["--compact", { summary: true }],
]);

const values = new Map([
  ["--skill", "skill"],
  ["--best", "best"],
  ["--version", "version"],
]);

export const fail = function fail(message) {
  console.error(message);
  process.exit(2);
};

const readOption = function readOption(args, option, tokens) {
  if (option === "--help" || option === "-h") {
    console.log(usage);
    process.exit(0);
  }

  const flag = flags.get(option);

  if (flag) {
    Object.assign(args, flag);

    return;
  }

  const key = values.get(option);

  if (!key) {
    fail(`Unknown argument: ${option}`);
  }

  args[key] = tokens.next().value;
};

export const parseArgs = function parseArgs(argv) {
  const args = { approved: false, dryRun: true, json: false, summary: false };
  const tokens = argv.values();

  for (const token of tokens) {
    readOption(args, token, tokens);
  }

  for (const field of ["skill", "best"]) {
    if (!args[field]) {
      fail(`--${field} is required`);
    }
  }

  return args;
};

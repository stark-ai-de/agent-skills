const printUsage = function printUsage() {
  console.log(`Usage: node prepare-skillopt-split.mjs --skill <skill> [options]

Options:
  --seed <uint32>
  --train <positive-ratio>
  --val <positive-ratio>
  --test <positive-ratio>
  --json
  --help`);
};

export const fail = function fail(message) {
  console.error(message);
  process.exit(2);
};

const ratios = new Map([
  ["--train", "train"],
  ["--val", "val"],
  ["--test", "test"],
]);

const readNumber = function readNumber(option, raw) {
  if (raw === undefined || !raw.trim() || raw.startsWith("--")) {
    fail(`${option} requires a number`);
  }

  const value = Number(raw);

  if (!Number.isFinite(value)) {
    fail(`${option} must be a finite number`);
  }

  return value;
};

const readSkill = function readSkill(value) {
  if (!value || value.startsWith("--")) {
    fail("--skill requires a value");
  }

  return value;
};

const validateSeed = function validateSeed(seed) {
  if (!Number.isSafeInteger(seed) || seed < 0 || seed > 0xff_ff_ff_ff) {
    fail("--seed must be an integer between 0 and 4294967295");
  }
};

const normalizeRatios = function normalizeRatios(args) {
  if ([args.train, args.val, args.test].some((ratio) => !(ratio > 0))) {
    fail("Split ratios must each be positive numbers");
  }

  const total = args.train + args.val + args.test;

  if (!Number.isFinite(total)) {
    fail("Split ratio total must be finite");
  }

  return { ...args, train: args.train / total, val: args.val / total, test: args.test / total };
};

const readOption = function readOption(args, option, argv) {
  if (option === "--help" || option === "-h") {
    printUsage();
    process.exit(0);
  }

  if (option === "--json") {
    args.json = true;

    return;
  }

  if (option === "--skill") {
    args.skill = readSkill(argv.next().value);

    return;
  }

  const key = option === "--seed" ? "seed" : ratios.get(option);

  if (!key) {
    fail(`Unknown argument: ${option}`);
  }

  args[key] = readNumber(option, argv.next().value);
};

export const parseSplitArgs = function parseSplitArgs(argv) {
  const args = { seed: 42, train: 0.6, val: 0.2, test: 0.2, json: false };
  const options = argv.values();

  for (const option of options) {
    readOption(args, option, options);
  }

  if (!args.skill) {
    fail("--skill is required");
  }

  validateSeed(args.seed);

  return normalizeRatios(args);
};

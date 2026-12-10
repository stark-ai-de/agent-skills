import { fail } from "./backup-cli-support.mjs";

const parseLimit = function parseLimit(value) {
  const match = /^[+-]?[0-9]+/u.exec(value.trimStart());
  const limit = Number(match?.[0]);

  if (!Number.isSafeInteger(limit) || limit < 1) {
    fail("--max-findings requires a positive integer.");
  }

  return limit;
};

const storeValue = function storeValue(options, key, value) {
  if (Array.isArray(options[key])) {
    options[key].push(value);
  } else {
    options[key] = key === "maxFindings" ? parseLimit(value) : value;
  }
};

const readOption = function readOption(
  options,
  arg,
  value,
  { usage, values, flags, suppliedOptions },
) {
  if (arg === "-h" || arg === "--help") {
    usage();
    process.exit(0);
  }

  const flag = flags.get(arg);

  if (flag) {
    const [key, selected] = flag;
    options[key] = selected;

    return 0;
  }

  const option = values.get(arg);

  if (!option) {
    fail(`unknown argument: ${arg}`);
  }

  const [key, expected = "a path"] = option;

  if (!value) {
    fail(`${arg} requires ${expected}.`);
  }

  storeValue(options, key, value);
  suppliedOptions.add(arg);

  return 1;
};

export const parseCliOptions = function parseCliOptions(
  {
    defaults,
    values,
    flags = new Map([["--json", ["format", "json"]]]),
    usage,
    suppliedOptions = new Set(),
  },
  args = process.argv.slice(2),
) {
  const options = { ...defaults };

  for (let index = 0; index < args.length; index += 1) {
    index += readOption(options, args[index], args[index + 1], {
      usage,
      values,
      flags,
      suppliedOptions,
    });
  }

  return options;
};

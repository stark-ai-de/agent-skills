import path from "node:path";

const takeValue = function takeValue(argv, index, option) {
  const value = argv[index + 1];

  if (!value || value.startsWith("--")) {
    throw new Error(`${option} requires a value`);
  }

  return value;
};

const valueOptions = new Map([
  ["--type", { key: "type", read: (value) => value }],
  ["--index", { key: "index", read: (value) => path.resolve(value) }],
  [
    "--limit",
    {
      key: "limit",
      read: (value) => Number(/^\s*(?<decimal>[+-]?[0-9]+)/u.exec(value)?.groups.decimal),
    },
  ],
]);

const switches = new Map([
  ["--help", "help"],
  ["-h", "help"],
  ["--json", "json"],
]);

const validateArgs = function validateArgs(args) {
  if (args.type && !["vertex", "edge"].includes(args.type)) {
    throw new Error("--type must be vertex or edge");
  }

  if (!Number.isInteger(args.limit) || args.limit < 1 || args.limit > 100) {
    throw new Error("--limit must be an integer from 1 to 100");
  }
};

export const parseArgs = function parseArgs(argv) {
  const args = { terms: [], type: null, limit: 10, index: null, json: false };

  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    const valueOption = valueOptions.get(token);
    const flag = switches.get(token);

    if (valueOption) {
      args[valueOption.key] = valueOption.read(takeValue(argv, index, token));
      index += 1;
    } else if (flag) {
      args[flag] = true;
    } else if (token.startsWith("--")) {
      throw new Error(`Unknown option: ${token}`);
    } else {
      args.terms.push(token);
    }
  }

  validateArgs(args);

  return args;
};

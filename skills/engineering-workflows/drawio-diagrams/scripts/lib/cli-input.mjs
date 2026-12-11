import path from "node:path";

export const inputFileArgument = (usage) => {
  const [input] = process.argv.slice(2);

  if (!input || input === "--help" || input === "-h") {
    console.error(usage());
    process.exit(input ? 0 : 2);
  }

  return path.resolve(input);
};

export const parseToolArguments = (argv, { initial, options, inputs, fail }) => {
  const parsed = { help: false, ...initial };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];

    if (["--help", "-h"].includes(arg)) {
      return { ...parsed, help: true };
    }

    if (Object.hasOwn(options, arg)) {
      const { key, parse } = options[arg];
      index += 1;
      parsed[key] = parse(argv[index]);

      continue;
    }

    if (arg.startsWith("-")) {
      fail(`Unknown argument: ${arg}`);
    }

    const input = inputs.find((key) => !parsed[key]);

    if (!input) {
      fail(`Unexpected extra input: ${arg}`);
    }

    parsed[input] = arg;
  }

  return parsed;
};

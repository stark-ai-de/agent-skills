export const fail = (message) => {
  console.error(message);
  process.exit(2);
};

const optionName = (name) =>
  `--${name.replaceAll(/[A-Z]/gu, (letter) => `-${letter.toLowerCase()}`)}`;

export const valueOptions = (...names) =>
  Object.fromEntries(
    names.map((name) => [optionName(name), { read: (value) => ({ [name]: value }) }]),
  );

export const booleanOptions = (...names) =>
  Object.fromEntries(names.map((name) => [optionName(name), { [name]: true }]));

export const parseOptions = (argv, defaults, options, printHelp) => {
  const args = { ...defaults };

  for (let index = 0; index < argv.length; index += 1) {
    const option = argv[index];

    if (option === "--help" || option === "-h") {
      printHelp();
      process.exit(0);
    }

    const action = options[option];

    if (!Object.hasOwn(options, option)) {
      fail(`Unknown argument: ${option}`);
    }

    if (action.read) {
      index += 1;
      Object.assign(args, action.read(argv[index], option));
    } else {
      Object.assign(args, action);
    }
  }

  return args;
};

export const requireOptions = (args, names) => {
  for (const name of names) {
    if (!args[name]) {
      fail(`${optionName(name)} is required`);
    }
  }
};

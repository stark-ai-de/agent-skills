export const argument = (argv, name, fallback = null) => {
  const index = argv.indexOf(name);

  if (index === -1) {
    return fallback;
  }

  const value = argv[index + 1];

  return value && !value.startsWith("--") ? value : null;
};

export const rawArgument = (argv, name, fallback) => {
  const index = argv.indexOf(name);

  return index === -1 ? fallback : argv[index + 1];
};

export const namedArguments = (argv, names, defaults = {}) => {
  const result = { ...defaults };

  for (let index = 0; index < argv.length; index += 2) {
    const option = argv[index];
    const name = names[option];

    if (!Object.hasOwn(names, option)) {
      throw new Error(`Unknown argument: ${option}`);
    }

    result[name] = argv[index + 1];
  }

  return result;
};

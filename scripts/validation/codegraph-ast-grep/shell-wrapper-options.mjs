const privilegeOptions = new Set([
  "-C",
  "--close-from",
  "-D",
  "--chdir",
  "-g",
  "--group",
  "-h",
  "--host",
  "-p",
  "--prompt",
  "-r",
  "--role",
  "-R",
  "--chroot",
  "-T",
  "--command-timeout",
  "-t",
  "--type",
  "-u",
  "--user",
  "--config",
]);

const valueOptions = new Map([
  ["sudo", privilegeOptions],
  ["doas", privilegeOptions],
  ["exec", new Set(["-a"])],
  ["time", new Set(["-f", "--format", "-o", "--output"])],
  ["nice", new Set(["-n", "--adjustment"])],
  ["stdbuf", new Set(["-i", "--input", "-o", "--output", "-e", "--error"])],
  ["timeout", new Set(["-k", "--kill-after", "-s", "--signal"])],
]);

const envOptionsWithValues = new Set(["-C", "--chdir", "-u", "--unset"]);

export const optionHasInlineValue = (token) => token.includes("=") || /^-[A-Za-z].+/u.test(token);

export const readWrapperOptions = (tokens, start, wrapper) => {
  const withValue = valueOptions.get(wrapper);
  let index = start;

  while (tokens[index]?.startsWith("-")) {
    const option = tokens[index];
    index += 1;

    if (withValue.has(option) && !optionHasInlineValue(option)) {
      index += 1;
    }

    if (option === "--") {
      break;
    }
  }

  return wrapper === "timeout" && index < tokens.length ? index + 1 : index;
};

const readEnvOption = (tokens, index) => {
  const option = tokens[index];

  if (option === "-S" || option === "--split-string") {
    return { next: index + 2, splitString: tokens[index + 1] ?? "" };
  }

  if (/^-S.+/u.test(option)) {
    return { next: index + 1, splitString: option.slice(2) };
  }

  if (option.startsWith("--split-string=")) {
    return { next: index + 1, splitString: option.slice("--split-string=".length) };
  }

  const width = envOptionsWithValues.has(option) && !optionHasInlineValue(option) ? 2 : 1;

  return { next: index + width };
};

export const readEnvOptions = (tokens, start) => {
  let index = start;
  let splitString = "";

  while (tokens[index]?.startsWith("-")) {
    const option = tokens[index];
    const parsed = readEnvOption(tokens, index);
    splitString = parsed.splitString ?? splitString;
    index = parsed.next;

    if (option === "--") {
      break;
    }
  }

  return { index, splitString };
};

import { shellCommandSegments, shellTokens } from "./shell-command-tokens.mjs";
import { readEnvOptions, readWrapperOptions } from "./shell-wrapper-options.mjs";

const wrappers = new Set([
  "sudo",
  "doas",
  "env",
  "command",
  "exec",
  "time",
  "nohup",
  "nice",
  "stdbuf",
  "timeout",
]);

const shellGrouping = new Set(["{", "(", "!"]);
const commandSwitches = new Set(["-p", "--"]);

export const commandBasename = (token) => {
  const basename = token.replaceAll("\\", "/").split("/").at(-1).toLowerCase();

  return /^(?:curl|wget|pwsh|powershell|sh|bash|zsh|dash|ksh)\.exe$/u.test(basename)
    ? basename.slice(0, -4)
    : basename;
};

const skipPrefix = (tokens, start) => {
  let index = start;

  while (index < tokens.length) {
    const token = tokens[index];

    if (shellGrouping.has(token) || /^[A-Za-z_][A-Za-z0-9_]*=.*/u.test(token)) {
      index += 1;

      continue;
    }

    const redirection = /^(?:\d*)?(?:&>>?|>>?|<<?|<>|>&|<&)(?<target>.*)$/u.exec(token);

    if (!redirection) {
      break;
    }

    index += 1;

    if (!redirection.groups.target && index < tokens.length) {
      index += 1;
    }
  }

  return index;
};

const readBusybox = (tokens, start) => {
  let index = start;

  while (tokens[index]?.startsWith("-")) {
    index += 1;
  }

  return index < tokens.length ? commandBasename(tokens[index]) : "";
};

const readCommandOptions = (tokens, start) => {
  if (tokens.slice(start).some((token) => token === "-v" || token === "-V")) {
    return -1;
  }

  let index = start;

  while (commandSwitches.has(tokens[index])) {
    index += 1;
  }

  return index;
};

const stepWrapper = (tokens, start, wrapper) => {
  if (wrapper === "command") {
    return { index: readCommandOptions(tokens, start) };
  }

  if (wrapper === "env") {
    return readEnvOptions(tokens, start);
  }

  if (wrapper === "nohup") {
    return { index: tokens[start] === "--" ? start + 1 : start };
  }

  return { index: readWrapperOptions(tokens, start, wrapper) };
};

export const unwrapShellCommand = (tokens) => {
  let index = skipPrefix(tokens, 0);

  while (index < tokens.length) {
    const wrapper = commandBasename(tokens[index]);

    if (wrapper === "busybox") {
      return readBusybox(tokens, index + 1);
    }

    if (!wrappers.has(wrapper)) {
      return wrapper;
    }

    const next = stepWrapper(tokens, index + 1, wrapper);

    if (next.index === -1) {
      return "";
    }

    if (next.splitString) {
      return unwrapShellCommand(shellTokens(next.splitString));
    }

    index = skipPrefix(tokens, next.index);
  }

  return "";
};

export const stageCommandCandidates = (stage, position) => {
  const tokens = shellTokens(stage);

  const commands = shellCommandSegments(stage)
    .map(unwrapShellCommand)
    .filter((command) => command && command !== "}" && command !== ")");

  const opening = tokens.find((token) => token !== "&");

  const grouped =
    (opening === "{" && tokens.includes("}")) || (opening === "(" && tokens.includes(")"));

  if (grouped || commands.length === 0) {
    return commands;
  }

  return [position === "source" ? commands.at(-1) : commands[0]];
};

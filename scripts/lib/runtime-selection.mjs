// Package scripts use a small, static shell grammar. Tokenize quoted and escaped
// segments before interpreting unquoted separators.
const shellTokens =
  /(?<escape>\\[^])|(?<single>'[^']*')|(?<double>"(?:\\[^]|[^"\\])*")|(?<separator>[;|&\n])|(?<space>\s)|(?<bare>[^\s;|&'"\\$`()<>]+)|(?<invalid>[^])/gu;

const decodedToken = ({ escape, single, double, bare, invalid }) => {
  if (invalid) {
    const errors = {
      "\\": "unfinished shell escape",
      "'": "unfinished shell quote",
      '"': "unfinished shell quote",
    };

    throw new Error(
      errors[invalid] ?? "unsupported shell syntax has no statically selected runtime",
    );
  }

  if (double !== undefined) {
    return double.slice(1, -1).replaceAll(/\\(?<escaped>[^])|(?<dynamic>[$`])/gu, (_, escaped) => {
      if (escaped === undefined) {
        throw new Error("dynamic shell expansion has no statically selected runtime");
      }

      return escaped;
    });
  }

  return (escape ?? single?.slice(0, -1))?.slice(1) ?? bare;
};

const shellCommands = (expression) => {
  const commands = [];
  let words = [];
  let word;

  const finish = (separator) => {
    if (word !== undefined) {
      words.push(word);
      word = undefined;
    }

    if (separator && words.length) {
      commands.push(words);
      words = [];
    }
  };

  for (const { groups } of expression.matchAll(shellTokens)) {
    if (groups.separator || groups.space) {
      finish(groups.separator);
    } else {
      word = `${word ?? ""}${decodedToken(groups)}`;
    }
  }

  finish(true);

  if (!commands.length) {
    throw new Error("empty shell expression");
  }

  return commands;
};

const runtimeByExecutable = new Map([
  ["bun", (option, argument) => option === "--bun" && argument && "bun"],
  ["node", (option) => option && "node"],
  [
    "python3",
    (...args) =>
      ["-B", "-m", "unittest"].every((expected, index) => args[index] === expected) && "python3",
  ],
  ["oxfmt", () => "native"],
  ["oxlint", () => "native"],
]);

const commandRuntimes = (words, scripts) => {
  const firstCommand = words.findIndex((word) => !/^[A-Za-z_][A-Za-z0-9_]*=/u.test(word));
  const command = firstCommand === -1 ? [] : words.slice(firstCommand);
  const [executable, option] = command;

  if (executable === "bun") {
    const bunArguments = command.slice(option === "--bun" ? 2 : 1);

    if (bunArguments[0] === "exec") {
      if (bunArguments.length !== 2) {
        throw new Error("bun exec requires one static expression");
      }

      return ["bun", ...packageCommandRuntimes(bunArguments[1], scripts)];
    }
  }

  return directCommandRuntimes(command, scripts);
};

const directCommandRuntimes = (command, scripts) => {
  const [executable, option, argument] = command;
  const runtime = runtimeByExecutable.get(executable)?.(...command.slice(1));

  if (runtime) {
    return [runtime];
  }

  // Referenced scripts are discovered separately under their owning boundary.
  if (executable === "pnpm" && option === "run" && Object.hasOwn(scripts, argument)) {
    return [];
  }

  throw new Error(`unclassified runtime command: ${command.join(" ")}`);
};

export const packageCommandRuntimes = (expression, scripts) => [
  ...new Set(shellCommands(expression).flatMap((words) => commandRuntimes(words, scripts))),
];

export const runtimeAlignmentErrors = function runtimeAlignmentErrors(boundaries, occurrences) {
  const owners = new Map();

  for (const boundary of boundaries) {
    for (const surface of boundary.surfaces ?? []) {
      owners.set(surface, boundary);
    }
  }

  return occurrences.flatMap(({ source, surface, runtime }) => {
    const owner = owners.get(surface);

    if (!owner) {
      return [`${source}: no matrix owner for ${surface}`];
    }

    if (!runtime || runtime !== owner.winner) {
      return [
        `${source}: selected runtime ${runtime ?? "unknown"} disagrees with ${owner.id} winner ${owner.winner}`,
      ];
    }

    return [];
  });
};

export const normalRootCommands = (rootScripts, occurrences) =>
  Object.entries(rootScripts).filter(([name, command]) => {
    if (
      /^(?:code-quality|depcruise)\s/u.test(command) ||
      ["quality:baseline:history", "quality:lint:types", "validate:quality"].includes(name)
    ) {
      const runtimes = /^(?:code-quality|depcruise)\s/u.test(command)
        ? ["node"]
        : packageCommandRuntimes(command, rootScripts);

      for (const runtime of runtimes) {
        occurrences.push({
          source: `package.json#scripts.${name}`,
          surface: "package:root:shared-quality",
          runtime,
        });
      }

      return false;
    }

    return true;
  });

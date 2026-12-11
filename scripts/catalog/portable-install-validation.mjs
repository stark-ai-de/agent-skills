const readOperands = function readOperands(words, start, allowedValues) {
  const values = [];
  let index = start;

  while (index < words.length && !words[index].startsWith("-")) {
    if (!allowedValues.has(words[index])) {
      return;
    }

    values.push(words[index]);
    index += 1;
  }

  return values.length ? { values, index } : undefined;
};

const parseInstallCommandOptions = function parseInstallCommandOptions(words, publicSkillNames) {
  const booleanFlags = new Set(["--copy", "--global", "--yes", "-g", "-y"]);
  const knownHosts = new Set(["claude-code", "codex", "cursor"]);

  const options = new Map([
    ["--skill", { field: "skills", values: publicSkillNames }],
    ["--agent", { field: "hosts", values: knownHosts }],
    ["-a", { field: "hosts", values: knownHosts }],
  ]);

  const parsed = { hosts: [], skills: [] };

  for (let index = 4; index < words.length;) {
    const flag = words[index];

    if (booleanFlags.has(flag)) {
      index += 1;
      continue;
    }

    const option = options.get(flag);

    if (!option) {
      return;
    }

    const operands = readOperands(words, index + 1, option.values);

    if (!operands) {
      return;
    }

    parsed[option.field].push(...operands.values);
    ({ index } = operands);
  }

  return parsed;
};

export const validatePortableInstallSets = function validatePortableInstallSets(
  text,
  rel,
  context,
) {
  const { errors, portableSkillNames, publicSkillNames } = context;

  const commands = text
    .split("\n")
    .map((line) =>
      line
        .replace(/\s+#.*$/u, "")
        .trim()
        .split(/\s+/u),
    )
    .filter(
      (words) =>
        words[0] === "npx" &&
        /^skills(?:@latest)?$/u.test(words[1]) &&
        words[2] === "add" &&
        words[3] === "stark-ai-de/agent-skills" &&
        words.includes("--skill"),
    );

  for (const host of ["codex", "cursor", "claude-code"]) {
    const hasCompleteSet = commands.some((words) => {
      const parsed = parseInstallCommandOptions(words, publicSkillNames);

      return parsed?.hosts.includes(host)
        ? portableSkillNames.every((name) => parsed.skills.includes(name))
        : false;
    });

    if (!hasCompleteSet) {
      errors.push(
        `${rel}: ${host} install set must include one command with every portable skill as a --skill operand: ${portableSkillNames.join(", ")}`,
      );
    }
  }
};

import type { AgentId, FormattingOptions } from "./install/target-types.js";

type Strategy = "auto" | "renderer" | "prompt";

type FlagHandler = () => void;

export interface Parsed {
  command: string | null;
  json: boolean;
  dryRun: boolean;
  input?: string;
  agent?: string;
  scope?: string;
  configRoot?: string;
  strategy?: Strategy;
  options: Partial<FormattingOptions>;
}

export const localAgents = new Map<string, AgentId>([
  ["pi", "pi"],
  ["codex", "codex"],
  ["claude-code", "claude-code"],
  ["opencode", "opencode"],
]);

const strategies = new Map<string, Strategy>([
  ["auto", "auto"],
  ["renderer", "renderer"],
  ["prompt", "prompt"],
]);

const requiredValue = (argv: string[], flag: string): string => {
  const value = argv.shift();

  if (value === undefined || value === "" || value.startsWith("--")) {
    throw new Error(`${flag} requires a value`);
  }

  return value;
};

const ratioValue = (argv: string[]): number => {
  const value = Number(argv.shift());

  if (!Number.isFinite(value) || value < 0.1 || value > 0.9) {
    throw new Error("--prefix-ratio must be between 0.1 and 0.9");
  }

  return value;
};

const wordLengthValue = (argv: string[]): number => {
  const value = Number(argv.shift());

  if (!Number.isSafeInteger(value) || value < 2) {
    throw new Error("--min-word-length must be an integer of at least 2");
  }

  return value;
};

const targetHandlers = (argv: string[], parsed: Parsed): [string, FlagHandler][] => [
  [
    "--agent",
    () => {
      parsed.agent = requiredValue(argv, "--agent");
    },
  ],
  [
    "--scope",
    () => {
      parsed.scope = requiredValue(argv, "--scope");
    },
  ],
  [
    "--config-root",
    () => {
      parsed.configRoot = requiredValue(argv, "--config-root");
    },
  ],
];

const optionHandlers = (argv: string[], parsed: Parsed): [string, FlagHandler][] => [
  [
    "--strategy",
    () => {
      const value = strategies.get(requiredValue(argv, "--strategy"));

      if (!value) {
        throw new Error("--strategy must be auto, renderer, or prompt");
      }

      parsed.strategy = value;
    },
  ],
  [
    "--prefix-ratio",
    () => {
      parsed.options.prefixRatio = ratioValue(argv);
    },
  ],
  [
    "--min-word-length",
    () => {
      parsed.options.minWordLength = wordLengthValue(argv);
    },
  ],
];

const flagHandlers = (argv: string[], parsed: Parsed): Map<string, FlagHandler> =>
  new Map<string, FlagHandler>([
    [
      "--json",
      () => {
        parsed.json = true;
      },
    ],
    [
      "--dry-run",
      () => {
        parsed.dryRun = true;
      },
    ],
    ...targetHandlers(argv, parsed),
    ...optionHandlers(argv, parsed),
  ]);

const parseFlag = (parsed: Parsed, handlers: Map<string, FlagHandler>, flag: string): void => {
  if (parsed.command === "format" && (flag === "-" || !flag.startsWith("-"))) {
    if (parsed.input !== undefined) {
      throw new Error(`Unexpected positional argument: ${flag}`);
    }

    parsed.input = flag;

    return;
  }

  const handler = handlers.get(flag);

  if (!handler) {
    throw new Error(`Unrecognized or repeated argument: ${flag}`);
  }

  handler();
  handlers.delete(flag);
};

export const parseArguments = (input: readonly string[]): Parsed => {
  const argv = [...input];

  const parsed: Parsed = { command: argv.shift() ?? null, json: false, dryRun: false, options: {} };

  if ((parsed.command === "--version" || parsed.command === "version") && argv.length > 0) {
    throw new Error("The version command does not accept additional arguments.");
  }

  const handlers = flagHandlers(argv, parsed);

  for (let flag = argv.shift(); flag !== undefined && flag !== ""; flag = argv.shift()) {
    parseFlag(parsed, handlers, flag);
  }

  return parsed;
};

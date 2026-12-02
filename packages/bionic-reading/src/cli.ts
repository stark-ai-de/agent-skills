#!/usr/bin/env node
import { createFallbackPrompt, DEFAULT_FORMATTING_OPTIONS } from "./prompt.js";
import { applyInstallation, inspectInstallation, planInstallation } from "./install/installer.js";
import type {
  AgentId,
  FormattingOptions,
  OperationReceipt,
  PlanRequest,
  Workflow,
} from "./install/types.js";
import { resolveTarget } from "./hosts/resolve.js";
import { RUNTIME_VERSION } from "./install/state.js";

interface Parsed {
  command: string | null;
  json: boolean;
  dryRun: boolean;
  agent?: AgentId;
  scope?: string;
  configRoot?: string;
  strategy?: "auto" | "renderer" | "prompt";
  options: Partial<FormattingOptions>;
}
const agents = new Set(["pi", "codex", "claude-code", "opencode"]);
function parse(argv: string[]): Parsed {
  const parsed: Parsed = { command: argv.shift() ?? null, json: false, dryRun: false, options: {} };
  while (argv.length) {
    const flag = argv.shift()!;
    if (flag === "--json") parsed.json = true;
    else if (flag === "--dry-run") parsed.dryRun = true;
    else if (flag === "--agent") {
      const value = argv.shift();
      if (!value || !agents.has(value))
        throw new Error("--agent must be pi, codex, claude-code, or opencode");
      parsed.agent = value as AgentId;
    } else if (flag === "--scope") {
      const value = argv.shift();
      if (!value) throw new Error("--scope requires a value");
      parsed.scope = value;
    } else if (flag === "--config-root") {
      const value = argv.shift();
      if (!value) throw new Error("--config-root requires a value");
      parsed.configRoot = value;
    } else if (flag === "--strategy") {
      const value = argv.shift();
      if (!value || !["auto", "renderer", "prompt"].includes(value))
        throw new Error("--strategy must be auto, renderer, or prompt");
      parsed.strategy = value as "auto" | "renderer" | "prompt";
    } else if (flag === "--prefix-ratio") {
      const value = Number(argv.shift());
      if (!Number.isFinite(value) || value < 0.1 || value > 0.9)
        throw new Error("--prefix-ratio must be between 0.1 and 0.9");
      parsed.options.prefixRatio = value;
    } else if (flag === "--min-word-length") {
      const value = Number(argv.shift());
      if (!Number.isSafeInteger(value) || value < 2)
        throw new Error("--min-word-length must be an integer of at least 2");
      parsed.options.minWordLength = value;
    } else throw new Error(`Unknown argument: ${flag}`);
  }
  return parsed;
}
function print(result: unknown, json: boolean): void {
  process.stdout.write(json ? `${JSON.stringify(result)}\n` : `${human(result)}\n`);
}
function human(value: unknown): string {
  if (typeof value !== "object" || !value) return String(value);
  const result = value as {
    status?: string;
    operation?: string;
    prompt?: string;
    nextActions?: string[];
  };
  return (
    result.prompt ??
    `${result.operation ?? "bionic-reading"}: ${result.status ?? "complete"}${result.nextActions?.length ? `\nNext: ${result.nextActions.join(" ")}` : ""}`
  );
}
function inputError(command: string | null, message: string): object {
  return {
    schemaVersion: 1,
    operation: command,
    status: "invalid-input",
    message,
    nextActions: [
      "Run bionic-reading with setup, update, doctor, uninstall, or prompt and supported options.",
    ],
  };
}
function exitFor(receipt: OperationReceipt): number {
  if (["conflict"].includes(receipt.status)) return 4;
  if (["failed", "partial"].includes(receipt.status)) return 5;
  if (
    ["manual-required"].includes(receipt.status) ||
    (receipt.status === "not-installed" && receipt.operation === "update")
  )
    return 3;
  return 0;
}

export async function runCli(argv = process.argv.slice(2)): Promise<number> {
  let parsed: Parsed;
  try {
    parsed = parse([...argv]);
  } catch (error) {
    const json = argv.includes("--json");
    print(
      inputError(argv[0] ?? null, error instanceof Error ? error.message : String(error)),
      json,
    );
    return 2;
  }
  if (parsed.command === "--version" || parsed.command === "version") {
    process.stdout.write(`${RUNTIME_VERSION}\n`);
    return 0;
  }
  if (parsed.command === "prompt") {
    if (parsed.agent || parsed.scope || parsed.configRoot || parsed.strategy || parsed.dryRun) {
      print(inputError("prompt", "prompt accepts only formatting options and --json"), parsed.json);
      return 2;
    }
    const options = { ...DEFAULT_FORMATTING_OPTIONS, ...parsed.options };
    const result = {
      schemaVersion: 1,
      operation: "prompt",
      prompt: createFallbackPrompt(options),
      options,
    };
    print(result, parsed.json);
    return 0;
  }
  if (!parsed.command || !["setup", "update", "doctor", "uninstall"].includes(parsed.command)) {
    print(inputError(parsed.command, "A supported command is required"), parsed.json);
    return 2;
  }
  if (!parsed.agent) {
    print(
      {
        schemaVersion: 1,
        operation: parsed.command,
        target: null,
        requestedAgent: null,
        status: "target-required",
        strategy: "manual",
        changedPaths: [],
        conflicts: [],
        nextActions: ["Select one target with --agent."],
      },
      parsed.json,
    );
    return 3;
  }
  if (parsed.scope && parsed.scope !== "user") {
    print(
      {
        schemaVersion: 1,
        operation: parsed.command,
        target: null,
        requestedAgent: parsed.agent,
        status: "manual-required",
        strategy: "manual",
        changedPaths: [],
        conflicts: [
          {
            code: "unsupported-scope",
            target: parsed.scope,
            message: "Only personal user scope is supported.",
          },
        ],
        nextActions: ["Use --scope user."],
      },
      parsed.json,
    );
    return 3;
  }
  if (
    ["doctor", "uninstall"].includes(parsed.command) &&
    (parsed.strategy || Object.keys(parsed.options).length)
  ) {
    print(
      inputError(parsed.command, "This command does not accept strategy or formatting options"),
      parsed.json,
    );
    return 2;
  }
  if (parsed.command === "doctor" && parsed.dryRun) {
    print(
      inputError("doctor", "doctor is already read-only and does not accept --dry-run"),
      parsed.json,
    );
    return 2;
  }
  const target = await resolveTarget(parsed.agent, parsed.configRoot);
  if (parsed.command === "doctor") {
    const result = await inspectInstallation(target);
    print(result, parsed.json);
    return exitFor(result);
  }
  const request: PlanRequest =
    parsed.command === "uninstall"
      ? { workflow: "uninstall", target }
      : {
          workflow: parsed.command as "setup" | "update",
          target,
          ...(parsed.strategy ? { requestedStrategy: parsed.strategy } : {}),
          ...(Object.keys(parsed.options).length ? { optionOverrides: parsed.options } : {}),
        };
  const prepared = await planInstallation(request);
  if (parsed.dryRun) {
    const result: OperationReceipt = {
      schemaVersion: 1,
      operation: request.workflow as Workflow,
      target: prepared.publicPlan.target,
      strategy: prepared.publicPlan.strategy,
      runtimeVersion: RUNTIME_VERSION,
      installationVersion: null,
      status:
        prepared.publicPlan.conflicts[0]?.code === "manual-required"
          ? "manual-required"
          : prepared.publicPlan.conflicts.length
            ? "conflict"
            : "planned",
      verification: {
        artifact: "not-run",
        effectiveConfig: "not-run",
        hostLoad: "not-run",
        observedOutput: "not-run",
      },
      plan: prepared.publicPlan,
      changedPaths: [],
      conflicts: prepared.publicPlan.conflicts,
      nextActions:
        prepared.publicPlan.conflicts[0]?.code === "manual-required"
          ? ["Use `bionic-reading prompt` for a manual handoff."]
          : [],
    };
    print(result, parsed.json);
    return exitFor(result);
  }
  const result = await applyInstallation(prepared);
  print(result, parsed.json);
  return exitFor(result);
}

if (import.meta.url === `file://${process.argv[1]?.replaceAll("\\", "/")}`)
  process.exitCode = await runCli();

#!/usr/bin/env node
import { resolveTarget } from "./hosts/resolve.js";
import { parseArguments } from "./cli-arguments.js";
import type { Parsed } from "./cli-arguments.js";
import { applyInstallation, inspectInstallation, planInstallation } from "./install/installer.js";
import { RUNTIME_VERSION } from "./install/state.js";
import type { PlanRequest } from "./install/plan-types.js";
import type { OperationReceipt } from "./install/state-types.js";
import type { AgentId } from "./install/target-types.js";
import { createFallbackPrompt, DEFAULT_FORMATTING_OPTIONS } from "./prompt.js";

interface HumanOutput {
  operation?: string | null;
  status?: string;
  prompt?: string;
  nextActions?: readonly string[];
}

interface InputError extends HumanOutput {
  schemaVersion: 1;
  operation: string | null;
  status: "invalid-input";
  message: string;
  nextActions: readonly string[];
}

type Target = Awaited<ReturnType<typeof resolveTarget>>;

type PreparedPlan = Awaited<ReturnType<typeof planInstallation>>;

const human = (result: HumanOutput): string => {
  const next = result.nextActions?.length ? `\nNext: ${result.nextActions.join(" ")}` : "";

  return (
    result.prompt ??
    `${result.operation ?? "bionic-reading"}: ${result.status ?? "complete"}${next}`
  );
};

const print = <Result extends HumanOutput>(result: Result, json: boolean): void => {
  process.stdout.write(json ? `${JSON.stringify(result)}\n` : `${human(result)}\n`);
};

const inputError = (command: string | null, message: string) =>
  ({
    schemaVersion: 1,
    operation: command,
    status: "invalid-input",
    message,
    nextActions: [
      "Run bionic-reading with setup, update, doctor, uninstall, or prompt and supported options.",
    ],
  }) satisfies InputError;

const cli = {
  exitFor: (receipt: OperationReceipt): number => {
    if (receipt.status === "conflict") {
      return 4;
    }

    if (receipt.status === "failed" || receipt.status === "partial") {
      return 5;
    }

    if (receipt.status === "manual-required") {
      return 3;
    }

    if (receipt.status === "not-installed" && receipt.operation === "update") {
      return 3;
    }

    return 0;
  },

  promptCommand: (parsed: Parsed): number => {
    const hasUnsupportedOption = Boolean(
      parsed.agent ?? parsed.scope ?? parsed.configRoot ?? parsed.strategy ?? parsed.dryRun,
    );

    if (hasUnsupportedOption) {
      print(inputError("prompt", "prompt accepts only formatting options and --json"), parsed.json);

      return 2;
    }

    const options = { ...DEFAULT_FORMATTING_OPTIONS, ...parsed.options };

    print(
      { schemaVersion: 1, operation: "prompt", prompt: createFallbackPrompt(options), options },
      parsed.json,
    );

    return 0;
  },

  targetRequired: (parsed: Parsed): number => {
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
  },

  unsupportedScope: (parsed: Parsed, agent: AgentId): number => {
    print(
      {
        schemaVersion: 1,
        operation: parsed.command,
        target: null,
        requestedAgent: agent,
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
  },

  invalidWorkflowOptions: (parsed: Parsed): InputError | null => {
    const hasFormattingOptions = Object.keys(parsed.options).length > 0;

    if (
      (parsed.command === "doctor" || parsed.command === "uninstall") &&
      (parsed.strategy || hasFormattingOptions)
    ) {
      return inputError(
        parsed.command,
        "This command does not accept strategy or formatting options",
      );
    }

    if (parsed.command === "doctor" && parsed.dryRun) {
      return inputError("doctor", "doctor is already read-only and does not accept --dry-run");
    }

    return null;
  },

  planRequest: (parsed: Parsed, target: Target): PlanRequest => {
    if (parsed.command === "uninstall") {
      return { workflow: "uninstall", target };
    }

    const request: PlanRequest = {
      workflow: parsed.command === "update" ? "update" : "setup",
      target,
    };

    if (parsed.strategy) {
      request.requestedStrategy = parsed.strategy;
    }

    if (Object.keys(parsed.options).length > 0) {
      request.optionOverrides = parsed.options;
    }

    return request;
  },

  dryRunReceipt: (request: PlanRequest, prepared: PreparedPlan): OperationReceipt => {
    const manualRequired = prepared.publicPlan.conflicts[0]?.code === "manual-required";

    let status: OperationReceipt["status"] = "planned";

    if (manualRequired) {
      status = "manual-required";
    } else if (prepared.publicPlan.conflicts.length > 0) {
      status = "conflict";
    }

    return {
      schemaVersion: 1,
      operation: request.workflow,
      target: prepared.publicPlan.target,
      strategy: prepared.publicPlan.strategy,
      runtimeVersion: RUNTIME_VERSION,
      installationVersion: null,
      status,
      verification: {
        artifact: "not-run",
        effectiveConfig: "not-run",
        hostLoad: "not-run",
        observedOutput: "not-run",
      },
      plan: prepared.publicPlan,
      changedPaths: [],
      conflicts: prepared.publicPlan.conflicts,
      nextActions: manualRequired ? ["Use `bionic-reading prompt` for a manual handoff."] : [],
    };
  },

  executeWorkflow: async (parsed: Parsed, agent: AgentId): Promise<number> => {
    const target = await resolveTarget(agent, parsed.configRoot);

    if (parsed.command === "doctor") {
      const result = await inspectInstallation(target);

      print(result, parsed.json);

      return cli.exitFor(result);
    }

    const request = cli.planRequest(parsed, target);

    const prepared = await planInstallation(request);

    const result = parsed.dryRun
      ? cli.dryRunReceipt(request, prepared)
      : await applyInstallation(prepared);

    print(result, parsed.json);

    return cli.exitFor(result);
  },

  supportedWorkflow: (command: string | null): boolean =>
    command === "setup" || command === "update" || command === "doctor" || command === "uninstall",

  hasUnsupportedScope: (parsed: Parsed): boolean =>
    Boolean(parsed.scope && parsed.scope !== "user"),

  dispatch: async (parsed: Parsed): Promise<number> => {
    if (parsed.command === "--version" || parsed.command === "version") {
      process.stdout.write(`${RUNTIME_VERSION}\n`);

      return 0;
    }

    if (parsed.command === "prompt") {
      return cli.promptCommand(parsed);
    }

    if (!cli.supportedWorkflow(parsed.command)) {
      print(inputError(parsed.command, "A supported command is required"), parsed.json);

      return 2;
    }

    if (!parsed.agent) {
      return cli.targetRequired(parsed);
    }

    if (cli.hasUnsupportedScope(parsed)) {
      return cli.unsupportedScope(parsed, parsed.agent);
    }

    const optionError = cli.invalidWorkflowOptions(parsed);

    if (optionError) {
      print(optionError, parsed.json);

      return 2;
    }

    return await cli.executeWorkflow(parsed, parsed.agent);
  },

  runCli: async (argv = process.argv.slice(2)): Promise<number> => {
    try {
      return await cli.dispatch(parseArguments(argv));
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);

      print(inputError(argv[0] ?? null, message), argv.includes("--json"));

      return 2;
    }
  },
};

export const runCli = async (argv = process.argv.slice(2)): Promise<number> =>
  await cli.runCli(argv);

if (import.meta.url === `file://${process.argv[1]?.replaceAll("\\", "/")}`) {
  process.exitCode = await runCli();
}

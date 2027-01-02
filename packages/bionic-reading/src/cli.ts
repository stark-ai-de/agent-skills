#!/usr/bin/env node
import { conflictStatus, nextActions } from "./install/receipt.js";
import { runFormatCommand } from "./format-command.js";
import { isProjectProfile, resolveTarget } from "./hosts/resolve.js";
import { localAgents, parseArguments } from "./cli-arguments.js";
import { manualHandoff } from "./manual-handoff.js";
import type { Parsed } from "./cli-arguments.js";
import { applyInstallation } from "./install/apply.js";
import { inspectInstallation } from "./install/installer.js";
import { planInstallation } from "./install/planner.js";
import { RUNTIME_VERSION } from "./install/state.js";
import type { PlanRequest } from "./install/plan-types.js";
import type { OperationReceipt } from "./install/state-types.js";
import type { AgentId } from "./install/target-types.js";
import { createFallbackPrompt, DEFAULT_FORMATTING_OPTIONS } from "./prompt.js";

import { print } from "./cli-output.js";
import type { HumanOutput } from "./cli-output.js";

type Target = Awaited<ReturnType<typeof resolveTarget>>;

type PreparedPlan = Awaited<ReturnType<typeof planInstallation>>;

const inputError = (command: string | null, message: string) =>
  ({
    schemaVersion: 1,
    operation: command,
    status: "invalid-input",
    message,
    nextActions: [
      "Run bionic-reading with setup, update, doctor, uninstall, prompt, or format and supported options.",
    ],
  }) satisfies HumanOutput;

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

  unsupportedScope: (parsed: Parsed, agent: string): number => {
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
            target: parsed.configRoot ?? parsed.scope,
            message: "Only personal user scope is supported.",
          },
        ],
        nextActions: ["Select a personal configuration directory with --scope user."],
      },
      parsed.json,
    );

    return 3;
  },

  invalidWorkflowOptions: (parsed: Parsed): HumanOutput | null => {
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
    const [conflict] = prepared.publicPlan.conflicts;
    const status = conflict ? conflictStatus(conflict.code) : "planned";

    return {
      schemaVersion: 1,
      operation: request.workflow,
      target: prepared.publicPlan.target,
      strategy: prepared.publicPlan.strategy,
      runtimeVersion: RUNTIME_VERSION,
      installationVersion: prepared.recordedVersion,
      status,
      verification: {
        artifact: "not-run",
        effectiveConfig: conflict?.code === "shadowed" ? "shadowed" : "not-run",
        hostLoad: "not-run",
        observedOutput: "not-run",
      },
      plan: prepared.publicPlan,
      changedPaths: [],
      conflicts: prepared.publicPlan.conflicts,
      nextActions: [...nextActions(status, request), ...(prepared.hostChecks ?? [])],
    };
  },

  executeWorkflow: async (parsed: Parsed, agent: AgentId): Promise<number> => {
    const target = await resolveTarget(agent, parsed.configRoot);

    if (parsed.command === "doctor") {
      const result = await inspectInstallation(target);

      print(result, parsed.json);

      return cli.exitFor(result);
    }

    if (await isProjectProfile(target)) {
      return cli.unsupportedScope({ ...parsed, configRoot: target.configRoot }, agent);
    }

    const request = cli.planRequest(parsed, target);

    const prepared = await planInstallation(request);

    if (!parsed.dryRun && prepared.execution.length && !prepared.publicPlan.conflicts.length) {
      process.stderr.write(
        `Personal profile: ${target.agent} at ${prepared.publicPlan.target.configRoot}\n`,
      );
    }

    const result = parsed.dryRun
      ? cli.dryRunReceipt(request, prepared)
      : await applyInstallation(prepared);

    print(result, parsed.json);

    return cli.exitFor(result);
  },

  supportedWorkflow: (command: string | null): boolean =>
    command === "setup" || command === "update" || command === "doctor" || command === "uninstall",

  routeTarget: async (parsed: Parsed): Promise<number> => {
    if (parsed.agent === undefined || parsed.agent === "") {
      return cli.targetRequired(parsed);
    }

    if (parsed.scope !== undefined && parsed.scope !== "" && parsed.scope !== "user") {
      return cli.unsupportedScope(parsed, parsed.agent);
    }

    const local = localAgents.get(parsed.agent);

    if (local) {
      return await cli.executeWorkflow(parsed, local);
    }

    print(manualHandoff(parsed, parsed.agent), parsed.json);

    return 3;
  },

  dispatch: async (parsed: Parsed): Promise<number> => {
    if (parsed.command === "--version" || parsed.command === "version") {
      process.stdout.write(`${RUNTIME_VERSION}\n`);

      return 0;
    }

    if (parsed.command === "prompt") {
      return cli.promptCommand(parsed);
    }

    if (parsed.command === "format") {
      return await runFormatCommand(parsed, print, inputError);
    }

    if (!cli.supportedWorkflow(parsed.command)) {
      print(inputError(parsed.command, "A supported command is required"), parsed.json);

      return 2;
    }

    const optionError = cli.invalidWorkflowOptions(parsed);

    if (optionError) {
      print(optionError, parsed.json);

      return 2;
    }

    return await cli.routeTarget(parsed);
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

if (import.meta.main) {
  process.exitCode = await runCli();
}

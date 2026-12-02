import path from "node:path";
import { readOptional, digest, managedBlock, replaceManagedBlock } from "../install/edits.js";
import type { PlanRequest } from "../install/plan-types.js";
import type { PreparedInstallation } from "../install/operation-types.js";
import type { InstallationState } from "../install/state-types.js";
import { managedPromptBlock } from "../prompt.js";
import { emptyPrepared, optionsFor } from "./shared.js";

const selectTarget = (context: {
  request: PlanRequest;
  state: InstallationState | null;
  override: string;
  normal: string;
  overrideBytes: Buffer | null;
}) => {
  const recordedPath = context.state?.effects.find(
    (effect) => effect.kind === "markdown-block",
  )?.path;

  if (context.request.workflow === "uninstall" && recordedPath) {
    return recordedPath;
  }

  return context.overrideBytes?.toString("utf-8").trim() ? context.override : context.normal;
};

const planUninstall = (
  prepared: PreparedInstallation,
  context: {
    target: string;
    before: Buffer | null;
    source: string;
    state: InstallationState | null;
  },
) => {
  const start = "<!-- stark-ai:bionic-reading:start schema=1 -->";
  const end = "<!-- stark-ai:bionic-reading:end -->";
  const from = context.source.indexOf(start);
  const to = context.source.indexOf(end, from);

  if (from === -1 || to === -1) {
    return;
  }

  const currentBlock = context.source.slice(from, to + end.length);

  const recorded = context.state?.effects.find(
    (effect) => effect.kind === "markdown-block" && effect.path === context.target,
  );

  if (!recorded || digest(Buffer.from(currentBlock)) !== recorded.afterDigest) {
    prepared.publicPlan.conflicts.push({
      code: "owned-content-drift",
      target: context.target,
      message: "The managed Bionic Reading block was changed after installation.",
    });

    return;
  }

  const after = Buffer.from(
    `${context.source.slice(0, from)}${context.source.slice(to + end.length)}`.replace(
      /^\s+$/u,
      "",
    ),
  );

  prepared.execution.push({
    kind: "write-file",
    path: context.target,
    before: context.before,
    after: after.length ? after : null,
    owned: false,
    region: { kind: "markdown-block", beforeDigest: recorded.beforeDigest, afterDigest: null },
  });
};

const planInstall = (
  prepared: PreparedInstallation,
  request: PlanRequest,
  context: { target: string; before: Buffer | null; source: string },
) => {
  const result = replaceManagedBlock(context.source, managedPromptBlock(optionsFor(request)));

  if (result.conflict) {
    prepared.publicPlan.conflicts.push({
      code: "malformed-markers",
      target: context.target,
      message: "Managed Bionic Reading markers are unmatched, nested, or duplicated.",
    });

    return;
  }

  const after = Buffer.from(result.value);

  if (!context.before?.equals(after)) {
    const oldBlock = managedBlock(context.source);
    const newBlock = managedBlock(result.value);
    prepared.execution.push({
      kind: "write-file",
      path: context.target,
      before: context.before,
      after,
      owned: context.before === null,
      region: {
        kind: "markdown-block",
        beforeDigest: digest(oldBlock ? Buffer.from(oldBlock) : null),
        afterDigest: digest(newBlock ? Buffer.from(newBlock) : null),
      },
    });
  }
};

const addPublicChange = (prepared: PreparedInstallation, request: PlanRequest, target: string) => {
  const operation = prepared.execution.find((item) => item.kind === "write-file");

  if (!operation) {
    return;
  }

  let preview = "Remove the managed Bionic Reading block";

  if (request.workflow !== "uninstall") {
    let installed: string | null = null;

    if (operation.after) {
      installed = managedBlock(operation.after.toString("utf-8"));
    }

    preview = installed ?? "Install managed Bionic Reading block";
  }

  const beforeDigest = operation.region ? operation.region.beforeDigest : null;
  const afterDigest = operation.region ? operation.region.afterDigest : null;
  prepared.publicPlan.changes.push({
    kind: "markdown-block",
    target,
    beforeDigest,
    afterDigest,
    preview,
  });
};

export const planCodex = async (
  request: PlanRequest,
  recordedState: InstallationState | null = null,
): Promise<PreparedInstallation> => {
  const prepared = emptyPrepared(request, "prompt");
  const override = path.join(request.target.configRoot, "AGENTS.override.md");
  const normal = path.join(request.target.configRoot, "AGENTS.md");
  const overrideBytes = await readOptional(override);

  const target = selectTarget({ request, state: recordedState, override, normal, overrideBytes });

  const before = target === override ? overrideBytes : await readOptional(normal);
  const source = before?.toString("utf-8") ?? "";

  if (request.workflow === "uninstall") {
    planUninstall(prepared, { target, before, source, state: recordedState });
  } else {
    planInstall(prepared, request, { target, before, source });
  }

  addPublicChange(prepared, request, target);

  return prepared;
};

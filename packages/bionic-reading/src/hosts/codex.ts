import path from "node:path";
import { readOptional, digest, inspectBlock, replaceManagedBlock } from "../install/edits.js";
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
  },
) => {
  const { block } = inspectBlock(context.source);

  if (block === null) {
    return;
  }

  const after = Buffer.from(context.source.replace(block, "").replace(/^\s+$/u, ""));

  prepared.execution.push({
    kind: "write-file",
    path: context.target,
    before: context.before,
    after: after.length ? after : null,
    owned: false,
    region: { kind: "markdown-block", beforeDigest: digest(Buffer.from(block)), afterDigest: null },
  });
};

const planInstall = (
  prepared: PreparedInstallation,
  request: PlanRequest,
  context: { target: string; before: Buffer | null; source: string },
) => {
  const oldBlock = inspectBlock(context.source).block;
  const newBlock = managedPromptBlock(optionsFor(request));
  const after = Buffer.from(replaceManagedBlock(context.source, oldBlock, newBlock));

  if (!context.before?.equals(after)) {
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
      installed = inspectBlock(operation.after.toString("utf-8")).block;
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

const blockConflict = (source: string, target: string, state: InstallationState | null) => {
  const { malformed, block } = inspectBlock(source);

  if (malformed) {
    return {
      code: "malformed-markers",
      target,
      message: "Managed markers must form one ordered pair.",
    };
  }

  const expected = state?.effects.find(
    (effect) => effect.kind === "markdown-block" && effect.path === target,
  );

  const actual = digest(block === null ? null : Buffer.from(block));

  if (actual !== (expected?.afterDigest ?? null)) {
    return {
      code: "owned-content-drift",
      target,
      message:
        "The current block does not match the recorded installation. Review the instructions and ownership record.",
    };
  }

  return null;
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

  const conflict = blockConflict(source, target, recordedState);

  if (conflict) {
    prepared.publicPlan.conflicts.push(conflict);

    return prepared;
  }

  if (request.workflow === "uninstall") {
    planUninstall(prepared, { target, before, source });
  } else {
    planInstall(prepared, request, { target, before, source });
  }

  addPublicChange(prepared, request, target);

  return prepared;
};

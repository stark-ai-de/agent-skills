import { codexProjectChecks } from "./codex-project.js";
import path from "node:path";
import type { BlockLayout } from "./codex-block.js";
import { insertionLayout, removeBlock, layoutSchema } from "./codex-block.js";
import { readOptional, digest, inspectBlock } from "../install/edits.js";
import type { PlanRequest } from "../install/plan-types.js";
import type { PreparedInstallation } from "../install/operation-types.js";
import type { InstallationState, OwnedEffect } from "../install/state-types.js";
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

  if (context.request.workflow === "uninstall" && recordedPath !== undefined) {
    return recordedPath;
  }

  return (context.overrideBytes?.toString("utf-8").trim() ?? "") === ""
    ? context.normal
    : context.override;
};

const planUninstall = (
  prepared: PreparedInstallation,
  context: {
    target: string;
    before: Buffer | null;
    source: string;
    layout: BlockLayout | undefined;
  },
) => {
  const { block } = inspectBlock(context.source);

  if (block === null) {
    return;
  }

  const after = removeBlock(context.source, block, context.layout);

  prepared.execution.push({
    kind: "write-file",
    path: context.target,
    before: context.before,
    after,
    owned: false,
    region: { kind: "markdown-block", beforeDigest: digest(Buffer.from(block)), afterDigest: null },
  });
};

const planInstall = (
  prepared: PreparedInstallation,
  request: PlanRequest,
  context: {
    target: string;
    before: Buffer | null;
    source: string;
    layout: BlockLayout | undefined;
  },
) => {
  const oldBlock = inspectBlock(context.source).block;
  const newBlock = managedPromptBlock(optionsFor(request));
  const layout = insertionLayout(context.source, context.before === null);

  const updated =
    oldBlock === null
      ? `${context.source}${layout.leading}${newBlock}${layout.trailing}`
      : context.source.replace(oldBlock, () => newBlock);

  const after = Buffer.from(updated);

  if (context.before?.equals(after) !== true) {
    prepared.execution.push({
      kind: "write-file",
      path: context.target,
      before: context.before,
      after,
      owned: context.before === null,
      region: {
        kind: "markdown-block",
        beforeValue: oldBlock === null ? layout : context.layout,
        beforeDigest: digest(oldBlock !== null && oldBlock !== "" ? Buffer.from(oldBlock) : null),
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

const recordedBlock = (state: InstallationState | null, target: string) =>
  state?.effects.find((effect) => effect.kind === "markdown-block" && effect.path === target);

const blockConflict = (
  source: string,
  bytes: Buffer | null,
  target: string,
  expected: OwnedEffect | undefined,
) => {
  if (bytes && !Buffer.from(source).equals(bytes)) {
    return {
      code: "unsupported-encoding",
      target,
      message: "Codex instructions must be valid UTF-8 before editing.",
    };
  }

  const { malformed, block } = inspectBlock(source);

  if (malformed) {
    return {
      code: "malformed-markers",
      target,
      message: "Managed markers must form one ordered pair.",
    };
  }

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
  prepared.hostChecks = await codexProjectChecks(request.target.configRoot);
  const override = path.join(request.target.configRoot, "AGENTS.override.md");
  const normal = path.join(request.target.configRoot, "AGENTS.md");
  const overrideBytes = await readOptional(override);

  const target = selectTarget({ request, state: recordedState, override, normal, overrideBytes });

  const before = target === override ? overrideBytes : await readOptional(normal);
  const source = before?.toString("utf-8") ?? "";

  const expected = recordedBlock(recordedState, target);
  const conflict = blockConflict(source, before, target, expected);
  const layout = layoutSchema.safeParse(expected?.beforeValue).data;

  if (conflict) {
    prepared.publicPlan.conflicts.push(conflict);

    return prepared;
  }

  if (request.workflow === "uninstall") {
    planUninstall(prepared, { target, before, source, layout });
  } else {
    planInstall(prepared, request, { target, before, source, layout });
  }

  addPublicChange(prepared, request, target);

  return prepared;
};

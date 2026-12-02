import path from "node:path";
import { readOptional, digest, managedBlock, replaceManagedBlock } from "../install/edits.js";
import type { PlanRequest } from "../install/plan-types.js";
import type { PreparedInstallation } from "../install/operation-types.js";
import type { InstallationState } from "../install/state-types.js";
import { managedPromptBlock } from "../prompt.js";
import { emptyPrepared, optionsFor } from "./shared.js";

export async function planCodex(
  request: PlanRequest,
  recordedState: InstallationState | null = null,
): Promise<PreparedInstallation> {
  const prepared = emptyPrepared(request, "prompt");
  const override = path.join(request.target.configRoot, "AGENTS.override.md");
  const normal = path.join(request.target.configRoot, "AGENTS.md");
  const overrideBytes = await readOptional(override);

  const recordedPath = recordedState?.effects.find(
    (effect) => effect.kind === "markdown-block",
  )?.path;

  const target =
    request.workflow === "uninstall" && recordedPath
      ? recordedPath
      : overrideBytes?.toString("utf-8").trim()
        ? override
        : normal;

  const before = target === override ? overrideBytes : await readOptional(normal);
  const source = before?.toString("utf-8") ?? "";

  if (request.workflow === "uninstall") {
    const start = "<!-- stark-ai:bionic-reading:start schema=1 -->";
    const end = "<!-- stark-ai:bionic-reading:end -->";
    const from = source.indexOf(start);
    const to = source.indexOf(end, from);

    if (from === -1 || to === -1) {return prepared;}
    const currentBlock = source.slice(from, to + end.length);

    const recorded = recordedState?.effects.find(
      (effect) => effect.kind === "markdown-block" && effect.path === target,
    );

    if (!recorded || digest(Buffer.from(currentBlock)) !== recorded.afterDigest) {
      prepared.publicPlan.conflicts.push({
        code: "owned-content-drift",
        target,
        message: "The managed Bionic Reading block was changed after installation.",
      });

      return prepared;
    }

    const after = Buffer.from(
      (source.slice(0, from) + source.slice(to + end.length)).replace(/^\s+$/u, ""),
    );

    prepared.execution.push({
      kind: "write-file",
      path: target,
      before,
      after: after.length ? after : null,
      owned: false,
      region: { kind: "markdown-block", beforeDigest: recorded.beforeDigest, afterDigest: null },
    });
  } else {
    const result = replaceManagedBlock(source, managedPromptBlock(optionsFor(request)));

    if (result.conflict) {
      prepared.publicPlan.conflicts.push({
        code: "malformed-markers",
        target,
        message: "Managed Bionic Reading markers are unmatched, nested, or duplicated.",
      });

      return prepared;
    }

    const after = Buffer.from(result.value);

    if (!before?.equals(after)) {
      const oldBlock = managedBlock(source);
      const newBlock = managedBlock(result.value);
      prepared.execution.push({
        kind: "write-file",
        path: target,
        before,
        after,
        owned: before === null,
        region: {
          kind: "markdown-block",
          beforeDigest: digest(oldBlock ? Buffer.from(oldBlock) : null),
          afterDigest: digest(newBlock ? Buffer.from(newBlock) : null),
        },
      });
    }
  }

  const operation = prepared.execution[0];

  if (operation?.kind === "write-file")
    {prepared.publicPlan.changes.push({
      kind: "markdown-block",
      target,
      beforeDigest: operation.region?.beforeDigest ?? null,
      afterDigest: operation.region?.afterDigest ?? null,
      preview:
        request.workflow === "uninstall"
          ? "Remove the managed Bionic Reading block"
          : (managedBlock(operation.after?.toString("utf8") ?? "") ??
            "Install managed Bionic Reading block"),
    });}
  return prepared;
}

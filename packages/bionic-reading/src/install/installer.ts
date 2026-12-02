import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { lstat, mkdir, readlink, realpath, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { planClaudeCode } from "../hosts/claude-code.js";
import { planCodex } from "../hosts/codex.js";
import { planOpenCode } from "../hosts/opencode.js";
import { planPi } from "../hosts/pi.js";
import { digest, readOptional } from "./edits.js";
import {
  readState,
  RUNTIME_VERSION,
} from "./state.js";
import { canonicalRoot } from "./canonical-root.js";
import { journalPath, lockPath, recoveryPath, statePath } from "./state-paths.js";
import { UnsupportedStateSchemaError } from "./unsupported-state-schema-error.js";
import type { PlanRequest } from "./plan-types.js";
import type { PreparedInstallation, PreparedOperation } from "./operation-types.js";
import type { InstallationState, OperationReceipt } from "./state-types.js";
import type { Target } from "./target-types.js";

async function normalizeTarget(target: Target): Promise<Target> {
  return { ...target, configRoot: await canonicalRoot(target.configRoot) };
}

async function adapter(
  request: PlanRequest,
  state: InstallationState | null,
): Promise<PreparedInstallation> {
  if (request.target.agent === "codex") {return planCodex(request, state);}
  if (request.target.agent === "claude-code") {return planClaudeCode(request, state);}
  if (request.target.agent === "opencode") {return planOpenCode(request, state);}
  return planPi(request, state);
}

function stateConflict(error: unknown): { code: string; message: string } {
  return {
    code:
      error instanceof UnsupportedStateSchemaError ? "unsupported-state-schema" : "corrupt-state",
    message: error instanceof Error ? error.message : String(error),
  };
}

export async function planInstallation(request: PlanRequest): Promise<PreparedInstallation> {
  const target = await normalizeTarget(request.target);
  let existing: InstallationState | null = null;
  let readError: unknown = null;

  try {
    existing = await readState(target);
  } catch (error) {
    readError = error;
  }

  let normalized = { ...request, target } as PlanRequest;

  if (request.workflow !== "uninstall" && existing) {
    normalized = {
      ...request,
      target,
      requestedStrategy:
        request.requestedStrategy ?? (existing.strategy === "manual" ? "auto" : existing.strategy),
      optionOverrides: { ...existing.options, ...request.optionOverrides },
    };
  }

  const prepared = await adapter(normalized, existing);

  if (readError) {
    const conflict = stateConflict(readError);
    prepared.publicPlan.conflicts.push({ ...conflict, target: statePath(target) });
    prepared.execution.length = 0;
    prepared.publicPlan.changes.length = 0;

    return prepared;
  }

  if (request.workflow === "update" && existing === null) {
    prepared.publicPlan.conflicts.push({
      code: "not-installed",
      target: target.configRoot,
      message: "Update requires an owned installation.",
    });
  }

  if (request.workflow !== "uninstall" && target.version === null) {
    prepared.publicPlan.conflicts.push({
      code: "manual-required",
      target: target.configRoot,
      message:
        "The target host version could not be established; use the generated prompt or provide qualified host evidence.",
    });
    prepared.publicPlan.strategy = "manual";
    prepared.execution.length = 0;
    prepared.publicPlan.changes.length = 0;
  }

  if (
    request.workflow !== "uninstall" &&
    target.agent === "pi" &&
    target.version !== null &&
    target.version !== "1.7.0"
  ) {
    prepared.publicPlan.conflicts.push({
      code: "manual-required",
      target: target.configRoot,
      message: `Pi ${target.version} is not in the exact qualified capability record.`,
    });
    prepared.publicPlan.strategy = "manual";
    prepared.execution.length = 0;
    prepared.publicPlan.changes.length = 0;
  }

  if (request.workflow === "uninstall" && existing === null && prepared.execution.length > 0) {
    prepared.publicPlan.conflicts.push({
      code: "missing-state",
      target: target.configRoot,
      message: "Ownership state is required before removing candidate artifacts.",
    });
    prepared.execution.length = 0;
    prepared.publicPlan.changes.length = 0;
  }

  if (prepared.publicPlan.conflicts.length === 0 && prepared.execution.length > 0) {
    const effects = prepared.execution.map((operation) =>
      operation.kind === "write-file"
        ? {
            kind: operation.region?.kind ?? ("whole-file" as const),
            path: operation.path,
            beforeDigest: operation.region?.beforeDigest ?? digest(operation.before),
            afterDigest: operation.region?.afterDigest ?? digest(operation.after),
            ...((operation.region?.beforeValue !== undefined) && { beforeValue: operation.region.beforeValue }),
            ...((operation.region?.afterValue !== undefined) && { afterValue: operation.region.afterValue }),
          }
        : {
            kind: "pi-package" as const,
            path: operation.args.at(-1) ?? "@stark-ai/bionic-reading",
            beforeDigest: null,
            afterDigest: null,
          },
    );

    const mergedEffects = new Map(
      (existing?.effects ?? []).map((effect) => [`${effect.kind}:${effect.path}`, effect]),
    );

    for (const effect of effects) {mergedEffects.set(`${effect.kind}:${effect.path}`, effect);}
    const state: InstallationState = {
      schemaVersion: 1,
      installerVersion: RUNTIME_VERSION,
      target,
      strategy: prepared.publicPlan.strategy,
      options: prepared.publicPlan.effectiveOptions,
      effects: [...mergedEffects.values()],
      status: "installed",
    };

    const file = statePath(target);
    const before = await readOptional(file);

    const after =
      request.workflow === "uninstall" ? null : Buffer.from(`${JSON.stringify(state, null, 2)}\n`);

    prepared.execution.push({ kind: "write-file", path: file, before, after, owned: true });
    prepared.publicPlan.changes.push({
      kind: "owned-file",
      target: file,
      beforeDigest: digest(before),
      afterDigest: digest(after),
      preview:
        request.workflow === "uninstall"
          ? "Remove ownership state"
          : "Record Bionic Reading ownership metadata",
    });
  }

  prepared.publicPlan.planId = randomUUID();

  return prepared;
}

async function atomicWrite(file: string, value: Buffer | null): Promise<void> {
  if (value === null) {
    await rm(file, { force: true });

    return;
  }

  await mkdir(path.dirname(file), { recursive: true });
  const temporary = `${file}.bionic-${process.pid}-${randomUUID()}.tmp`;
  await writeFile(temporary, value);
  await rename(temporary, file);
}

function runProcess(
  operation: Extract<PreparedOperation, { kind: "process" }>,
  compensate = false,
): Promise<void> {
  const args = compensate ? operation.compensateArgs : operation.args;

  return new Promise((resolve, reject) => {
    const child = spawn(operation.executable, args, {
      cwd: operation.cwd,
      shell: false,
      stdio: "ignore",
    });

    child.once("error", reject);
    child.once("exit", (code) =>
      code === 0
        ? resolve()
        : reject(new Error(`${operation.executable} exited ${code ?? "unknown"}`)),
    );
  });
}

function receipt(
  prepared: PreparedInstallation,
  status: OperationReceipt["status"],
  changedPaths: string[],
): OperationReceipt {
  return {
    schemaVersion: 1,
    operation: prepared.request.workflow,
    target: prepared.publicPlan.target,
    strategy: prepared.publicPlan.strategy,
    runtimeVersion: RUNTIME_VERSION,
    installationVersion:
      status === "removed" || status === "not-installed" ? null : RUNTIME_VERSION,
    status,
    verification: {
      artifact: status === "configured" || status === "unchanged" ? "pass" : "not-run",
      effectiveConfig: "unknown",
      hostLoad: "not-run",
      observedOutput: "not-run",
    },
    changedPaths,
    conflicts: prepared.publicPlan.conflicts,
    nextActions:
      prepared.publicPlan.requiresReload && status === "configured"
        ? ["Reload the host or start a fresh session, then observe a prose response."]
        : [],
  };
}

async function assertPathContained(candidate: string, root: string): Promise<void> {
  let resolved = candidate;

  try {
    const stat = await lstat(candidate);
    resolved = stat.isSymbolicLink()
      ? path.resolve(path.dirname(candidate), await readlink(candidate))
      : await realpath(candidate);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {throw error;}
    resolved = path.join(await canonicalRoot(path.dirname(candidate)), path.basename(candidate));
  }

  const relative = path.relative(root, resolved);

  if (relative.startsWith("..") || path.isAbsolute(relative)) {
    throw new Error("path-outside-profile");
  }
}

export async function applyInstallation(prepared: PreparedInstallation): Promise<OperationReceipt> {
  if (prepared.publicPlan.conflicts.length) {
    const firstCode = prepared.publicPlan.conflicts[0]?.code;

    return receipt(
      prepared,
      firstCode === "not-installed"
        ? "not-installed"
        : firstCode === "manual-required"
          ? "manual-required"
          : "conflict",
      [],
    );
  }

  if (!prepared.execution.length) {
    return receipt(
      prepared,
      prepared.request.workflow === "uninstall" ? "not-installed" : "unchanged",
      [],
    );
  }

  const {target} = prepared.publicPlan;

  if (await readOptional(journalPath(target))) {
    prepared.publicPlan.conflicts.push({
      code: "recovery-required",
      target: journalPath(target),
      message: "A pending Bionic Reading operation must be reconciled before another mutation.",
    });

    return receipt(prepared, "conflict", []);
  }

  await mkdir(path.dirname(lockPath(target)), { recursive: true });

  try {
    await mkdir(lockPath(target));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") {
      prepared.publicPlan.conflicts.push({
        code: "lock-conflict",
        target: target.configRoot,
        message: "Another Bionic Reading operation is active for this profile.",
      });

      return receipt(prepared, "conflict", []);
    }

    throw error;
  }

  const changed: string[] = [];
  const completedFiles: Extract<PreparedOperation, { kind: "write-file" }>[] = [];
  const completedProcesses: Extract<PreparedOperation, { kind: "process" }>[] = [];

  try {
    for (const operation of prepared.execution) {
      if (operation.kind === "write-file") {
        try {
          await assertPathContained(operation.path, target.configRoot);
        } catch (error) {
          if (error instanceof Error && error.message === "path-outside-profile") {
            prepared.publicPlan.conflicts.push({
              code: "path-outside-profile",
              target: operation.path,
              message: "A planned path resolves outside the selected profile.",
            });

            return receipt(prepared, "conflict", []);
          }

          throw error;
        }

        if (digest(await readOptional(operation.path)) !== digest(operation.before)) {
          prepared.publicPlan.conflicts.push({
            code: "stale-plan",
            target: operation.path,
            message: "The target changed after planning.",
          });

          return receipt(prepared, "conflict", []);
        }
      }
    }

    const recovery = recoveryPath(target, prepared.publicPlan.planId);

    const recoveryCopy = {
      schemaVersion: 1,
      planId: prepared.publicPlan.planId,
      files: prepared.execution
        .filter(
          (operation): operation is Extract<PreparedOperation, { kind: "write-file" }> =>
            operation.kind === "write-file",
        )
        .map((operation) => ({
          path: operation.path,
          beforeBase64: operation.before?.toString("base64") ?? null,
        })),
    };

    await atomicWrite(recovery, Buffer.from(`${JSON.stringify(recoveryCopy, null, 2)}\n`));

    const journal = {
      schemaVersion: 1,
      planId: prepared.publicPlan.planId,
      recovery,
      operations: prepared.execution.map((operation) =>
        operation.kind === "write-file"
          ? {
              kind: operation.kind,
              path: operation.path,
              beforeDigest: digest(operation.before),
              afterDigest: digest(operation.after),
            }
          : {
              kind: operation.kind,
              executable: operation.executable,
              args: operation.args,
              compensateArgs: operation.compensateArgs,
            },
      ),
    };

    try {
      await atomicWrite(journalPath(target), Buffer.from(`${JSON.stringify(journal, null, 2)}\n`));
    } catch (error) {
      await atomicWrite(recovery, null);
      throw error;
    }

    for (const operation of prepared.execution) {
      if (operation.kind === "process") {
        try {
          await runProcess(operation);
        } catch (error) {
          if (prepared.request.workflow === "uninstall") {
            prepared.publicPlan.conflicts.push({
              code: "native-removal-required",
              target: operation.executable,
              message: `Owned files were cleaned, but the native package remains: ${error instanceof Error ? error.message : String(error)}`,
            });

            return receipt(prepared, "partial", changed);
          }

          throw error;
        }

        completedProcesses.push(operation);
      } else {
        await atomicWrite(operation.path, operation.after);
        completedFiles.push(operation);
        changed.push(operation.path);
      }
    }

    await atomicWrite(journalPath(target), null);
    await atomicWrite(recovery, null);

    return receipt(
      prepared,
      prepared.request.workflow === "uninstall" ? "removed" : "configured",
      changed,
    );
  } catch (error) {
    for (const operation of completedFiles.reverse()) {
      if (digest(await readOptional(operation.path)) === digest(operation.after)) {
        await atomicWrite(operation.path, operation.before);
      }
    }

    for (const operation of completedProcesses.reverse()) {
      try {
        await runProcess(operation, true);
      } catch {
        // The retained journal reports native-package residue.
      }
    }

    prepared.publicPlan.conflicts.push({
      code: "operation-failed",
      target: target.configRoot,
      message: error instanceof Error ? error.message : String(error),
    });

    return receipt(prepared, "failed", changed);
  } finally {
    await rm(lockPath(target), { recursive: true, force: true });
  }
}

export async function inspectInstallation(target: Target): Promise<OperationReceipt> {
  const normalized = await normalizeTarget(target);
  let state: InstallationState | null;

  try {
    state = await readState(normalized);
  } catch (error) {
    const prepared = await adapter({ workflow: "uninstall", target: normalized }, null);
    prepared.execution.length = 0;
    prepared.publicPlan.changes.length = 0;
    const conflict = stateConflict(error);
    prepared.publicPlan.conflicts.push({ ...conflict, target: statePath(normalized) });

    return { ...receipt(prepared, "conflict", []), operation: "doctor" };
  }

  const prepared = await adapter({ workflow: "uninstall", target: normalized }, state);
  prepared.execution.length = 0;
  prepared.publicPlan.changes.length = 0;

  if (prepared.publicPlan.conflicts.length > 0) {
    return { ...receipt(prepared, "conflict", []), operation: "doctor" };
  }

  if (await readOptional(journalPath(normalized))) {
    prepared.publicPlan.conflicts.push({
      code: "recovery-required",
      target: journalPath(normalized),
      message: "A pending operation requires manual reconciliation.",
    });

    return { ...receipt(prepared, "conflict", []), operation: "doctor" };
  }

  return { ...receipt(prepared, state ? "unchanged" : "not-installed", []), operation: "doctor" };
}

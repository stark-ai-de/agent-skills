import { randomUUID } from "node:crypto";
import { mkdir, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { spawn } from "node:child_process";
import { digest, readOptional } from "./edits.js";
import { canonicalRoot, readState, RUNTIME_VERSION, statePath } from "./state.js";
import type {
  InstallationState,
  OperationReceipt,
  PlanRequest,
  PreparedInstallation,
  PreparedOperation,
  Target,
} from "./types.js";
import { planCodex } from "../hosts/codex.js";
import { planClaudeCode } from "../hosts/claude-code.js";
import { planOpenCode } from "../hosts/opencode.js";
import { planPi } from "../hosts/pi.js";

const locks = new Set<string>();
async function normalizeTarget(target: Target): Promise<Target> {
  return { ...target, configRoot: await canonicalRoot(target.configRoot) };
}
async function adapter(request: PlanRequest): Promise<PreparedInstallation> {
  if (request.target.agent === "codex") return planCodex(request);
  if (request.target.agent === "claude-code") return planClaudeCode(request);
  if (request.target.agent === "opencode") return planOpenCode(request);
  return planPi(request);
}

export async function planInstallation(request: PlanRequest): Promise<PreparedInstallation> {
  const target = await normalizeTarget(request.target);
  const normalized = { ...request, target } as PlanRequest;
  const prepared = await adapter(normalized);
  const existing = await readState(target);
  if (request.workflow === "update" && existing === null)
    prepared.publicPlan.conflicts.push({
      code: "not-installed",
      target: target.configRoot,
      message: "Update requires an owned installation.",
    });
  if (prepared.publicPlan.conflicts.length === 0 && prepared.execution.length > 0) {
    const ownedPaths = prepared.execution
      .filter(
        (item): item is Extract<PreparedOperation, { kind: "write-file" }> =>
          item.kind === "write-file",
      )
      .map((item) => item.path);
    const state: InstallationState = {
      schemaVersion: 1,
      installerVersion: RUNTIME_VERSION,
      target,
      strategy: prepared.publicPlan.strategy,
      options: prepared.publicPlan.effectiveOptions,
      ownedPaths,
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
          : "Record owned installation state",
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
function runProcess(operation: Extract<PreparedOperation, { kind: "process" }>): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(operation.executable, operation.args, {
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

export async function applyInstallation(prepared: PreparedInstallation): Promise<OperationReceipt> {
  if (prepared.publicPlan.conflicts.length)
    return receipt(
      prepared,
      prepared.publicPlan.conflicts[0]?.code === "not-installed" ? "not-installed" : "conflict",
      [],
    );
  if (!prepared.execution.length)
    return receipt(
      prepared,
      prepared.request.workflow === "uninstall" ? "not-installed" : "unchanged",
      [],
    );
  const key = prepared.publicPlan.target.configRoot;
  if (locks.has(key)) {
    prepared.publicPlan.conflicts.push({
      code: "lock-conflict",
      target: key,
      message: "Another Bionic Reading operation is active for this profile.",
    });
    return receipt(prepared, "conflict", []);
  }
  locks.add(key);
  const changed: string[] = [];
  const completed: Extract<PreparedOperation, { kind: "write-file" }>[] = [];
  try {
    for (const operation of prepared.execution)
      if (
        operation.kind === "write-file" &&
        digest(await readOptional(operation.path)) !== digest(operation.before)
      ) {
        prepared.publicPlan.conflicts.push({
          code: "stale-plan",
          target: operation.path,
          message: "The target changed after planning.",
        });
        return receipt(prepared, "conflict", []);
      }
    for (const operation of prepared.execution) {
      if (operation.kind === "process") await runProcess(operation);
      else {
        await atomicWrite(operation.path, operation.after);
        completed.push(operation);
        changed.push(operation.path);
      }
    }
    return receipt(
      prepared,
      prepared.request.workflow === "uninstall" ? "removed" : "configured",
      changed,
    );
  } catch (error) {
    for (const operation of completed.reverse())
      if (digest(await readOptional(operation.path)) === digest(operation.after))
        await atomicWrite(operation.path, operation.before);
    prepared.publicPlan.conflicts.push({
      code: "operation-failed",
      target: key,
      message: error instanceof Error ? error.message : String(error),
    });
    return receipt(prepared, "failed", changed);
  } finally {
    locks.delete(key);
  }
}

export async function inspectInstallation(target: Target): Promise<OperationReceipt> {
  const normalized = await normalizeTarget(target);
  const state = await readState(normalized);
  const prepared = await adapter({ workflow: "uninstall", target: normalized });
  prepared.execution.length = 0;
  prepared.publicPlan.changes.length = 0;
  return receipt(prepared, state ? "unchanged" : "not-installed", []);
}

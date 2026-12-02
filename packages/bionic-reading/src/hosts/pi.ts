import path from "node:path";
import { digest, readOptional } from "../install/edits.js";
import type { PlanRequest } from "../install/plan-types.js";
import type { PreparedInstallation } from "../install/operation-types.js";
import type { InstallationState } from "../install/state-types.js";
import { emptyPrepared, optionsFor } from "./shared.js";
import { RUNTIME_VERSION } from "../install/state.js";

const PACKAGE = "@stark-ai/bionic-reading";

export async function planPi(
  request: PlanRequest,
  recordedState: InstallationState | null = null,
): Promise<PreparedInstallation> {
  const prepared = emptyPrepared(request, "renderer");
  const optionsPath = path.join(request.target.configRoot, "bionic-reading.json");
  const before = await readOptional(optionsPath);

  if (request.workflow === "uninstall") {
    const source = recordedState?.effects.find((effect) => effect.kind === "pi-package")?.path;

    if (!source) {
      prepared.publicPlan.conflicts.push({
        code: "missing-native-source",
        target: PACKAGE,
        message: "The exact owned Pi package source is missing from installation state.",
      });

      return prepared;
    }

    if (before)
      {prepared.execution.push({
        kind: "write-file",
        path: optionsPath,
        before,
        after: null,
        owned: true,
      });}
    prepared.execution.push({
      kind: "process",
      executable: "pi",
      args: ["remove", source],
      cwd: request.target.configRoot,
      compensateArgs: ["install", source],
    });
  } else {
    const source = `npm:${PACKAGE}@${RUNTIME_VERSION}`;

    const after = Buffer.from(
      `${JSON.stringify({ enabled: true, ...optionsFor(request) }, null, 2)}\n`,
    );

    if (!before?.equals(after))
      {prepared.execution.push({
        kind: "write-file",
        path: optionsPath,
        before,
        after,
        owned: true,
      });}
    prepared.execution.push({
      kind: "process",
      executable: "pi",
      args: ["install", source],
      cwd: request.target.configRoot,
      compensateArgs: ["remove", source],
    });
  }

  for (const operation of prepared.execution) {
    if (operation.kind === "write-file")
      {prepared.publicPlan.changes.push({
        kind: "owned-file",
        target: operation.path,
        beforeDigest: digest(operation.before),
        afterDigest: digest(operation.after),
        preview: operation.after?.toString("utf8") ?? "Remove owned options",
      });}
    else
      {prepared.publicPlan.changes.push({
        kind: "pi-package",
        target: PACKAGE,
        beforeDigest: null,
        afterDigest: null,
        preview: [operation.executable, ...operation.args].join(" "),
      });}
  }

  return prepared;
}

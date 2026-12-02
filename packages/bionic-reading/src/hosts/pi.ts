import path from "node:path";
import { digest, readOptional } from "../install/edits.js";
import type { PlanRequest, PreparedInstallation } from "../install/types.js";
import { emptyPrepared, optionsFor } from "./shared.js";
import { RUNTIME_VERSION } from "../install/state.js";

const PACKAGE = "@stark-ai/bionic-reading";
export async function planPi(request: PlanRequest): Promise<PreparedInstallation> {
  const prepared = emptyPrepared(request, "renderer");
  const optionsPath = path.join(request.target.configRoot, "bionic-reading.json");
  const before = await readOptional(optionsPath);
  if (request.workflow === "uninstall") {
    if (before)
      prepared.execution.push({
        kind: "write-file",
        path: optionsPath,
        before,
        after: null,
        owned: true,
      });
    prepared.execution.push({
      kind: "process",
      executable: "pi",
      args: ["remove", PACKAGE],
      cwd: request.target.configRoot,
      compensateArgs: ["install", `${PACKAGE}@${RUNTIME_VERSION}`],
    });
  } else {
    const after = Buffer.from(
      `${JSON.stringify({ enabled: true, ...optionsFor(request) }, null, 2)}\n`,
    );
    if (!before?.equals(after))
      prepared.execution.push({
        kind: "write-file",
        path: optionsPath,
        before,
        after,
        owned: true,
      });
    prepared.execution.push({
      kind: "process",
      executable: "pi",
      args: ["install", `${PACKAGE}@${RUNTIME_VERSION}`],
      cwd: request.target.configRoot,
      compensateArgs: ["remove", PACKAGE],
    });
  }
  for (const operation of prepared.execution) {
    if (operation.kind === "write-file")
      prepared.publicPlan.changes.push({
        kind: "owned-file",
        target: operation.path,
        beforeDigest: digest(operation.before),
        afterDigest: digest(operation.after),
        preview: operation.after?.toString("utf8") ?? "Remove owned options",
      });
    else
      prepared.publicPlan.changes.push({
        kind: "pi-package",
        target: PACKAGE,
        beforeDigest: null,
        afterDigest: null,
        preview: [operation.executable, ...operation.args].join(" "),
      });
  }
  return prepared;
}

import path from "node:path";
import { digest, readOptional } from "../install/edits.js";
import type { PlanRequest, PreparedInstallation } from "../install/types.js";
import { createFallbackPrompt } from "../prompt.js";
import { parseObject, setJsonValue } from "../install/json.js";
import { emptyPrepared, optionsFor } from "./shared.js";

export async function planOpenCode(request: PlanRequest): Promise<PreparedInstallation> {
  const prepared = emptyPrepared(request, "prompt");
  const json = path.join(request.target.configRoot, "opencode.json");
  const jsonc = path.join(request.target.configRoot, "opencode.jsonc");
  const strict = await readOptional(json);
  const commented = await readOptional(jsonc);
  if (strict && commented) {
    prepared.publicPlan.conflicts.push({
      code: "config-precedence-ambiguous",
      target: request.target.configRoot,
      message: "Both OpenCode config variants exist; select the effective one explicitly.",
    });
    return prepared;
  }
  const configPath = commented ? jsonc : json;
  const before = commented ?? strict;
  const promptPath = path.resolve(request.target.configRoot, "stark-bionic-reading.md");
  const promptBefore = await readOptional(promptPath);
  if (request.workflow === "uninstall") return prepared;
  const promptAfter = Buffer.from(`${createFallbackPrompt(optionsFor(request))}\n`);
  if (!promptBefore?.equals(promptAfter))
    prepared.execution.push({
      kind: "write-file",
      path: promptPath,
      before: promptBefore,
      after: promptAfter,
      owned: true,
    });
  let source = before?.toString("utf8") ?? '{\n  "instructions": []\n}\n';
  let document: Record<string, unknown>;
  try {
    document = parseObject(source, commented !== null);
  } catch (error) {
    prepared.publicPlan.conflicts.push({
      code:
        error instanceof Error && error.message.startsWith("duplicate-key")
          ? "duplicate-key"
          : "invalid-jsonc",
      target: configPath,
      message: "OpenCode configuration must be valid JSON/JSONC without duplicate keys.",
    });
    prepared.execution.length = 0;
    return prepared;
  }
  if (document.instructions !== undefined && !Array.isArray(document.instructions)) {
    prepared.publicPlan.conflicts.push({
      code: "instructions-not-array",
      target: configPath,
      message: "OpenCode instructions must be an array.",
    });
    prepared.execution.length = 0;
    return prepared;
  }
  const instructions = Array.isArray(document.instructions)
    ? document.instructions.filter((item): item is string => typeof item === "string")
    : [];
  const updated = instructions.includes(promptPath)
    ? source
    : setJsonValue(source, ["instructions"], [...instructions, promptPath]);
  const after = Buffer.from(updated);
  if (!before?.equals(after))
    prepared.execution.push({
      kind: "write-file",
      path: configPath,
      before,
      after,
      owned: before === null,
    });
  for (const operation of prepared.execution)
    if (operation.kind === "write-file")
      prepared.publicPlan.changes.push({
        kind: operation.path === promptPath ? "owned-file" : "json-array-entry",
        target: operation.path,
        beforeDigest: digest(operation.before),
        afterDigest: digest(operation.after),
        preview:
          operation.path === promptPath
            ? "Install owned prompt"
            : `Add ${promptPath} to instructions`,
      });
  return prepared;
}

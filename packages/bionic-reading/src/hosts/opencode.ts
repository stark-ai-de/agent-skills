import path from "node:path";
import { digest, readOptional } from "../install/edits.js";
import type { PlanRequest } from "../install/plan-types.js";
import type { PreparedInstallation } from "../install/operation-types.js";
import type { InstallationState } from "../install/state-types.js";
import { createFallbackPrompt } from "../prompt.js";
import { parseObject, setJsonValue } from "../install/json.js";
import { emptyPrepared, optionsFor } from "./shared.js";

export async function planOpenCode(
  request: PlanRequest,
  recordedState: InstallationState | null = null,
): Promise<PreparedInstallation> {
  const prepared = emptyPrepared(request, "prompt");
  const json = path.join(request.target.configRoot, "opencode.json");
  const jsonc = path.join(request.target.configRoot, "opencode.jsonc");
  const strict = await readOptional(json);
  const commented = await readOptional(jsonc);

  if (request.workflow !== "uninstall" && strict && commented) {
    prepared.publicPlan.conflicts.push({
      code: "config-precedence-ambiguous",
      target: request.target.configRoot,
      message: "Both OpenCode config variants exist; select the effective one explicitly.",
    });

    return prepared;
  }

  const recordedConfig = recordedState?.effects.find(
    (effect) => effect.kind === "json-array-entry",
  )?.path;

  const configPath =
    request.workflow === "uninstall" && recordedConfig ? recordedConfig : commented ? jsonc : json;

  const before =
    configPath === jsonc
      ? commented
      : configPath === json
        ? strict
        : await readOptional(configPath);

  const recordedPrompt = recordedState?.effects.find(
    (effect) => effect.kind === "whole-file",
  )?.path;

  const promptPath =
    request.workflow === "uninstall" && recordedPrompt
      ? recordedPrompt
      : path.resolve(request.target.configRoot, "stark-bionic-reading.md");

  const promptBefore = await readOptional(promptPath);

  if (request.workflow === "uninstall") {
    const configEffect = recordedState?.effects.find(
      (effect) => effect.kind === "json-array-entry" && effect.path === configPath,
    );

    const promptEffect = recordedState?.effects.find(
      (effect) => effect.kind === "whole-file" && effect.path === promptPath,
    );

    if (!configEffect || !promptEffect) {return prepared;}
    if (digest(promptBefore) !== promptEffect.afterDigest) {
      prepared.publicPlan.conflicts.push({
        code: "owned-content-drift",
        target: promptPath,
        message: "The owned OpenCode prompt file was edited after installation.",
      });

      return prepared;
    }

    const source = before?.toString("utf-8") ?? "{}";
    let document: Record<string, unknown>;

    try {
      document = parseObject(source, configPath.endsWith(".jsonc"));
    } catch {
      prepared.publicPlan.conflicts.push({
        code: "invalid-jsonc",
        target: configPath,
        message: "The recorded OpenCode configuration is no longer valid.",
      });

      return prepared;
    }

    const instructions = Array.isArray(document.instructions) ? document.instructions : [];
    const matches = instructions.filter((entry) => entry === promptPath).length;

    if (matches !== 1) {
      prepared.publicPlan.conflicts.push({
        code: "owned-content-drift",
        target: configPath,
        message: "The owned OpenCode instruction entry is missing or duplicated.",
      });

      return prepared;
    }

    const after = Buffer.from(
      setJsonValue(
        source,
        ["instructions"],
        instructions.filter((entry) => entry !== promptPath),
      ),
    );

    prepared.execution.push({
      kind: "write-file",
      path: configPath,
      before,
      after,
      owned: false,
      region: {
        kind: "json-array-entry",
        beforeDigest: configEffect.afterDigest,
        afterDigest: null,
        beforeValue: promptPath,
      },
    }, {
      kind: "write-file",
      path: promptPath,
      before: promptBefore,
      after: null,
      owned: true,
    });
  } else {
    const promptAfter = Buffer.from(`${createFallbackPrompt(optionsFor(request))}\n`);

    if (!promptBefore?.equals(promptAfter))
      {prepared.execution.push({
        kind: "write-file",
        path: promptPath,
        before: promptBefore,
        after: promptAfter,
        owned: true,
      });}
    const source = before?.toString("utf8") ?? '{\n  "instructions": []\n}\n';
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
      {prepared.execution.push({
        kind: "write-file",
        path: configPath,
        before,
        after,
        owned: before === null,
        region: {
          kind: "json-array-entry",
          beforeDigest: null,
          afterDigest: digest(Buffer.from(JSON.stringify(promptPath))),
          afterValue: promptPath,
        },
      });}
  }

  for (const operation of prepared.execution)
    {if (operation.kind === "write-file")
      prepared.publicPlan.changes.push({
        kind: operation.path === promptPath ? "owned-file" : "json-array-entry",
        target: operation.path,
        beforeDigest: operation.region?.beforeDigest ?? digest(operation.before),
        afterDigest: operation.region?.afterDigest ?? digest(operation.after),
        preview:
          request.workflow === "uninstall"
            ? operation.path === promptPath
              ? "Remove unchanged owned OpenCode prompt"
              : `Remove ${promptPath} from instructions`
            : operation.path === promptPath
              ? "Install owned prompt"
              : `Add ${promptPath} to instructions`,
      });}
  return prepared;
}

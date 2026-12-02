import path from "node:path";
import { digest, readOptional } from "../install/edits.js";
import type { PlanRequest, PreparedInstallation } from "../install/types.js";
import { createFallbackPrompt } from "../prompt.js";
import { parseObject, setJsonValue } from "../install/json.js";
import { emptyPrepared, optionsFor } from "./shared.js";

const STYLE = "stark-bionic-reading";
export async function planClaudeCode(request: PlanRequest): Promise<PreparedInstallation> {
  const prepared = emptyPrepared(request, "prompt");
  const settingsPath = path.join(request.target.configRoot, "settings.json");
  const stylePath = path.join(request.target.configRoot, "output-styles", `${STYLE}.md`);
  const settingsBefore = await readOptional(settingsPath);
  let settings: Record<string, unknown> = {};
  try {
    settings = settingsBefore ? parseObject(settingsBefore.toString("utf8"), false) : {};
  } catch (error) {
    prepared.publicPlan.conflicts.push({
      code:
        error instanceof Error && error.message.startsWith("duplicate-key")
          ? "duplicate-key"
          : "invalid-json",
      target: settingsPath,
      message: "Claude settings must be valid strict JSON without duplicate keys.",
    });
    return prepared;
  }
  if (
    request.workflow !== "uninstall" &&
    typeof settings.outputStyle === "string" &&
    settings.outputStyle !== "default" &&
    settings.outputStyle !== STYLE
  ) {
    prepared.publicPlan.conflicts.push({
      code: "style-conflict",
      target: settingsPath,
      message: `The active output style is ${settings.outputStyle}; explicit replacement approval is required.`,
    });
    return prepared;
  }
  const styleBefore = await readOptional(stylePath);
  if (request.workflow === "uninstall") {
    if (settings.outputStyle === STYLE) {
      const after = Buffer.from(
        setJsonValue(settingsBefore?.toString("utf8") ?? "{}", ["outputStyle"], undefined),
      );
      prepared.execution.push({
        kind: "write-file",
        path: settingsPath,
        before: settingsBefore,
        after,
        owned: false,
      });
    }
    if (styleBefore)
      prepared.execution.push({
        kind: "write-file",
        path: stylePath,
        before: styleBefore,
        after: null,
        owned: true,
      });
  } else {
    const styleAfter = Buffer.from(
      `---\nname: ${STYLE}\nkeep-coding-instructions: true\n---\n\n${createFallbackPrompt(optionsFor(request))}\n`,
    );
    if (!styleBefore?.equals(styleAfter))
      prepared.execution.push({
        kind: "write-file",
        path: stylePath,
        before: styleBefore,
        after: styleAfter,
        owned: true,
      });
    const settingsAfter = Buffer.from(
      setJsonValue(settingsBefore?.toString("utf8") ?? "{}", ["outputStyle"], STYLE),
    );
    if (!settingsBefore?.equals(settingsAfter))
      prepared.execution.push({
        kind: "write-file",
        path: settingsPath,
        before: settingsBefore,
        after: settingsAfter,
        owned: settingsBefore === null,
      });
  }
  for (const operation of prepared.execution)
    if (operation.kind === "write-file")
      prepared.publicPlan.changes.push({
        kind: operation.path === stylePath ? "owned-file" : "json-value",
        target: operation.path,
        beforeDigest: digest(operation.before),
        afterDigest: digest(operation.after),
        preview:
          operation.path === stylePath
            ? "Install owned output style"
            : `Set outputStyle to ${STYLE}`,
      });
  return prepared;
}

import path from "node:path";
import { RETIRED_OPENAI_ADAPTER_TARGET } from "./plugin-projections.mjs";

export const assertWritableOpenAiTarget = function assertWritableOpenAiTarget(root, target) {
  if (Object(target) === target || String(target) !== target || !target.trim()) {
    throw new Error(
      "OpenAI adapter sync requires an explicit --target; the adapter is not a committed repository tree",
    );
  }

  const resolvedRoot = path.resolve(root);
  const resolved = path.resolve(resolvedRoot, target.trim());
  const adaptersRoot = path.resolve(resolvedRoot, "adapters");

  if (resolved === adaptersRoot || resolved.startsWith(`${adaptersRoot}${path.sep}`)) {
    throw new Error(
      `refusing to materialize ${RETIRED_OPENAI_ADAPTER_TARGET}; use pnpm run validate:openai-plugin or pnpm run package:openai-plugin`,
    );
  }
};

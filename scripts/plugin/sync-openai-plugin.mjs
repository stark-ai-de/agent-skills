import { projectionArguments } from "../lib/plugin-cli-arguments.mjs";
import { writeStderr } from "../lib/cli-output.mjs";
import process from "node:process";

import { RETIRED_OPENAI_ADAPTER_TARGET } from "../lib/plugin-projections.mjs";
import { syncOpenAiProjection } from "../lib/openai-projection.mjs";

try {
  const options = projectionArguments(process.argv.slice(2));

  if (options.target) {
    const result = syncOpenAiProjection(options);

    if (result.drift.length > 0) {
      writeStderr([
        "OpenAI adapter projection drift:",
        ...result.drift.map((drift) => `- ${drift}`),
      ]);
      process.exitCode = 1;
    } else {
      console.log(
        `${options.check ? "OpenAI adapter projection is up to date" : "Synchronized OpenAI adapter projection"}: ${result.target}`,
      );
    }
  } else {
    writeStderr([
      `The OpenAI adapter is not a committed tree (${RETIRED_OPENAI_ADAPTER_TARGET} is retired). Use:`,
      "  pnpm run validate:openai-plugin",
      "  pnpm run package:openai-plugin",
    ]);
    process.exitCode = 1;
  }
} catch (error) {
  writeStderr([`OpenAI adapter sync failed: ${error.message}`]);
  process.exitCode = 1;
}

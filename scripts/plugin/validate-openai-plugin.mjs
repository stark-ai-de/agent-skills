import { rootArgument } from "../lib/plugin-cli-arguments.mjs";
import { writeStderr } from "../lib/cli-output.mjs";
import path from "node:path";
import process from "node:process";

import { compareTrees } from "../lib/plugin-projections.mjs";
import { validateOpenAiListing } from "../lib/openai-contract.mjs";
import {
  assertWritableOpenAiTarget,
  readOpenAiListing,
  validateOpenAiProjection,
  withOpenAiStage,
} from "../lib/openai-projection.mjs";

function parseArgs(argv) {
  const root = rootArgument(argv);
  const targetIndex = argv.indexOf("--target");
  return {
    root,
    target: targetIndex === -1 ? undefined : path.resolve(root, argv[targetIndex + 1]),
  };
}

try {
  const { root, target } = parseArgs(process.argv.slice(2));
  if (target) assertWritableOpenAiTarget(root, target);
  const listingResult = validateOpenAiListing(root);
  const errors = [...listingResult.errors];
  const listing = listingResult.listing ?? readOpenAiListing(root);
  const bundle = listingResult.bundle;
  withOpenAiStage(root, (staged) => {
    const targetRoot = target ?? staged.stage;
    const validation = validateOpenAiProjection({
      root,
      targetRoot,
      bundle,
      listing,
    });
    errors.push(...validation.errors);
    if (target) {
      errors.push(
        ...compareTrees(staged.stage, target).map((item) => `OpenAI adapter drift: ${item}`),
      );
    }
  });

  if (errors.length > 0) {
    writeStderr([
      "OpenAI adapter validation errors:",
      ...[...new Set(errors)].map((error) => `- ${error}`),
    ]);
    process.exitCode = 1;
  } else {
    console.log(
      target
        ? "OpenAI adapter projection is valid."
        : "Ephemeral OpenAI adapter projection is valid.",
    );
  }
} catch (error) {
  writeStderr([`OpenAI adapter validation failed: ${error.message}`]);
  process.exitCode = 1;
}

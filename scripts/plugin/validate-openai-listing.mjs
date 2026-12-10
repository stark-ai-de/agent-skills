import { rootArgument } from "../lib/plugin-cli-arguments.mjs";
import process from "node:process";

import { validateOpenAiListing } from "../lib/openai-contract.mjs";

try {
  const result = validateOpenAiListing(rootArgument(process.argv.slice(2)));

  if (result.errors.length > 0) {
    console.error("OpenAI listing validation errors:");

    for (const error of result.errors) {
      console.error(`- ${error}`);
    }

    process.exitCode = 1;
  } else {
    console.log("OpenAI listing source is valid.");
  }
} catch (error) {
  console.error(`OpenAI listing validation failed: ${error.message}`);
  process.exitCode = 1;
}

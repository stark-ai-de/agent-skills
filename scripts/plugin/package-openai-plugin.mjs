import { writeStderr } from "../lib/cli-output.mjs";
import { rootArgument, profileArgument, pathArgument } from "../lib/plugin-cli-arguments.mjs";
import path from "node:path";
import process from "node:process";

import { createDirectoryArchive } from "../lib/projection-archives.mjs";
import { validateOpenAiListing } from "../lib/openai-contract.mjs";
import { validateOpenAiProjection, withOpenAiStage } from "../lib/openai-projection.mjs";
import { openAiProfile } from "../lib/openai-profiles.mjs";

const parseArgs = function parseArgs(argv) {
  const profile = profileArgument(argv);
  const root = rootArgument(argv);

  return {
    root,
    profile,
    output: pathArgument(argv, "--output", () =>
      path.join(root, openAiProfile(root, profile).archive),
    ),
  };
};

try {
  const { root, output, profile } = parseArgs(process.argv.slice(2));
  const listingValidation = validateOpenAiListing(root);

  if (listingValidation.errors.length > 0) {
    throw new Error(listingValidation.errors.join("\n"));
  }

  const result = withOpenAiStage(
    root,
    (staged) => {
      const validation = validateOpenAiProjection({
        root,
        targetRoot: staged.stage,
        bundle: staged.bundle,
        listing: staged.listing,
      });

      if (validation.errors.length > 0) {
        throw new Error(validation.errors.join("\n"));
      }

      return createDirectoryArchive({
        sourceRoot: staged.stage,
        output,
        archiveRoot: "",
      });
    },
    { profile },
  );

  console.log(`Packaged OpenAI ${openAiProfile(root, profile).profile} archive: ${result.output}`);
  console.log(`SHA-256: ${result.sha256}`);
  console.log(`Bytes: ${result.bytes}`);
} catch (error) {
  writeStderr([`OpenAI plugin packaging failed: ${error.message}`]);
  process.exitCode = 1;
}

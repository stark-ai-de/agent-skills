import { syncSkillRuntimes } from "../lib/skill-runtime-projections.mjs";
import { projectionArguments } from "../lib/plugin-cli-arguments.mjs";
import { writeStderr } from "../lib/cli-output.mjs";
import process from "node:process";

import {
  COMMITTED_MARKETPLACE_PATH,
  syncCommittedMarketplace,
} from "../lib/openai-marketplace.mjs";
import { syncPortableProjection } from "../lib/plugin-projections.mjs";

try {
  const options = projectionArguments(process.argv.slice(2));
  const runtimeDrift = syncSkillRuntimes(options.root, { check: options.check });
  const projection = syncPortableProjection(options);

  const marketplace = syncCommittedMarketplace({
    root: options.root,
    check: options.check,
  });

  const drift = [...runtimeDrift, ...projection.drift, ...marketplace.drift];

  if (drift.length > 0) {
    writeStderr(["Portable Agent Plugin projection drift:", ...drift.map((item) => `- ${item}`)]);
    process.exitCode = 1;
  } else if (options.check) {
    console.log(
      `Portable Agent Plugin projection is up to date: ${projection.target}; ${COMMITTED_MARKETPLACE_PATH} matches release policy`,
    );
  } else {
    console.log(`Synchronized portable Agent Plugin projection: ${projection.target}`);
    console.log(
      `Synchronized repository marketplace from release policy: ${COMMITTED_MARKETPLACE_PATH}`,
    );
  }
} catch (error) {
  writeStderr([`Portable Agent Plugin sync failed: ${error.message}`]);
  process.exitCode = 1;
}

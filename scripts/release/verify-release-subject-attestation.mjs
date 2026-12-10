#!/usr/bin/env node
import path from "node:path";
import process from "node:process";
import { parseArgs } from "node:util";

import { verifyReleaseSubjectAttestation } from "../lib/release-subject-attestation.mjs";

try {
  const { values } = parseArgs({
    options: {
      file: { type: "string" },
      repository: { type: "string" },
      "source-revision": { type: "string" },
      tag: { type: "string" },
    },
  });

  if (!values.file) {
    throw new Error("--file is required");
  }

  const document = verifyReleaseSubjectAttestation({
    file: path.resolve(values.file),
    repository: values.repository,
    sourceRevision: values["source-revision"],
    tag: values.tag,
  });

  // Emit only membership from the verified bytes, not a second file read.
  console.log(JSON.stringify(Object.keys(document.optionalPlugins ?? {}).toSorted()));
} catch (error) {
  console.error(`Release subject attestation failed: ${error.message}`);
  process.exitCode = 1;
}

import { readFileSync } from "node:fs";
import { z } from "zod/v4";
import type { Target } from "./target-types.js";

const manifest = z.object({
  schemaVersion: z.literal(1),
  capabilities: z.array(z.object({ agent: z.string(), version: z.string(), evidence: z.string() })),
});

const { capabilities } = manifest.parse(
  JSON.parse(readFileSync(new URL("../../compatibility.json", import.meta.url), "utf-8")),
);

export const supportsHost = (target: Target) =>
  capabilities.some(
    (record) =>
      record.agent === target.agent &&
      record.version === target.version &&
      record.evidence === "native-qualified",
  );

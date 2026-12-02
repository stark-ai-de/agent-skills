import { valid } from "semver";
import { z } from "zod/v4";

const digest = z
  .string()
  .regex(/^[\da-f]{64}$/u)
  .nullable();

const effect = z.object({
  kind: z.enum(["whole-file", "markdown-block", "json-value", "json-array-entry", "pi-package"]),
  path: z.string().min(1),
  beforeDigest: digest,
  afterDigest: digest,
  beforeValue: z.json().optional(),
  afterValue: z.json().optional(),
});

const target = z.object({
  agent: z.enum(["pi", "codex", "opencode", "claude-code"]),
  version: z.string().nullable(),
  configRoot: z.string().min(1),
  scope: z.literal("user"),
  evidence: z.array(z.string()),
});

export const stateHeader = z.object({ schemaVersion: z.number().int() });

export const stateSchema = z.object({
  schemaVersion: z.literal(1),
  installerVersion: z
    .string()
    .regex(/^\d+\.\d+\.\d+(?:-[\w.-]+)?$/u)
    .refine((version) => valid(version) !== null),
  target,
  strategy: z.enum(["renderer", "prompt", "manual"]),
  options: z
    .object({ prefixRatio: z.number().min(0.1).max(0.9), minWordLength: z.number().int().min(2) })
    .nullable(),
  effects: z.array(effect),
  status: z.enum(["installed", "pending"]),
});

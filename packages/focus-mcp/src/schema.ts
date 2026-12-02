import { z } from "zod/v4";

const options = z.strictObject({
  enabled: z.boolean(),
  prefixRatio: z.number().min(0.1).max(0.9),
  minWordLength: z.number().int().min(2),
});

export const input = z.strictObject({
  markdown: z.string(),
  options: options.partial().optional(),
});

export const success = z
  .object({
    schemaVersion: z.literal(1),
    ok: z.literal(true),
    markdown: z.string(),
    options,
    changed: z.boolean(),
    skippedReason: z.enum(["disabled", "unsafe-markdown"]).optional(),
    inputBytes: z.number().int().nonnegative(),
    outputBytes: z.number().int().nonnegative(),
    formatterVersion: z.string(),
    serviceVersion: z.string(),
  })
  .strict();

const failure = z
  .object({
    schemaVersion: z.literal(1),
    ok: z.literal(false),
    error: z
      .object({
        code: z.enum([
          "invalid-input",
          "invalid-options",
          "input-too-large",
          "output-too-large",
          "busy",
          "timeout",
          "unavailable",
        ]),
        message: z.string().max(256),
        retryAfterMs: z.number().int().safe().nonnegative().optional(),
      })
      .strict(),
  })
  .strict();

export const output = z.discriminatedUnion("ok", [success, failure]);

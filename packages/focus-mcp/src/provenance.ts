import { z } from "zod/v4";

export const provenanceSchema = z.object({
  sourceRevision: z.string().min(1),
  lockDigest: z.string().regex(/^sha256:[a-f\d]{64}$/u),
  sdk: z.object({
    server: z.string().min(1),
    node: z.string().min(1),
    extApps: z.string().min(1),
  }),
  ui: z.object({
    uri: z.string().regex(/^ui:\/\/stark-ai-focus\/reader\/\d+\.\d+\.\d+\.html$/u),
    sha256: z.string().regex(/^[a-f\d]{64}$/u),
  }),
});

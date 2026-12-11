import { z } from "zod";

const required = z.string().refine((value) => value.trim().length > 0);

const record = z
  .object({
    tree: required,
    revision: required,
    answer: required,
    caseId: required,
    prompt: required,
    context: z.string(),
    model: required,
    effort: required,
    tools: z.array(required).refine((names) => new Set(names).size === names.length),
  })
  .strict();

const batch = z
  .object({
    version: z.literal(2),
    sample: z.number().int().positive(),
    runs: z.array(record).min(2),
  })
  .strict();

const legacyBatch = z.object({ version: z.literal(1) });

export type Batch = z.infer<typeof batch>;

export type ReviewCase = Pick<Batch["runs"][number], "caseId" | "prompt">;

export class LegacyBatchError extends Error {
  override name = "LegacyBatchError";
}

const sameConditions = (left: Batch["runs"][number], right: Batch["runs"][number]) =>
  left.context === right.context &&
  left.model === right.model &&
  left.effort === right.effort &&
  left.tools.length === right.tools.length &&
  left.tools.every((name) => right.tools.includes(name));

const checkRun = (
  run: Batch["runs"][number],
  reference: Batch["runs"][number],
  revisions: ReadonlyMap<string, string>,
  selected: ReviewCase,
) => {
  if (revisions.get(run.tree) !== run.revision) {
    throw new Error("Unmatched variant IDs or revisions");
  }

  if (run.caseId !== selected.caseId || run.prompt !== selected.prompt) {
    throw new Error("Run does not match the selected case and prompt");
  }

  if (!sameConditions(run, reference)) {
    throw new Error("The run settings do not match");
  }
};

export const parseBatch = (
  json: string,
  revisions: ReadonlyMap<string, string>,
  selected: ReviewCase,
) => {
  const data: unknown = JSON.parse(json);

  if (legacyBatch.safeParse(data).success) {
    throw new LegacyBatchError("Version 1 has no per-run provenance");
  }

  const input = batch.parse(data);
  const [reference] = input.runs;

  if (new Set(input.runs.map(({ tree }) => tree)).size !== input.runs.length) {
    throw new Error("Duplicate variant IDs");
  }

  for (const run of input.runs) {
    checkRun(run, reference, revisions, selected);
  }

  return input;
};

export const blindOrder = (size: number, random = Math.random) => {
  const order = Array.from({ length: size }, (_, index) => index);

  for (let index = size - 1; index > 0; index -= 1) {
    const next = Math.floor(random() * (index + 1));

    [order[index], order[next]] = [order[next], order[index]];
  }

  return order;
};

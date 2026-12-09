import { z } from "zod";

const value = z.string().min(1);

const record = z
  .object({
    tree: value,
    revision: value,
    answer: value,
  })
  .strict();

const batch = z
  .object({
    version: z.literal(1),
    caseId: value,
    prompt: value,
    context: z.string(),
    model: value,
    effort: value,
    tools: z.array(value),
    sample: z.number().int().positive(),
    runs: z.array(record).min(2),
  })
  .strict();

export type Batch = z.infer<typeof batch>;

export const parseBatch = (json: string, revisions: ReadonlyMap<string, string>) => {
  const input = batch.parse(JSON.parse(json));

  const distinct = new Set(input.runs.map((run) => run.tree));

  if (
    distinct.size !== input.runs.length ||
    input.runs.some((run) => revisions.get(run.tree) !== run.revision)
  ) {
    throw new Error("Unmatched variant IDs or revisions");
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

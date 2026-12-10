import { z } from "zod/v4";
import { lineEnding } from "../install/edits.js";

export const layoutSchema = z.object({
  leading: z.enum(["", "\n", "\n\n", "\r\n", "\r\n\r\n"]),
  trailing: z.enum(["\n", "\r\n"]),
  created: z.boolean(),
});

export type BlockLayout = z.infer<typeof layoutSchema>;

interface InsertionLayout {
  leading: string;
  trailing: string;
  created: boolean;
}

export const insertionLayout = (source: string, created: boolean): InsertionLayout => {
  const trailing = lineEnding(source);
  const leading = source.endsWith(trailing) ? trailing : trailing.repeat(2);

  return { leading: source.length ? leading : "", trailing, created };
};

export const removeBlock = (
  source: string,
  block: string,
  layout: BlockLayout | undefined,
): Buffer | null => {
  const index = source.indexOf(block);
  const before = source.slice(0, index);
  const after = source.slice(index + block.length);

  if (!layout) {
    return Buffer.from(before + after);
  }

  const { leading, trailing, created } = layout;
  const left = before.endsWith(leading) ? before.slice(0, before.length - leading.length) : before;
  const right = after.startsWith(trailing) ? after.slice(trailing.length) : after;
  const remaining = Buffer.from(left + right);

  return created && remaining.length === 0 ? null : remaining;
};

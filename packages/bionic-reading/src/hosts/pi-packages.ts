import path from "node:path";
import { z } from "zod/v4";
import { parseObject } from "../install/json.js";
import { readOptional } from "../install/edits.js";

export const PI_PACKAGE = "@stark-ai-de/bionic-reading";
export const piSettingsPath = (directory: string): string => path.join(directory, "settings.json");
const ownedName = /^npm:@stark-ai(?:-de)?\/bionic-reading(?:@|$)/u;

const entry = z.union([
  z.string().transform((source) => ({ source, customized: false })),
  z.object({ source: z.string() }).transform(({ source }) => ({ source, customized: true })),
]);

const settings = z.object({ packages: z.array(entry).default([]) });

export const selectedPiSource = async (directory: string): Promise<string | null> => {
  const bytes = await readOptional(piSettingsPath(directory));

  if (!bytes) {
    return null;
  }

  const parsed = settings.parse(parseObject(bytes.toString("utf-8"), false));
  const matches = parsed.packages.filter((item) => ownedName.test(item.source));
  const [selected] = matches;

  if (matches.length > 1 || selected?.customized === true) {
    throw new Error("Ambiguous or user-customized Pi package declaration.");
  }

  return selected?.source ?? null;
};

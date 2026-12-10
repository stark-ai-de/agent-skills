import path from "node:path";
import { z } from "zod/v4";
import { readOptional } from "../install/edits.js";
import { parseObject } from "../install/json.js";
import type { Target } from "../install/target-types.js";
import type { InstallationState } from "../install/state-types.js";
import type { Conflict } from "../install/plan-types.js";

const shadow = (target: string, message: string): Conflict => ({
  code: "shadowed",
  target,
  message,
});

const detectCodex = async (
  target: Target,
  state: InstallationState | null,
): Promise<Conflict | undefined> => {
  const block = state?.effects.find((effect) => effect.kind === "markdown-block");

  if (!block) {
    return undefined;
  }

  const override = path.join(target.configRoot, "AGENTS.override.md");
  const content = await readOptional(override);

  const selected =
    (content?.toString("utf-8").trim() ?? "") === ""
      ? path.join(target.configRoot, "AGENTS.md")
      : override;

  if (selected !== block.path) {
    return shadow(
      selected,
      "Codex now selects a different personal instruction file from the one configured at setup.",
    );
  }

  return undefined;
};

const detectClaude = async (directory: string): Promise<Conflict | undefined> => {
  const files = ["settings.local.json", "settings.json"].map((name) => path.join(directory, name));

  const documents = await Promise.all(
    files.map(async (file) => ({ file, bytes: await readOptional(file) })),
  );

  for (const { file, bytes } of documents) {
    if (!bytes) {
      continue;
    }

    const settings = z
      .object({ outputStyle: z.string().optional() })
      .parse(parseObject(bytes.toString("utf-8"), false));

    if (settings.outputStyle !== undefined) {
      if (settings.outputStyle !== "stark-bionic-reading") {
        return shadow(file, "The project selects a different Claude output style.");
      }

      break;
    }
  }

  const style = path.join(directory, "output-styles", "stark-bionic-reading.md");

  if (await readOptional(style)) {
    return shadow(style, "A project output style overrides the personal Bionic style.");
  }

  return undefined;
};

const packageEntry = z.union([
  z.string(),
  z.object({ source: z.string() }).transform((item) => item.source),
]);

const detectPi = async (directory: string): Promise<Conflict | undefined> => {
  const file = path.join(directory, "settings.json");
  const bytes = await readOptional(file);

  if (!bytes) {
    return undefined;
  }

  const settings = z
    .object({ packages: z.array(packageEntry).default([]) })
    .parse(parseObject(bytes.toString("utf-8"), false));

  if (
    settings.packages.some((source) =>
      /^npm:@stark-ai(?:-de)?\/bionic-reading(?:@|$)/u.test(source),
    )
  ) {
    return shadow(file, "The project declares its own Bionic Pi package.");
  }

  return undefined;
};

export const precedenceConflict = async (
  target: Target,
  state: InstallationState | null,
  cwd = process.cwd(),
): Promise<Conflict | undefined> => {
  try {
    if (target.agent === "codex") {
      return await detectCodex(target, state);
    }

    const directory = path.resolve(cwd, target.agent === "pi" ? ".pi" : ".claude");

    if (directory === target.configRoot) {
      return undefined;
    }

    if (target.agent === "pi") {
      return await detectPi(directory);
    }

    if (target.agent === "claude-code") {
      return await detectClaude(directory);
    }
  } catch {
    return {
      code: "unverified-precedence",
      target: cwd,
      message: "Applicable host settings could not be read or validated.",
    };
  }

  return undefined;
};

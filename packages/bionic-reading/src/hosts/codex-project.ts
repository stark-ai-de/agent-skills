import { stat } from "node:fs/promises";
import path from "node:path";
import { parse } from "smol-toml";
import { z } from "zod/v4";
import { readOptional } from "../install/edits.js";

const config = z.object({
  model_instructions_file: z.string().default(""),
  project_doc_max_bytes: z.number().int().nonnegative().optional(),
  project_doc_fallback_filenames: z.array(z.string()).optional(),
});

const statOptional = async (file: string) => {
  try {
    return await stat(file);
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      return null;
    }

    throw error;
  }
};

const projectDirectories = async (directory: string, trail: string[] = []): Promise<string[]> => {
  const ancestors = [directory, ...trail];
  const parent = path.dirname(directory);

  if (await statOptional(path.join(directory, ".git"))) {
    return ancestors;
  }

  if (parent === directory) {
    return ancestors.slice(-1);
  }

  return await projectDirectories(parent, ancestors);
};

const projectFile = async (directory: string, names: string[]) => {
  const candidates = names.filter(
    (name) => name !== "" && path.basename(name) === name && name !== "..",
  );

  const files = await Promise.all(
    candidates.map(async (name) => {
      const file = path.join(directory, name);
      const info = await statOptional(file);

      return info?.isFile() === true ? { file, bytes: info.size } : undefined;
    }),
  );

  return files.find((entry) => entry !== undefined && entry.bytes > 0);
};

const readSettings = async (file: string) => {
  const bytes = await readOptional(file);

  return config.parse(bytes ? parse(bytes.toString("utf-8")) : {});
};

const projectConfigChecks = async (directories: string[]) => {
  const hints = await Promise.all(
    directories.map(async (directory) => {
      const file = path.join(directory, ".codex", "config.toml");
      const info = await statOptional(file);

      return info?.isFile() === true
        ? `A project configuration exists at ${file}. Check project trust and the effective project_doc_max_bytes, fallback filenames and model_instructions_file in this session.`
        : undefined;
    }),
  );

  return hints.filter((hint) => hint !== undefined);
};

export const codexProjectChecks = async (
  profile: string,
  cwd = process.cwd(),
): Promise<string[]> => {
  try {
    const settings = await readSettings(path.join(profile, "config.toml"));
    const directories = await projectDirectories(cwd);
    const checks = await projectConfigChecks(directories);

    if (settings.model_instructions_file !== "") {
      checks.push(
        "A personal model_instructions_file is configured. Check its interaction with the personal instructions in a fresh Codex session.",
      );
    }

    const names = [
      "AGENTS.override.md",
      "AGENTS.md",
      ...(settings.project_doc_fallback_filenames ?? []),
    ];

    const files = await Promise.all(
      directories.map(async (directory) => await projectFile(directory, names)),
    );

    const present = files.filter((entry) => entry !== undefined);
    const total = present.reduce((sum, entry) => sum + entry.bytes, 0);
    const limit = settings.project_doc_max_bytes ?? 32_768;

    if (present.length) {
      checks.push(
        `Review project instruction precedence in a fresh session from ${cwd}. Project instruction files: ${present.map((entry) => entry.file).join(", ")}.`,
      );
    }

    if (total > limit) {
      checks.push(
        `Project instructions total ${total} bytes and exceed the personal project-document budget of ${limit} bytes. Verify which project instructions reach the session.`,
      );
    }

    return checks;
  } catch {
    return [
      "The Codex instruction layers could not be fully inspected. Check the effective configuration and project instructions from this directory in a fresh session.",
    ];
  }
};

import { execFileSync } from "node:child_process";
import { statSync } from "node:fs";
import path from "node:path";

interface SkillSourceDates {
  modifiedAt: string;
  publishedAt: string;
}

export const sourceDates = function sourceDates(
  repoRoot: string,
  sourcePath: string,
): SkillSourceDates {
  const fallback = statSync(path.join(repoRoot, sourcePath)).mtime.toISOString();

  try {
    const log = execFileSync("git", ["log", "--format=%cI", "--", sourcePath], {
      cwd: repoRoot,
      encoding: "utf-8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();

    if (!log) {
      return { modifiedAt: fallback, publishedAt: fallback };
    }

    const dates = log
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);

    return {
      modifiedAt: dates[0] ?? fallback,
      publishedAt: dates.at(-1) ?? fallback,
    };
  } catch {
    return { modifiedAt: fallback, publishedAt: fallback };
  }
};

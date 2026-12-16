import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";

import { repoUrl } from "./repository-links";
import type { CatalogSkill, SkillKind } from "./skill-catalog-types";
import { buildSkillTree } from "./skill-file-tree";
import { parseSkillFrontmatter } from "./skill-frontmatter";
import {
  installCommandsFor,
  supportedInstallHostsFor,
  targetRuntimeForCategory,
} from "./skill-installation";
import { firstMarkdownHeading, summarizeDescription } from "./skill-markdown";
import { readSkillPresentation } from "./skill-presentation";

const normalizePath = function normalizePath(value: string) {
  return value.split(path.sep).join("/");
};

const publicEvalLinks = function publicEvalLinks(repoRoot: string, name: string) {
  const relativePath = normalizePath(path.join("skill-evals", name, "README.md"));
  const fullPath = path.join(repoRoot, relativePath);

  if (!existsSync(fullPath)) {
    return { evalPath: undefined, evalUrl: undefined };
  }

  return { evalPath: relativePath, evalUrl: repoUrl(relativePath) };
};

const categoryFromPath = function categoryFromPath(kind: SkillKind, sourcePath: string) {
  const segments = sourcePath.split("/");

  return kind === "public" ? segments[1] : segments[2];
};

export const toTitleCase = function toTitleCase(value: string): string {
  return value
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
};

export const readSkillFile = async function readSkillFile(
  repoRoot: string,
  kind: SkillKind,
  relativePath: string,
): Promise<CatalogSkill> {
  const sourcePath = normalizePath(relativePath);
  const fullPath = path.join(repoRoot, sourcePath);
  const raw = await readFile(fullPath, "utf-8");

  const { content, name, description, metadata, compatibility, license } = parseSkillFrontmatter(
    raw,
    sourcePath,
  );

  const category = metadata.category ?? categoryFromPath(kind, sourcePath);
  const targetRuntime = targetRuntimeForCategory(category);
  const defaultInstallHost = targetRuntime ?? "codex";
  const supportedInstallHosts = supportedInstallHostsFor(name, kind, targetRuntime);
  const skillDir = path.dirname(sourcePath);
  const fileTree = buildSkillTree(repoRoot, skillDir);
  const openAiMetadataPath = normalizePath(path.join(skillDir, "agents/openai.yaml"));
  const hasOpenAiMetadata = existsSync(path.join(repoRoot, openAiMetadataPath));
  const evaluation = publicEvalLinks(repoRoot, name);
  const presentation = await readSkillPresentation({ repoRoot, sourcePath, name, kind, content });

  return {
    body: content,
    category,
    categoryLabel: toTitleCase(category),
    compatibility,
    defaultInstallHost,
    description,
    ...presentation,
    ...evaluation,
    fileTree,
    featured: kind === "public" && name === "jev-capability-advisor",
    hasOpenAiMetadata,
    installCommands: installCommandsFor(kind, name, defaultInstallHost, supportedInstallHosts),
    kind,
    license: license ?? "Unspecified",
    metadata,
    name,
    openAiMetadataPath: hasOpenAiMetadata ? openAiMetadataPath : undefined,
    openAiMetadataUrl: hasOpenAiMetadata ? repoUrl(openAiMetadataPath) : undefined,
    sourcePath,
    sourceUrl: repoUrl(sourcePath),
    summary: summarizeDescription(description),
    supportedInstallHosts,
    targetRuntime,
    title: firstMarkdownHeading(content) ?? toTitleCase(name),
    version: metadata.version,
  } satisfies CatalogSkill;
};

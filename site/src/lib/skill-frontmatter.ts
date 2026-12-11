import path from "node:path";

import matter from "gray-matter";
import { z } from "astro/zod";

export interface SkillMetadata {
  author?: string;
  category?: string;
  internal?: boolean;
  version?: string;
}

interface SkillFrontmatter {
  content: string;
  name: string;
  description: string;
  metadata: SkillMetadata;
  compatibility?: string;
  license?: string;
}

interface RawSkillMetadata {
  author?: unknown;
  category?: unknown;
  internal?: unknown;
  version?: unknown;
}

const isMetadataObject = function isMetadataObject(value: unknown): value is RawSkillMetadata {
  return typeof value === "object" && value !== null && !Array.isArray(value);
};

const optionalText = z
  .string()
  .transform((value) => value.trim() || undefined)
  .optional()
  .catch(undefined);

const parseMetadata = function parseMetadata(value: RawSkillMetadata): SkillMetadata {
  return {
    ...value,
    author: optionalText.parse(value.author),
    category: optionalText.parse(value.category),
    internal: Boolean(value.internal),
    version: optionalText.parse(value.version),
  };
};

export const parseSkillFrontmatter = function parseSkillFrontmatter(
  raw: string,
  sourcePath: string,
): SkillFrontmatter {
  const parsed = matter(raw);
  const { content, data } = parsed;
  const metadata = isMetadataObject(data.metadata) ? parseMetadata(data.metadata) : {};
  const name = optionalText.parse(data.name);

  if (name === undefined) {
    throw new Error(`Missing frontmatter name in ${sourcePath}`);
  }

  const folderName = path.basename(path.dirname(sourcePath));

  if (name !== folderName) {
    throw new Error(`Skill name ${name} does not match folder ${folderName}`);
  }

  const description = optionalText.parse(data.description);

  if (description === undefined) {
    throw new Error(`Missing frontmatter description in ${sourcePath}`);
  }

  const compatibility = optionalText.parse(data.compatibility);

  return {
    content,
    name,
    description,
    metadata,
    compatibility,
    license: optionalText.parse(data.license),
  };
};

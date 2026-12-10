import type { SkillMetadata } from "./skill-frontmatter";
import type {
  SkillInstallCommand,
  SkillInstallHost,
  SkillTargetRuntime,
} from "./skill-installation-types";

export type SkillKind = "public" | "incubator";

export interface CatalogSkill {
  body: string;
  category: string;
  categoryLabel: string;
  compatibility?: string;
  defaultInstallHost: SkillInstallHost;
  description: string;
  documentationPath?: string;
  documentationUrl?: string;
  evalPath?: string;
  evalUrl?: string;
  fileTree: SkillTreeNode;
  featured: boolean;
  hasOpenAiMetadata: boolean;
  html: string;
  installCommands: SkillInstallCommand[];
  kind: SkillKind;
  license: string;
  metadata: SkillMetadata;
  modifiedAt: string;
  name: string;
  openAiMetadataPath?: string;
  openAiMetadataUrl?: string;
  publishedAt: string;
  sourcePath: string;
  sourceUrl: string;
  summary: string;
  supportedInstallHosts: SkillInstallHost[];
  targetRuntime?: SkillTargetRuntime;
  title: string;
  version?: string;
}

export interface SkillTreeNode {
  children?: SkillTreeNode[];
  kind: "directory" | "file";
  name: string;
  path: string;
  url: string;
}

export interface CategoryGroup {
  category: string;
  label: string;
  skills: CatalogSkill[];
}

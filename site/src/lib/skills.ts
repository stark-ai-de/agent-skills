import { existsSync } from "node:fs";
import path from "node:path";

import fg from "fast-glob";

import { readSkillFile, toTitleCase } from "./skill-catalog-entry";
import type { CatalogSkill, CategoryGroup, SkillKind } from "./skill-catalog-types";
import { assertCrossHostInstallMatrix } from "./skill-installation";

const cwd = process.cwd();

const repoRoot =
  existsSync(path.join(cwd, "skills")) && existsSync(path.join(cwd, "incubator"))
    ? cwd
    : path.resolve(cwd, "..");

const compareSkillNames = function compareSkillNames(a: CatalogSkill, b: CatalogSkill) {
  return a.name.localeCompare(b.name);
};

const assertUniqueSlugs = function assertUniqueSlugs(kind: SkillKind, skills: CatalogSkill[]) {
  const seen = new Set<string>();

  for (const skill of skills) {
    if (seen.has(skill.name)) {
      throw new Error(`Duplicate ${kind} skill route for ${skill.name}`);
    }

    seen.add(skill.name);
  }
};

const readSkills = async function readSkills(kind: SkillKind) {
  const sourceRoot = kind === "public" ? "skills" : "incubator/skills";

  const files = await fg(`${sourceRoot}/**/SKILL.md`, {
    cwd: repoRoot,
    onlyFiles: true,
    dot: false,
  });

  const skills = await Promise.all(
    files.toSorted().map((file) => readSkillFile(repoRoot, kind, file)),
  );

  assertUniqueSlugs(kind, skills);

  if (kind === "public") {
    assertCrossHostInstallMatrix(skills);
  }

  return skills.toSorted(compareSkillNames);
};

export const getPublicSkills = async function getPublicSkills(): Promise<CatalogSkill[]> {
  return readSkills("public");
};

export const getIncubatorSkills = async function getIncubatorSkills(): Promise<CatalogSkill[]> {
  return readSkills("incubator");
};

export const getAllSkills = async function getAllSkills(): Promise<CatalogSkill[]> {
  const [publicSkills, incubatorSkills] = await Promise.all([
    getPublicSkills(),
    getIncubatorSkills(),
  ]);

  return [...publicSkills, ...incubatorSkills];
};

export const groupByCategory = function groupByCategory(skills: CatalogSkill[]): CategoryGroup[] {
  const groups = new Map<string, CatalogSkill[]>();

  for (const skill of skills) {
    const group = groups.get(skill.category) ?? [];
    group.push(skill);

    groups.set(skill.category, group);
  }

  return [...groups.entries()]
    .map(([category, groupedSkills]): CategoryGroup => ({
      category,
      label: toTitleCase(category),
      skills: groupedSkills.toSorted(compareSkillNames),
    }))
    .toSorted((a, b) => a.label.localeCompare(b.label));
};

export const collectionLabel = function collectionLabel(kind: SkillKind): string {
  return kind === "public" ? "Public catalog" : "Incubator";
};

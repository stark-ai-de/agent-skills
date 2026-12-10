export const parseSkillText = (text, rel, errors) => {
  if (!text) {
    return null;
  }

  const match = /^---\n(?<frontmatter>[\s\S]*?)\n---/u.exec(text);

  if (!match) {
    errors.push(`${rel}: missing YAML frontmatter`);

    return null;
  }

  const { frontmatter } = match.groups;

  return {
    internal: /^\s+internal:\s*(?:true|"true"|'true')\s*$/mu.test(frontmatter),
    name: /^name:\s*["']?(?<value>[^"'\n]+)["']?$/mu.exec(frontmatter)?.groups.value.trim() ?? rel,
    version: /^\s+version:\s*["']?(?<value>[^"'\n]+)["']?$/mu
      .exec(frontmatter)
      ?.groups.value.trim(),
  };
};

const skillFileFor = (changedFile) => {
  const match = /^(?<directory>skills\/[^/]+\/[^/]+)\//u.exec(changedFile);

  return match ? `${match.groups.directory}/SKILL.md` : null;
};

export const uniqueSkillFiles = (files) =>
  [...new Set(files.map(skillFileFor).filter(Boolean))].toSorted();

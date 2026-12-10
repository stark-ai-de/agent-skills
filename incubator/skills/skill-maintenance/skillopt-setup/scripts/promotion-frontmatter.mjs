export const splitFrontmatter = function splitFrontmatter(text) {
  const match = text.match(/^---\n(?<fields>[\s\S]*?)\n---\n?/u);

  return match
    ? { frontmatter: match.groups.fields, body: text.slice(match[0].length) }
    : { frontmatter: null, body: text };
};

const parseTopLevelFrontmatter = function parseTopLevelFrontmatter(frontmatter) {
  const data = {};

  if (!frontmatter) {
    return data;
  }

  for (const line of frontmatter.split("\n")) {
    if (/^\s/u.test(line)) {
      continue;
    }

    const i = line.indexOf(":");

    if (i === -1) {
      continue;
    }

    data[line.slice(0, i).trim()] = line
      .slice(i + 1)
      .trim()
      .replaceAll(/^["']|["']$/gu, "");
  }

  return data;
};

export const updateVersion = function updateVersion(frontmatter, version) {
  if (!version) {
    return frontmatter;
  }

  if (!/^\d+\.\d+\.\d+$/u.test(version)) {
    throw new Error("--version must use x.y.z semver");
  }

  if (!/^\s+version:\s*["']?[^"'\n]+["']?\s*$/mu.test(frontmatter)) {
    throw new Error("Cannot update promoted skill version because metadata.version was not found");
  }

  return frontmatter.replace(
    /^(?<prefix>\s+version:\s*)["']?[^"'\n]+["']?\s*$/mu,
    `$<prefix>"${version}"`,
  );
};

export const frontmatterRejections = function frontmatterRejections(candidate, original) {
  if (!candidate || candidate.trim() === original.trim()) {
    return [];
  }

  const topOriginal = parseTopLevelFrontmatter(original);
  const topCandidate = parseTopLevelFrontmatter(candidate);
  const reasons = [];

  for (const key of ["name", "description", "license"]) {
    if (topCandidate[key] && topCandidate[key] !== topOriginal[key]) {
      reasons.push(`candidate changes frontmatter field ${key}`);
    }
  }

  return reasons.length
    ? reasons
    : ["candidate includes frontmatter; adoption preserves the original frontmatter instead"];
};

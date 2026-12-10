const tools = ["Oxlint", "Oxfmt", "Knip", "jscpd", "Dependency Cruiser"];
const scripts = ["check", "check:changed", "report", "fix", "doctor"];

export const sharedQualityContractErrors = (guide, skill) => {
  const errors = [];

  for (const { file, text } of [guide, skill]) {
    const selectors = [...text.matchAll(/"@servrox\/code-quality":\s*"(?<selector>[^"]+)"/gu)];

    if (selectors.length !== 1 || selectors[0].groups.selector !== "latest") {
      errors.push(
        `${file}: use npm latest in the manifest and the qualified release in the lockfile`,
      );
    }
  }

  for (const tool of tools) {
    if (!skill.text.includes(tool)) {
      errors.push(`${skill.file}: missing standard check ${tool}`);
    }
  }

  for (const script of scripts) {
    if (!skill.text.includes(`\`quality:${script}\``)) {
      errors.push(`${skill.file}: missing standard root script quality:${script}`);
    }
  }

  return errors;
};

const SKILL_FIELDS = [
  "name",
  "description",
  "displayName",
  "shortDescription",
  "defaultPrompt",
  "portalGlyph",
];

const compareSkillFields = (expected, actual, errors) => {
  for (const field of SKILL_FIELDS) {
    const expectedValue = JSON.stringify(expected[field]);
    const actualValue = JSON.stringify(actual[field]);

    if (expectedValue !== actualValue) {
      errors.push(
        `[DIR-001] skill ${expected.name} ${field} mismatch: repository ${expectedValue} vs directory ${actualValue}`,
      );
    }
  }
};

export const checkDirectorySkills = (expected, actual, errors) => {
  const expectedNames = JSON.stringify(expected.map((skill) => skill.name));
  const actualNames = JSON.stringify(actual.map((skill) => skill.name));

  if (expectedNames !== actualNames) {
    errors.push(
      `[DIR-001] skill names mismatch: repository ${expectedNames} vs directory ${actualNames}`,
    );

    return;
  }

  for (const [index, skill] of expected.entries()) {
    compareSkillFields(skill, actual[index], errors);
  }
};

export const checkSkillsOnly = (configuration, errors) => {
  const servers = configuration?.mcpServers;

  if (!Array.isArray(servers) || servers.length !== 0) {
    errors.push(
      `[DIR-001] directory mcp_servers must be [] for a skills-only plugin, got ${JSON.stringify(servers)}`,
    );
  }

  const manifest = configuration?.appManifest;

  if (manifest !== null) {
    errors.push(
      `[DIR-001] directory app_manifest must be null for a skills-only plugin, got ${JSON.stringify(manifest)}`,
    );
  }
};

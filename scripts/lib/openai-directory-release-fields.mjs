import { asString, sortSkillRecords } from "./openai-directory-skill-records.mjs";

const asObject = (value) => (value !== null && Object(value) === value ? value : undefined);

const normalizeSkillRecord = (skill) => {
  const skillInterface = skill?.interface;

  return {
    name: asString(skill?.name),
    description: asString(skill?.description),
    displayName: asString(skillInterface?.display_name),
    shortDescription: asString(skillInterface?.short_description),
    defaultPrompt: asString(skillInterface?.default_prompt),
    portalGlyph: asString(skillInterface?.iconography),
  };
};

const skillsOnlyFields = (release) => ({
  mcpServers: Array.isArray(release?.mcp_servers) ? release.mcp_servers : undefined,
  appManifest: Object.hasOwn(release ?? {}, "app_manifest") ? release.app_manifest : undefined,
});

export const directoryReleaseFields = (document) => {
  const release = asObject(document)?.release;
  const iface = asObject(release)?.interface;
  const skills = Array.isArray(release?.skills) ? release.skills : [];
  const skillRecords = sortSkillRecords(skills.map(normalizeSkillRecord));

  return { release, iface, skillRecords, skillsOnly: skillsOnlyFields(release) };
};

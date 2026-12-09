import path from "node:path";
import { chatgptPluginIdFromUrl } from "./openai-directory-urls.mjs";
import { pluginIdentityFromListing } from "./openai-directory-identities.mjs";
import { loadValidatedBundle } from "./bundle-contract.mjs";
import {
  asString,
  readSkillDescription,
  readSkillInterface,
  sortSkillRecords,
} from "./openai-directory-skill-records.mjs";
import { readOpenAiListing } from "./openai-listing.mjs";

export const expectedSkillRecords = function expectedSkillRecords(root, listing) {
  const resolvedRoot = path.resolve(root);
  const bundle = loadValidatedBundle(resolvedRoot);

  const listedByName = new Map(
    (Array.isArray(listing?.skills) ? listing.skills : []).map((skill) => [skill.name, skill]),
  );

  return sortSkillRecords(
    bundle.skills.map((entry) => {
      const skillRoot = path.join(resolvedRoot, entry.source);
      const listed = listedByName.get(entry.name);
      const skillInterface = readSkillInterface(skillRoot);

      return {
        name: entry.name,
        description: readSkillDescription(skillRoot),
        displayName: skillInterface.displayName,
        shortDescription: skillInterface.shortDescription,
        defaultPrompt: skillInterface.defaultPrompt,
        portalGlyph: asString(listed?.portalGlyph),
      };
    }),
  );
};

export const expectedDirectoryIdentity = function expectedDirectoryIdentity(root) {
  const listing = readOpenAiListing(root);

  return {
    pluginId: chatgptPluginIdFromUrl(listing.plugin?.urls?.chatgptPlugin),
    ...pluginIdentityFromListing(listing),
    skillRecords: expectedSkillRecords(root, listing),
    skillsOnly: {
      mcpServers: [],
      appManifest: null,
    },
  };
};

import fs from "node:fs";
import path from "node:path";
import { load as parseYaml } from "js-yaml";
import { PORTAL_GLYPHS } from "./openai-directory-policy.mjs";

const checkMetadataRouting = (root, entry, listed, errors) => {
  try {
    const metadata = parseYaml(
      fs.readFileSync(path.join(root, entry.source, "agents", "openai.yaml"), "utf-8"),
    );

    if (
      JSON.stringify(metadata.policy?.products) !== JSON.stringify(listed.products) ||
      metadata.policy?.allow_implicit_invocation !== listed.allowImplicitInvocation
    ) {
      errors.push(`listing.skills.${entry.name} routing does not match agents/openai.yaml`);
    }
  } catch {
    // The detailed metadata error is emitted by validateOpenAiYaml.
  }
};

const checkSkill = ({ root, entry, listed, pluginName, validateOpenAiYaml }, errors) => {
  if (
    !Array.isArray(listed.products) ||
    listed.products.some((product) => !["CHAT", "CODEX"].includes(product)) ||
    ![true, false].includes(listed.allowImplicitInvocation)
  ) {
    errors.push(`listing.skills.${entry.name} has invalid routing`);
  }

  if (!PORTAL_GLYPHS.includes(listed.portalGlyph) || listed.portalGlyph === "cursor") {
    errors.push(
      `listing.skills.${entry.name} portalGlyph must be a reviewed Apps Management glyph other than cursor`,
    );
  }

  errors.push(...validateOpenAiYaml(root, entry));

  checkMetadataRouting(root, entry, listed, errors);

  const identity = `${pluginName}:${entry.name}`;

  if (identity.length > 64) {
    errors.push(`combined OpenAI identity exceeds 64 characters: ${identity}`);
  }
};

export const checkListingSkills = ({ root, listing, bundle, validateOpenAiYaml }, errors) => {
  const expectedNames = bundle.skills.map((entry) => entry.name);

  const listedSkills = Array.isArray(listing.skills) ? listing.skills : [];
  const listedNames = listedSkills.map((entry) => entry.name);

  if (JSON.stringify(listedNames) !== JSON.stringify(expectedNames)) {
    errors.push("listing.skills must match the ordered bundle membership");
  }

  for (const [index, entry] of bundle.skills.entries()) {
    const listed = listing.skills?.[index];

    if (listed && listed.name === entry.name) {
      checkSkill(
        { root, entry, listed, pluginName: bundle.distributions.openaiPlugin, validateOpenAiYaml },
        errors,
      );
    }
  }

  const portalGlyphs = listedSkills
    .values()
    .map((skill) => skill.portalGlyph)
    .filter(Boolean)
    .toArray();

  if (new Set(portalGlyphs).size !== portalGlyphs.length) {
    errors.push("listing.skills portalGlyph values must be unique");
  }
};

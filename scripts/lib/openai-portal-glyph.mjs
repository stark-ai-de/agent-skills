import { PORTAL_GLYPHS } from "./openai-directory-policy.mjs";

export const portalGlyphErrors = (skill, glyph) => {
  if (!PORTAL_GLYPHS.includes(glyph) || (glyph === "cursor" && skill !== "code-quality")) {
    return [
      `listing.skills.${skill} portalGlyph must be a reviewed Apps Management glyph for the skill`,
    ];
  }

  return [];
};

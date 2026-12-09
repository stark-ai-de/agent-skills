import { auditFailure } from "./audit-errors.mjs";
import { attrsFrom } from "./audit-html-attributes.mjs";
import { scanHtmlTags } from "./audit-html-scan.mjs";
import { isPositiveReducedMotionMedia, singleBareSrcsetUrl, srcsetUrls } from "./audit-srcset.mjs";
import { isLocalAsset, stripQueryHash } from "./audit-paths.mjs";
import { unique } from "./audit-utils.mjs";

const MAX_ASSET_USES_PER_BLOCK = 8192;

const roleForTag = function roleForTag(tagName, media) {
  if (tagName !== "source") {
    return "fallback";
  }

  return isPositiveReducedMotionMedia(media) ? "reduced-motion" : "source";
};

const addTagUses = function addTagUses(tag, uses) {
  const tagName = tag.name;
  const attrs = attrsFrom(tag.markup);
  const media = attrs.get("media") || "";
  const role = roleForTag(tagName, media);

  if (attrs.has("src")) {
    uses.push({ ref: attrs.get("src"), role, media, eligible: tagName === "img" });
  }

  if (attrs.has("srcset")) {
    const bareUrl = singleBareSrcsetUrl(attrs.get("srcset"));

    for (const ref of srcsetUrls(attrs.get("srcset"))) {
      uses.push({ ref, role, media, eligible: ref === bareUrl });
    }
  }

  if (uses.length > MAX_ASSET_USES_PER_BLOCK) {
    throw auditFailure(
      `image block exceeds the ${MAX_ASSET_USES_PER_BLOCK} asset-use limit`,
      "ASSET_USE_LIMIT",
    );
  }
};

export const assetUsesFromBlock = function assetUsesFromBlock(block) {
  const uses = (block.urls || []).map((ref) => ({
    ref,
    role: "image",
    media: "",
    eligible: true,
  }));

  for (const tag of scanHtmlTags(block.markup)) {
    if (tag.closing || !["source", "img"].includes(tag.name)) {
      continue;
    }

    addTagUses(tag, uses);
  }

  return uses;
};

export const urlsFromBlock = function urlsFromBlock(block) {
  return unique(
    assetUsesFromBlock(block)
      .map(({ ref }) => ref)
      .filter(isLocalAsset)
      .map(stripQueryHash),
  );
};

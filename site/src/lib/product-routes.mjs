/** @param {string} identity Product distribution ID. */
export const productPath = (identity) => `/plugins/${identity}/`;
/** @param {string} family Source family ID. */

export const familyGuidePath = (family) => `${productPath(family)}guide/`;
/** @param {string} host Installation host ID. */

export const hostPath = (host) => `/install/${host}/`;

/** @type {Record<string, [string, string]>} */
export const contributorGuides = {
  "plugin-sources": ["Plugin source ownership", "plugin-sources/README.md"],
  validation: ["Validation", "docs/validation.md"],
  releases: ["Releases", "docs/publishing.md"],
};

/** @param {string} href Link destination. @param {string} base Active catalog base. */
export const rebaseCatalogLink = (href, base) => {
  if (href.startsWith("/") && !href.startsWith("//")) {
    return `${base}${href}`;
  }

  const canonical = "https://stark-ai-de.github.io/agent-skills/";

  if (!href.startsWith(canonical)) {
    return href;
  }

  const suffix = href.slice(canonical.length);

  return `${base}/${suffix}`;
};

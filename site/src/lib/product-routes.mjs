export const productPath = (identity) => `/plugins/${identity}/`;
export const familyGuidePath = (family) => `${productPath(family)}guide/`;
export const hostPath = (host) => `/install/${host}/`;

export const contributorGuides = {
  "plugin-sources": ["Plugin source ownership", "plugin-sources/README.md"],
  validation: ["Validation", "docs/validation.md"],
  releases: ["Releases", "docs/publishing.md"],
};

export const mainNavigation = [
  ["Plugins", "/plugins/"],
  ["Skills", "/skills/"],
  ["Install", "/install/"],
  ["Docs", "/docs/"],
];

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

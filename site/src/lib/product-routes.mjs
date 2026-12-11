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

const production = new URL("https://stark-ai-de.github.io/agent-skills/");

/** @param {string} href Link destination. @param {string} base Active catalog base. @param {ReadonlySet<string>} routes Known page paths. */
export const rebaseCatalogLink = (href, base, routes) => {
  if (!href.startsWith("/") && !href.startsWith(production.href)) {
    return href;
  }

  const url = new URL(href, production);

  if (url.origin !== production.origin) {
    return href;
  }

  const route = url.pathname.startsWith(production.pathname)
    ? url.pathname.slice(production.pathname.length - 1)
    : url.pathname;

  return routes.has(route) ? `${base}${route}${url.search}${url.hash}` : href;
};

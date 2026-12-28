export const socialCardSize = { width: 1200, height: 630 };

const catalog = {
  path: "/og/agent-skills.png",
  alt: "Agent Skills and Plugins by stark AI, with the catalog helmet and plugin artwork.",
};

const cards = new Map([
  [
    "plugins",
    {
      path: "/og/plugins.png",
      alt: "Compare stark AI plugins for development, focused reading and ads, shown beside the catalog helmet.",
    },
  ],
  [
    "stark-ai-developer",
    {
      path: "/og/developer.png",
      alt: "stark AI Developer, with the white and blue stark AI listing logo for engineering workflows.",
    },
  ],
  [
    "stark-ai-developer-tools",
    {
      path: "/og/developer-tools.png",
      alt: "stark AI Developer Tools, with the white and blue stark AI listing logo for connected metadata checks.",
    },
  ],
  [
    "stark-ai-focus",
    {
      path: "/og/focus.png",
      alt: "stark AI Focus, with the Focus mark for adaptive reading.",
    },
  ],
  [
    "stark-ai-ads",
    {
      path: "/og/ads.png",
      alt: "Ads API by stark AI, with the white Ads API listing logo for campaign workflows.",
    },
  ],
]);

/** @param {string} pathname Site-relative or canonical pathname, with optional deployment base. */
export const socialCardForPath = function socialCardForPath(pathname) {
  const match = /(?:^|\/)plugins(?:\/(?<product>[^/]+)(?:\/guide|\/ssh)?)?\/$/u.exec(pathname);

  return match ? (cards.get(match[1] ?? "plugins") ?? catalog) : catalog;
};

/** @param {string} pathname Site-relative HTML pathname. */
export const markdownPath = function markdownPath(pathname) {
  if (pathname === "/") {
    return "/markdown/index.md";
  }

  const match = /^\/(?<section>plugins|skills|install)(?:\/(?<slug>[a-z0-9-]+))?\/$/u.exec(
    pathname,
  );

  const route = match?.groups;

  return route ? `/markdown/${route.section}/${route.slug ?? "index"}.md` : null;
};

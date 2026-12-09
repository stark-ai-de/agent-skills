import { SITE_BUILD } from "./site-build.mjs";

type RobotsDirective = "index, follow" | "noindex, follow" | "noindex, nofollow";

export const robotsDirective = function robotsDirective(
  canonicalPath: string,
  noindex = false,
): RobotsDirective {
  if (noindex || SITE_BUILD.isPreview) {
    return "noindex, nofollow";
  }

  if (canonicalPath === "/incubator/" || canonicalPath.startsWith("/incubator/")) {
    return "noindex, follow";
  }

  return "index, follow";
};

import sitemap from "@astrojs/sitemap";
import { helmetOptics } from "./scripts/helmet-optics.mjs";
import { wgslVitePlugin } from "@vgpu/wgsl/loader-vite";
import { defineConfig } from "astro/config";
import { readFile, writeFile } from "node:fs/promises";
import {
  SITE_ORIGIN,
  SITE_BASE_PATH,
  SITE_BUILD,
  PRODUCTION_BASE_PATH,
} from "./src/lib/site-build.mjs";

const sitemapPriority = function sitemapPriority(pathname) {
  if (pathname === `${SITE_BASE_PATH}/`) {
    return 1;
  }

  if (
    pathname === `${SITE_BASE_PATH}/skills/` ||
    pathname.startsWith(`${SITE_BASE_PATH}/plugins/`)
  ) {
    return 0.9;
  }

  if (pathname.startsWith(`${SITE_BASE_PATH}/skills/`)) {
    return 0.8;
  }

  return 0.4;
};

const siteIntegration = function siteIntegration() {
  if (SITE_BUILD.isPreview) {
    return {
      name: "isolated-pr-preview",
      hooks: {
        "astro:build:done": async ({ dir }) => {
          // Only change generated output; checked-in production metadata stays intact.
          await writeFile(new URL("robots.txt", dir), "User-agent: *\nDisallow: /\n");
          const manifest = new URL("site.webmanifest", dir);
          const contents = await readFile(manifest, "utf-8");

          await writeFile(
            manifest,
            contents.replaceAll(`${PRODUCTION_BASE_PATH}/`, `${SITE_BASE_PATH}/`),
          );
        },
      },
    };
  }

  return sitemap({
    filter: (page) => {
      const { pathname } = new URL(page);

      return (
        !pathname.includes("/404") &&
        !pathname.includes("/incubator/") &&
        !pathname.endsWith("/plugins/stark-ai-focus/modi/")
      );
    },
    serialize(item) {
      const { pathname } = new URL(item.url);
      item.priority = sitemapPriority(pathname);
      item.changefreq =
        pathname === `${SITE_BASE_PATH}/` || pathname.includes("/skills/") ? "weekly" : "monthly";

      return item;
    },
  });
};

export default defineConfig({
  site: SITE_ORIGIN,
  base: SITE_BASE_PATH,
  output: "static",
  trailingSlash: "always",
  integrations: [siteIntegration()],
  vite: { plugins: [helmetOptics, wgslVitePlugin()] },
});

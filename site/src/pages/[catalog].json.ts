import type { APIRoute } from "astro";
import { discoveryCatalog } from "../lib/discovery-catalog";
import { SITE_BUILD } from "../lib/site-build.mjs";
import { getPublicSkills } from "../lib/skills";

export const getStaticPaths = function getStaticPaths() {
  return SITE_BUILD.isPreview ? [] : [{ params: { catalog: "agent-catalog" } }];
};

export const GET: APIRoute = async () => Response.json(discoveryCatalog(await getPublicSkills()));

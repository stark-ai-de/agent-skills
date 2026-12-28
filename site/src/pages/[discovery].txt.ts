import type { APIRoute } from "astro";

import { renderLlmsTxt } from "../lib/llms";
import { SITE_BUILD } from "../lib/site-build.mjs";
import { getPublicSkills } from "../lib/skills";

export const getStaticPaths = function getStaticPaths() {
  return SITE_BUILD.isPreview ? [] : [{ params: { discovery: "llms" } }];
};

export const GET: APIRoute = async () => {
  const skills = await getPublicSkills();

  return new Response(renderLlmsTxt({ skills }), {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
    },
  });
};

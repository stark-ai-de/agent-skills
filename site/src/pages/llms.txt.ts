import type { APIRoute } from "astro";

import { renderLlmsTxt } from "../lib/llms";
import { getPublicSkills } from "../lib/skills";

export const GET: APIRoute = async () => {
  const skills = await getPublicSkills();

  return new Response(renderLlmsTxt({ skills }), {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
    },
  });
};

import { z } from "astro/zod";
import type { APIRoute } from "astro";
import { discoveryMarkdown } from "../../lib/discovery-markdown";
import { SITE_BUILD } from "../../lib/site-build.mjs";
import { getPublicSkills } from "../../lib/skills";

export const getStaticPaths = async function getStaticPaths() {
  if (SITE_BUILD.isPreview) {
    return [];
  }

  return discoveryMarkdown(await getPublicSkills()).map(({ slug, body }) => ({
    params: { page: slug },
    props: { body },
  }));
};

export const GET: APIRoute = ({ props }) =>
  new Response(z.string().parse(props.body), {
    headers: { "Content-Type": "text/markdown; charset=utf-8" },
  });

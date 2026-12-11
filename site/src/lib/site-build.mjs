import { z } from "astro/zod";

export const SITE_ORIGIN = "https://stark-ai-de.github.io";
export const PRODUCTION_BASE_PATH = "/agent-skills";

const previewTarget = z.object({
  pr: z.string().regex(/^[1-9][0-9]*$/u),
  sha: z.string().regex(/^[0-9a-f]{40}$/u),
});

export const resolveSiteBuild = function resolveSiteBuild(env = process.env) {
  const pr = env.AGENT_SKILLS_PREVIEW_PR;
  const sha = env.AGENT_SKILLS_PREVIEW_SHA;

  if (pr === undefined && sha === undefined) {
    return { basePath: PRODUCTION_BASE_PATH, isPreview: false };
  }

  if (!previewTarget.safeParse({ pr, sha }).success) {
    throw new Error("Preview builds require a positive PR number and exact lowercase commit SHA.");
  }

  return { basePath: `/agent-skills-preview/pr-${pr}`, isPreview: true, pr, sha };
};

export const SITE_BUILD = resolveSiteBuild();
export const SITE_BASE_PATH = SITE_BUILD.basePath;

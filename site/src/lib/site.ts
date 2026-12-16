import { SITE_ORIGIN, SITE_BASE_PATH } from "./site-build.mjs";
import { siteContent } from "./site-content";

const { STARK_AI_MARK, STARK_AI_NAME } = siteContent;

export const withBase = function withBase(pathname = "/"): string {
  const cleanPath = pathname.startsWith("/") ? pathname : `/${pathname}`;

  if (cleanPath === "/") {
    return `${SITE_BASE_PATH}/`;
  }

  return `${SITE_BASE_PATH}${cleanPath}`;
};

export const absoluteSiteUrl = function absoluteSiteUrl(pathname = "/"): string {
  return new URL(withBase(pathname), SITE_ORIGIN).toString();
};

export const withStarkAi = function withStarkAi(text: string): string {
  return text.replaceAll(/\bstark[ \u00A0\u2009\u200A\u202F]+ai\b/giu, STARK_AI_MARK);
};

export const toSeoDescription = function toSeoDescription(value: string): string {
  const normalized = withStarkAi(value.replaceAll(/\s+/gu, " ").trim());

  if (normalized.length <= 158) {
    return normalized;
  }

  const candidate = normalized.slice(0, 155);
  const wordBoundary = candidate.lastIndexOf(" ");
  const truncated = wordBoundary >= 110 ? candidate.slice(0, wordBoundary) : candidate;

  return `${truncated.trimEnd()}...`;
};

export const toSeoTitle = function toSeoTitle(value: string): string {
  const normalized = withStarkAi(value.replaceAll(/\s+/gu, " ").trim());
  const suffix = normalized.includes(STARK_AI_NAME) ? "" : ` | ${STARK_AI_NAME}`;
  const maximumTitleLength = 60;

  if (normalized.length + suffix.length <= maximumTitleLength) {
    return `${normalized}${suffix}`;
  }

  const candidate = normalized.slice(0, maximumTitleLength - suffix.length - 1);
  const wordBoundary = candidate.lastIndexOf(" ");
  const truncated = wordBoundary >= 32 ? candidate.slice(0, wordBoundary) : candidate;

  return `${truncated.trimEnd()}…${suffix}`;
};

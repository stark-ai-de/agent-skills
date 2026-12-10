import { readFileSync } from "node:fs";

const htmlCache = new Map();

const parseAttributes = function parseAttributes(tag) {
  const attributes = {};
  const attrPattern = /(?<name>[\w:-]+)\s*=\s*"(?<value>[^"]*)"/gu;
  let match;

  while ((match = attrPattern.exec(tag)) !== null) {
    const { name, value } = match.groups;
    attributes[name] = value;
  }

  return attributes;
};

export const getTags = function getTags(html, tagName) {
  return Array.from(html.matchAll(new RegExp(`<${tagName}\\s+[^>]*>`, "giu")), (match) =>
    parseAttributes(match[0]),
  );
};

export const readCached = function readCached(filePath) {
  const cached = htmlCache.get(filePath);

  if (cached) {
    return cached;
  }

  const content = readFileSync(filePath, "utf-8");
  htmlCache.set(filePath, content);

  return content;
};

export const getMetaContent = function getMetaContent(metaTags, key, value) {
  const tag = metaTags.find((candidate) => candidate[key] === value);

  return tag?.content;
};

export const getLinkHref = function getLinkHref(linkTags, rel) {
  const tag = linkTags.find((candidate) => candidate.rel === rel);

  return tag?.href;
};

export const getJsonLdBlocks = function getJsonLdBlocks(html) {
  return Array.from(
    html.matchAll(
      /<script\s+[^>]*type="application\/ld\+json"[^>]*>(?<json>[\s\S]*?)<\/script>/giu,
    ),
    (match) => JSON.parse(match[1]),
  );
};

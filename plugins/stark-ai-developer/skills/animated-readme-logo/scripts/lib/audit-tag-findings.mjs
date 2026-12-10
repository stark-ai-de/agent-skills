import { attrsFrom, isObviouslyHiddenTag } from "./audit-html-attributes.mjs";
import { isPositiveReducedMotionMedia, singleBareSrcsetUrl } from "./audit-srcset.mjs";

const checkDuplicates = function checkDuplicates(tagName, attrs, line, findings) {
  const relevant = new Set(
    tagName === "source" ? ["src", "srcset", "media"] : ["src", "srcset", "alt", "width", "height"],
  );

  for (const duplicate of attrs.duplicates) {
    if (relevant.has(duplicate)) {
      findings.push(`line ${line}: <${tagName}> contains duplicate ${duplicate} attributes`);
    }
  }
};

const checkImage = function checkImage(attrs, line, findings) {
  for (const required of ["alt", "width", "height"]) {
    if (!attrs.has(required)) {
      findings.push(`line ${line}: <img> missing ${required}`);
    }
  }

  for (const dimension of ["width", "height"]) {
    if (attrs.has(dimension) && !/^[1-9]\d*$/u.test(attrs.get(dimension).trim())) {
      findings.push(`line ${line}: <img> ${dimension} must be a positive integer`);
    }
  }
};

const checkSource = function checkSource(attrs, line, findings) {
  if (
    /prefers-reduced-motion/iu.test(attrs.get("media") || "") &&
    !isPositiveReducedMotionMedia(attrs.get("media"))
  ) {
    findings.push(
      `line ${line}: <source> media is not an unambiguous positive reduced-motion query`,
    );
  }

  if (attrs.has("src")) {
    findings.push(`line ${line}: <source> must use srcset; src is ignored by picture rendering`);
  }
};

const checkCandidates = function checkCandidates(tagName, attrs, line, findings) {
  const bareSrcset = attrs.has("srcset") ? singleBareSrcsetUrl(attrs.get("srcset")) : null;

  if (attrs.has("srcset") && !bareSrcset) {
    findings.push(
      `line ${line}: <${tagName}> srcset must contain exactly one bare URL without descriptors`,
    );
  }

  const hasCandidate =
    (tagName === "img" && attrs.has("src") && attrs.get("src").trim().length > 0) ||
    Boolean(bareSrcset);

  if (!hasCandidate) {
    findings.push(`line ${line}: <${tagName}> must contain a non-empty src or srcset candidate`);
  }
};

export const checkTag = function checkTag(tag, line, findings) {
  const tagName = tag.name;
  const attrs = attrsFrom(tag.markup);

  if (isObviouslyHiddenTag(tag.markup, attrs)) {
    findings.push(
      `line ${line}: <${tagName}> is hidden and cannot provide a meaningful image candidate`,
    );
  }

  checkDuplicates(tagName, attrs, line, findings);

  if (tagName === "img") {
    checkImage(attrs, line, findings);
  } else {
    checkSource(attrs, line, findings);
  }

  checkCandidates(tagName, attrs, line, findings);
};

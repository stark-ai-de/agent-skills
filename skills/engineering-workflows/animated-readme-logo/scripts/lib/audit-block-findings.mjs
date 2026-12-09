import { isObviouslyHiddenTag } from "./audit-html-attributes.mjs";
import { scanHtmlTags } from "./audit-html-scan.mjs";
import { checkTag } from "./audit-tag-findings.mjs";

const checkPicture = function checkPicture(block, scannedTags, tags, findings) {
  const openingPicture = scannedTags.find(({ closing, name }) => !closing && name === "picture");

  if (openingPicture && isObviouslyHiddenTag(openingPicture.markup)) {
    findings.push(
      `line ${block.line}: <picture> is hidden and cannot provide a meaningful fallback`,
    );
  }

  const imageIndexes = tags.flatMap((tag, index) => (tag.name === "img" ? [index] : []));

  if (imageIndexes.length === 0) {
    findings.push(`line ${block.line}: picture is missing a final <img> fallback`);
  } else if (imageIndexes.length > 1) {
    findings.push(`line ${block.line}: picture must contain exactly one <img> fallback`);
  }

  if (imageIndexes.length > 0 && imageIndexes.at(-1) !== tags.length - 1) {
    findings.push(`line ${block.line}: final <img> fallback must follow every <source> candidate`);
  }
};

const checkMarkup = function checkMarkup(block, findings) {
  for (const [label, pattern] of [
    ["<script", /<script\b/iu],
    ["<foreignObject", /<foreignobject\b/iu],
    ["@keyframes", /@keyframes/iu],
    ["animation:", /animation\s*:/iu],
    ["external href", /\b(?:href|xlink:href)\s*=\s*["'](?:https?:|\/\/|data:)/iu],
    ["embedded data image", /\b(?:src|srcset)\s*=\s*["'][^"']*data:/iu],
  ]) {
    if (pattern.test(block.markup)) {
      findings.push(`line ${block.line}: markup contains ${label}`);
    }
  }
};

export const blockFindings = function blockFindings(block) {
  const findings = [];

  if (block.hiddenByAncestor) {
    findings.push(
      `line ${block.line}: image block has a hidden ancestor and cannot provide a meaningful fallback`,
    );
  }

  if (block.parseIssue) {
    findings.push(
      `line ${block.line}: Markdown image readiness is unverified (${block.parseIssue})`,
    );
  }

  const scannedTags = scanHtmlTags(block.markup);

  const tags = scannedTags.filter(
    ({ closing, name }) => !closing && ["source", "img"].includes(name),
  );

  if (block.type === "picture") {
    checkPicture(block, scannedTags, tags, findings);
  }

  for (const tag of tags) {
    checkTag(tag, block.line, findings);
  }

  checkMarkup(block, findings);

  return findings;
};

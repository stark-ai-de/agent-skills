import { collectMarkdownImages } from "./audit-markdown-images.mjs";
import { newlineOffsets, lineNumberAt, referenceDefinitions } from "./audit-image-definitions.mjs";
import { auditFailure } from "./audit-errors.mjs";
import { scanHtmlTags, annotateHiddenAncestors } from "./audit-html-scan.mjs";
import { mergeRanges, indexInRanges } from "./audit-ranges.mjs";
import { markdownNonRenderedRanges } from "./audit-markdown-nonrendered.mjs";

const MAX_IMAGE_BLOCKS = 4096;

const openPicture = function openPicture(tag, openPictures) {
  if (openPictures.length > 0) {
    throw auditFailure("Nested HTML <picture> elements are unsupported", "NESTED_PICTURE");
  }

  openPictures.push(tag);
};

const collectPictures = function collectPictures({ markdown, htmlTags, lineOffsets, addBlock }) {
  const pictureRanges = [];
  const openPictures = [];

  for (const tag of htmlTags) {
    if (tag.name !== "picture") {
      continue;
    }

    if (!tag.closing) {
      openPicture(tag, openPictures);
      continue;
    }

    const opening = openPictures.pop();

    if (!opening) {
      throw auditFailure(
        "HTML </picture> does not have a matching opening tag",
        "UNMATCHED_PICTURE",
      );
    }

    pictureRanges.push([opening.start, tag.end]);
    addBlock({
      type: "picture",
      line: lineNumberAt(lineOffsets, opening.start),
      markup: markdown.slice(opening.start, tag.end),
      hiddenByAncestor: opening.hiddenByAncestor,
    });
  }

  if (openPictures.length > 0) {
    throw auditFailure("HTML <picture> element is not closed", "UNCLOSED_PICTURE");
  }

  return mergeRanges(pictureRanges);
};

const collectHtmlImages = function collectHtmlImages({
  htmlTags,
  lineOffsets,
  addBlock,
  livePictureRanges,
}) {
  for (const tag of htmlTags) {
    if (tag.name !== "img" || tag.closing) {
      continue;
    }

    const insidePicture = indexInRanges(tag.start, livePictureRanges);
    addBlock({
      type: insidePicture ? "img in picture" : "img",
      line: lineNumberAt(lineOffsets, tag.start),
      markup: tag.markup,
      hiddenByAncestor: tag.hiddenByAncestor,
    });
  }
};

export const extractImageBlocks = function extractImageBlocks(markdown) {
  const blocks = [];
  const lineOffsets = newlineOffsets(markdown);

  const addBlock = (block) => {
    if (blocks.length >= MAX_IMAGE_BLOCKS) {
      throw auditFailure(
        `README exceeds the ${MAX_IMAGE_BLOCKS} image-block limit`,
        "IMAGE_BLOCK_LIMIT",
      );
    }

    blocks.push(block);
  };

  const excludedRanges = markdownNonRenderedRanges(markdown);
  const htmlTags = annotateHiddenAncestors(scanHtmlTags(markdown, excludedRanges));

  const markdownSyntaxExclusions = mergeRanges([
    ...excludedRanges,
    ...htmlTags.map(({ start, end }) => [start, end]),
  ]);

  const definitions = referenceDefinitions(markdown, markdownSyntaxExclusions);
  const livePictureRanges = collectPictures({ markdown, htmlTags, lineOffsets, addBlock });

  collectHtmlImages({ htmlTags, lineOffsets, addBlock, livePictureRanges });

  collectMarkdownImages(markdown, { lineOffsets, addBlock, definitions, markdownSyntaxExclusions });

  return blocks.toSorted((a, b) => a.line - b.line);
};

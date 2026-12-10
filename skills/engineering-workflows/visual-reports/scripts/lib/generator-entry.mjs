// Maintenance-time entrypoint only; consumers import the bundled artifact.
// SPDX-License-Identifier: Apache-2.0
import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import remarkDirective from "remark-directive";

import { renderMermaidSVG } from "beautiful-mermaid";

const parser = unified().use(remarkParse).use(remarkGfm).use(remarkDirective);
export const parseMarkdownTree = (value) => parser.parse(value);

// The offline renderer uses system fonts. The upstream SVG still includes a
// Google Fonts import, which must be removed before the SVG is validated.
export const renderOfflineMermaidSvg = (source, options) =>
  renderMermaidSVG(source, options).replaceAll(
    /@import url\('https:\/\/fonts\.googleapis\.com\/[^'\n]*'\);/gu,
    "",
  );

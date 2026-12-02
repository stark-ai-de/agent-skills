import { Marked } from "marked";

const escape = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

let imageOmitted = "Image omitted";

const marked = new Marked({
  gfm: true,
  async: false,
  renderer: {
    image({ text }) {
      return `<span class="image-alt" aria-label="${imageOmitted}">[${escape(text)}]</span>`;
    },
    link({ href, title, tokens }) {
      const label = this.parser.parseInline(tokens);
      let safe: URL;

      try {
        safe = new URL(href, "https://invalid.local/");
      } catch {
        return label;
      }

      if (!["http:", "https:", "mailto:"].includes(safe.protocol)) {
        return label;
      }

      return `<a href="${escape(href)}"${title ? ` title="${escape(title)}"` : ""} rel="noreferrer noopener">${label}</a>`;
    },
  },
});

export const renderSafeMarkdown = (markdown: string, locale: "en" | "de" = "en"): string => {
  imageOmitted = locale === "de" ? "Bild ausgelassen" : "Image omitted";
  const escapedHtml = markdown.replaceAll(/<[^>]*>/gu, (token) => escape(token));

  // SAFETY: This Marked instance is configured with `async: false`, so parse returns a string.
  return marked.parse(escapedHtml) as string;
};

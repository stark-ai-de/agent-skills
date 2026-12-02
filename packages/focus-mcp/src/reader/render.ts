import { Marked } from "marked";

const escape = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const marked = new Marked({
  gfm: true,
  async: false,
  renderer: {
    image({ text }) {
      return `<span class="image-alt" aria-label="Image omitted">[${escape(text)}]</span>`;
    },
    link({ href, title, tokens }) {
      const label = this.parser.parseInline(tokens);
      let safe: URL;
      try {
        safe = new URL(href, "https://invalid.local/");
      } catch {
        return label;
      }
      if (!["http:", "https:", "mailto:"].includes(safe.protocol)) return label;
      return `<a href="${escape(href)}"${title ? ` title="${escape(title)}"` : ""} rel="noreferrer noopener">${label}</a>`;
    },
  },
});
export function renderSafeMarkdown(markdown: string): string {
  const escapedHtml = markdown.replace(/<[^>]*>/gu, (token) => escape(token));
  return marked.parse(escapedHtml) as string;
}

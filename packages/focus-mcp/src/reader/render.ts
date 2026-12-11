import { Marked } from "marked";
import type { MarkedToken, Token, Tokens } from "marked";
import { displayMath, inlineMath } from "./math.js";

const markdownLexer = new Marked({ gfm: true, extensions: [displayMath, inlineMath] });

type TokenByType = {
  [K in MarkedToken["type"]]: Extract<MarkedToken, { type: K }>;
};

type Handlers = {
  [K in keyof TokenByType]: (token: TokenByType[K]) => Node | string;
};

// Only character references can reach the HTML entity decoder. Code, math and raw HTML stay literal.
const decodeEntities = (text: string, document: Document) =>
  text.replaceAll(
    /&(?:#\d+|#x[\da-f]+|[a-z][\da-z]*);/giu,
    (reference) =>
      document.createRange().createContextualFragment(reference).textContent ?? reference,
  );

class MarkdownView {
  private readonly document: Document;
  private readonly locale: "en" | "de";

  constructor(document: Document, locale: "en" | "de") {
    this.document = document;
    this.locale = locale;
  }

  private element<K extends keyof HTMLElementTagNameMap>(tag: K, ...children: (Node | string)[]) {
    const node = this.document.createElement(tag);
    node.append(...children);

    return node;
  }

  private container(tag: keyof HTMLElementTagNameMap) {
    return (token: { tokens: Token[] }) => this.element(tag, this.children(token.tokens));
  }

  private link(token: Tokens.Link) {
    const label = this.children(token.tokens);
    const url = URL.parse(decodeEntities(token.href, this.document), this.document.baseURI);

    if (!url || !["http:", "https:", "mailto:"].includes(url.protocol)) {
      return label;
    }

    const anchor = this.element("a", label);
    anchor.href = url.href;
    anchor.rel = "noreferrer noopener";

    if (token.title !== undefined && token.title !== null && token.title !== "") {
      anchor.title = decodeEntities(token.title, this.document);
    }

    return anchor;
  }

  private image(token: Tokens.Image) {
    const alt = decodeEntities(token.text, this.document);
    const image = this.element("span", `[${alt}]`);
    image.className = "image-alt";
    image.setAttribute("role", "img");
    image.setAttribute(
      "aria-label",
      `${this.locale === "de" ? "Bild ausgelassen" : "Image omitted"}: ${alt}`,
    );

    return image;
  }

  private row(cells: Tokens.TableCell[]) {
    const tr = this.element("tr");

    for (const cell of cells) {
      const td = this.element(cell.header ? "th" : "td", this.children(cell.tokens));

      if (cell.align) {
        td.style.textAlign = cell.align;
      }

      tr.append(td);
    }

    return tr;
  }

  private table(token: Tokens.Table) {
    const body = this.element("tbody");

    for (const cells of token.rows) {
      body.append(this.row(cells));
    }

    return this.element("table", this.element("thead", this.row(token.header)), body);
  }

  private readonly handlers: Handlers = {
    space: () => "",
    def: () => "",
    text: (token) =>
      token.tokens ? this.children(token.tokens) : decodeEntities(token.text, this.document),
    escape: (token) => token.text,
    html: (token) => token.text,
    codespan: (token) => this.element("code", token.text),
    code: (token) => this.element("pre", this.element("code", token.text)),
    strong: this.container("strong"),
    em: this.container("em"),
    del: this.container("del"),
    blockquote: this.container("blockquote"),
    paragraph: this.container("p"),
    heading: (token) => {
      const headings = ["h1", "h2", "h3", "h4", "h5", "h6"] as const;

      return this.element(headings[token.depth - 1] ?? "p", this.children(token.tokens));
    },
    list: (token) => {
      const list = this.element(token.ordered ? "ol" : "ul", this.children(token.items));

      if (token.start !== "" && token.start !== 1) {
        list.setAttribute("start", String(token.start));
      }

      return list;
    },
    list_item: this.container("li"),
    checkbox: (token) => {
      const box = this.element("input");
      box.type = "checkbox";
      box.checked = token.checked;
      box.disabled = true;

      return box;
    },
    table: (token) => this.table(token),
    link: (token) => this.link(token),
    image: (token) => this.image(token),
    br: () => this.element("br"),
    hr: () => this.element("hr"),
  };

  private isHandled(token: Token): token is MarkedToken {
    return Object.hasOwn(this.handlers, token.type);
  }

  private renderToken<K extends keyof TokenByType>(type: K, token: TokenByType[K]) {
    return this.handlers[type](token);
  }

  children(tokens: Token[]) {
    const fragment = this.document.createDocumentFragment();

    for (const token of tokens) {
      fragment.append(this.isHandled(token) ? this.renderToken(token.type, token) : token.raw);
    }

    return fragment;
  }
}

export const renderSafeMarkdown = (
  markdown: string,
  document: Document,
  locale: "en" | "de" = "en",
): DocumentFragment => new MarkdownView(document, locale).children(markdownLexer.lexer(markdown));

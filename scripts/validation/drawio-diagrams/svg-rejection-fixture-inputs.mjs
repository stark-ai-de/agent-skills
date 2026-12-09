import { fixedThemeSvg } from "./renderer-fixture-helpers.mjs";

const utf16Doctype =
    '<?xml version="1.0" encoding="UTF-16"?><!DOCTYPE svg [<!ENTITY x "boom">]><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><text>&x;</text></svg>';

export const invalidEmbeddedSvgCases = [
    {
      name: "non-svg-root",
      svg: "<html></html>",
      expected: "embedded image root is not <svg>",
    },
    {
      name: "active-script",
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><script>alert(1)</script></svg>',
      expected: "forbidden <script>",
    },
    {
      name: "case-insensitive-active-script",
      mime: "DATA:IMAGE/SVG+XML,",
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><script>alert(1)</script></svg>',
      expected: "forbidden <script>",
    },
    {
      name: "bare-image-active-script",
      bareImage: true,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><script>alert(1)</script></svg>',
      expected: "forbidden <script>",
    },
    {
      name: "external-reference",
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><use href="https://example.com/mark.svg#icon"/></svg>',
      expected: "external reference",
    },
    {
      name: "css-escaped-import",
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><style>@\\69mport "https://example.com/icon.css";</style></svg>',
      expected: "non-keyframe stylesheet rule",
    },
    {
      name: "processing-instruction",
      svg: '<?xml-stylesheet href="https://example.com/icon.css"?><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"/>',
      expected: "processing instruction",
    },
    {
      name: "doctype",
      svg: '<!DOCTYPE svg><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"/>',
      expected: "contains a DOCTYPE",
    },
    {
      name: "external-xml-base",
      svg: '<svg xmlns="http://www.w3.org/2000/svg" xml:base="https://example.com/icon.svg" viewBox="0 0 24 24"><path id="mark"/><use href="#mark"/></svg>',
      expected: "xml:base",
    },
    {
      name: "smil-reference-mutation",
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path id="mark"/><use href="#mark"><set attributeName="href" to="https://example.com/icon.svg#mark"/></use></svg>',
      expected: "forbidden <set>",
    },
    {
      name: "missing-local-fragment",
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><use href="#missing"/></svg>',
      expected: "missing local fragment",
    },
    {
      name: "duplicate-local-id",
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path id="mark"/><path id="mark"/></svg>',
      expected: "duplicate id",
    },
    {
      name: "non-svg-namespace",
      svg: '<svg xmlns="urn:not-svg" viewBox="0 0 24 24"/>',
      expected: "non-SVG namespace",
    },
    {
      name: "unbounded-svg",
      svg: '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h1v1z"/></svg>',
      expected: "positive viewBox or width and height",
    },
    {
      name: "empty-bounded-svg",
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"/>',
      expected: "no renderable graphic content",
    },
    {
      name: "empty-path-svg",
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path/></svg>',
      expected: "no renderable graphic content",
      checkRules: true,
    },
    {
      name: "malformed-path-svg",
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="garbage"/></svg>',
      expected: "no renderable graphic content",
      checkRules: true,
    },
    {
      name: "incomplete-path-svg",
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M0 0 L"/></svg>',
      expected: "no renderable graphic content",
      checkRules: true,
    },
    {
      name: "zero-length-path-svg",
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M0 0L0 0"/></svg>',
      expected: "no renderable graphic content",
      checkRules: true,
    },
    {
      name: "open-fill-only-path-svg",
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M1 1L20 20"/></svg>',
      expected: "no renderable graphic content",
      checkRules: true,
    },
    {
      name: "zero-length-butt-path-svg",
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="none" stroke="#000" stroke-width="4" stroke-linecap="butt" d="M12 12L12 12"/></svg>',
      expected: "no renderable graphic content",
      checkRules: true,
    },
    {
      name: "collinear-polyline-fill-only-svg",
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><polyline points="1,1 12,12 20,20"/></svg>',
      expected: "no renderable graphic content",
      checkRules: true,
    },
    {
      name: "collinear-polygon-fill-only-svg",
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><polygon points="1,1 12,12 20,20"/></svg>',
      expected: "no renderable graphic content",
      checkRules: true,
    },
    {
      name: "missing-local-paint-server-svg",
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="url(#missing)" d="M0 0h24v24H0z"/></svg>',
      expected: "missing local fragment",
      checkRules: true,
    },
    {
      name: "zero-sized-primitive-svg",
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect width="0" height="24"/></svg>',
      expected: "no renderable graphic content",
      checkRules: true,
    },
    {
      name: "empty-text-svg",
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><text>   </text></svg>',
      expected: "no renderable graphic content",
      checkRules: true,
    },
    {
      name: "transparent-current-color-svg",
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" color="transparent"><path fill="currentColor" d="M0 0h24v24H0z"/></svg>',
      expected: "no renderable graphic content",
      checkRules: true,
    },
    {
      name: "utf16-doctype",
      bytes: Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(utf16Doctype, "utf16le")]),
      expected: "must use UTF-8 encoding",
    },
  ];

export const invalidThemedSvgCases = [
    ["adaptive theme", fixedThemeSvg("light dark"), "fixed light or fixed dark"],
    [
      "quoted color-scheme lookalike",
      `<svg xmlns="http://www.w3.org/2000/svg" style="content: ';color-scheme: light;';" width="2" height="2"><rect width="2" height="2"/></svg>`,
      "exactly one color-scheme",
    ],
    [
      "comment-spoofed root",
      `<!-- <svg xmlns="http://www.w3.org/2000/svg" style="color-scheme: light;" width="1" height="1"> -->
<svg xmlns="http://www.w3.org/2000/svg" style="color-scheme: light dark;" width="200" height="100"><rect width="200" height="100"/></svg>`,
      "fixed light or fixed dark",
    ],
    [
      "root event handler",
      '<svg xmlns="http://www.w3.org/2000/svg" style="color-scheme: light;" width="2" height="2" onload="alert(1)"><rect width="2" height="2"/></svg>',
      "event handler",
    ],
    [
      "namespace-prefixed script",
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:x="http://www.w3.org/2000/svg" style="color-scheme: light;" width="2" height="2"><x:script>location.href="file:///etc/passwd"</x:script><rect width="2" height="2"/></svg>',
      "active content element",
    ],
    [
      "javascript link",
      '<svg xmlns="http://www.w3.org/2000/svg" style="color-scheme: light;" width="2" height="2"><a href="javascript:alert(1)"><rect width="2" height="2"/></a></svg>',
      "active URL scheme",
    ],
    [
      "encoded javascript link",
      '<svg xmlns="http://www.w3.org/2000/svg" style="color-scheme: light;" width="2" height="2"><a href="java&#x73;cript:alert(1)"><rect width="2" height="2"/></a></svg>',
      "active URL scheme",
    ],
    [
      "animated external reference",
      '<svg xmlns="http://www.w3.org/2000/svg" style="color-scheme: light;" width="2" height="2"><image id="mark" href="#local"/><set href="#mark" attributeName="href" to="https://example.invalid/icon.svg"/></svg>',
      "active content element",
    ],
    [
      "external image",
      '<svg xmlns="http://www.w3.org/2000/svg" style="color-scheme: light;" width="2" height="2"><image href="https://example.invalid/icon.svg"/></svg>',
      "external image or symbol",
    ],
    [
      "remote XML base",
      '<svg xmlns="http://www.w3.org/2000/svg" xml:base="https://example.invalid/icon.svg" style="color-scheme: light;" width="2" height="2"><use href="#mark"/></svg>',
      "xml:base",
    ],
    [
      "local-file XML base",
      '<svg xmlns="http://www.w3.org/2000/svg" xml:base="file:///tmp/icon.svg" style="color-scheme: light;" width="2" height="2"><use href="#mark"/></svg>',
      "xml:base",
    ],
    [
      "external CSS asset",
      '<svg xmlns="http://www.w3.org/2000/svg" style="color-scheme: light; background: url(https://example.invalid/bg.png);" width="2" height="2"><rect width="2" height="2"/></svg>',
      "external CSS render asset",
    ],
    [
      "string-form CSS image-set asset",
      `<svg xmlns="http://www.w3.org/2000/svg" style='color-scheme: light; background-image: image-set("https://example.invalid/bg.png" 1x);' width="2" height="2"><rect width="2" height="2"/></svg>`,
      "CSS image-set",
    ],
    [
      "external presentation attribute",
      '<svg xmlns="http://www.w3.org/2000/svg" style="color-scheme: light;" width="2" height="2"><rect width="2" height="2" filter="url(file:///etc/passwd)"/></svg>',
      "external CSS render asset",
    ],
    [
      "comment-obfuscated CSS asset",
      '<svg xmlns="http://www.w3.org/2000/svg" style="color-scheme: light;" width="2" height="2"><rect width="2" height="2" style="fill:u/**/rl(file:///etc/passwd)"/></svg>',
      "CSS escapes and comments",
    ],
    [
      "escape-obfuscated CSS asset",
      '<svg xmlns="http://www.w3.org/2000/svg" style="color-scheme: light;" width="2" height="2"><rect width="2" height="2" style="fill:u\\72l(file:///etc/passwd)"/></svg>',
      "CSS escapes and comments",
    ],
    [
      "active handler element",
      '<svg xmlns="http://www.w3.org/2000/svg" style="color-scheme: light;" width="2" height="2"><handler>location.href="file:///etc/passwd"</handler></svg>',
      "active content element",
    ],
    [
      "data document use",
      '<svg xmlns="http://www.w3.org/2000/svg" style="color-scheme: light;" width="2" height="2"><use href="data:text/html,&lt;script&gt;alert(1)&lt;/script&gt;"/></svg>',
      "external image or symbol",
    ],
    [
      "external foreign-object image",
      '<svg xmlns="http://www.w3.org/2000/svg" style="color-scheme: light;" width="2" height="2"><foreignObject><div xmlns="http://www.w3.org/1999/xhtml"><img src="https://example.invalid/icon.png"/></div></foreignObject></svg>',
      "external HTML render asset",
    ],
];

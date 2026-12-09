const assert = (ok, field) => {
  if (!ok) {
    throw new TypeError(`${field}: invalid or missing value`);
  }
};

export const validateSvg = function validateSvg(svg) {
  assert(
    /<[Ss][Vv][Gg]\b/u.test(svg) &&
      !/<!DOCTYPE|<!ENTITY|<\s*(?:[\w.-]+:)?(?:script|foreignObject|iframe|object|embed|animate|set|animateMotion|animateTransform)\b|(?:[\w.-]+:)?on[a-z]+\s*=|(?:javascript|vbscript):|@import/iu.test(
        svg,
      ) &&
      !/\\/u.test(svg),
    "SVG active or external content",
  );

  for (const {
    groups: { href },
  } of svg.matchAll(/(?:[\w.-]+:)?(?:href|src)\s*=\s*["'](?<href>[^"']*)/giu)) {
    assert(href.startsWith("#"), "SVG external reference");
  }

  for (const {
    groups: { body },
  } of svg.matchAll(/url\s*\((?<body>[^)]*)\)/giu)) {
    assert(
      body
        .trim()
        .replaceAll(/^['"]|['"]$/gu, "")
        .startsWith("#"),
      "SVG external CSS reference",
    );
  }
};

const SVG_PAINT_SERVERS = new Set(["lineargradient", "pattern", "radialgradient"]);

export const svgLocalName = function svgLocalName(name = "") {
  return name.split(":").at(-1).toLowerCase();
};

export const svgNumber = function svgNumber(value, fallback = 0) {
  const match = String(value ?? "").match(
    /^\s*(?<dimension>[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[Ee][+-]?\d+)?)(?:[A-Za-z%]+)?\s*$/u,
  );

  const number = match ? Number(match[1]) : fallback;

  return Number.isFinite(number) ? number : fallback;
};

const parseInlineStyle = ({ style, display }) => {
  const inline = {};

  for (const token of String(style || "").split(";")) {
    const [key, ...rest] = token.split(":");

    if (rest.length) {
      inline[key.trim().toLowerCase()] = rest.join(":").trim();
    }
  }

  return { inline, display: String(inline.display || display || "").toLowerCase() };
};

const normalizeStyleValue = (key, value) => {
  const literal = String(value).trim();

  return ["fill", "stroke"].includes(key) && /^url\(/iu.test(literal)
    ? literal
    : literal.toLowerCase();
};

export const svgStyle = function svgStyle(node, inherited = null) {
  const style = {
    ...(inherited || {
      color: "black",
      fill: "black",
      "fill-opacity": "1",
      "font-size": "16",
      opacity: "1",
      stroke: "none",
      "stroke-linecap": "butt",
      "stroke-opacity": "1",
      "stroke-width": "1",
      visibility: "visible",
    }),
  };

  const { inline, display } = parseInlineStyle(node.attrs);

  for (const key of Object.keys(style)) {
    const value = inline[key] || node.attrs[key];

    if (!value || String(value).toLowerCase() === "inherit") {
      continue;
    }

    style[key] = normalizeStyleValue(key, value);
  }

  style.display = display;

  return style;
};

export const svgZeroOpacity = function svgZeroOpacity(value) {
  const literal = String(value || "")
    .trim()
    .toLowerCase();

  const number = Number(literal.replace(/%$/u, ""));

  return Number.isFinite(number) && number / (literal.endsWith("%") ? 100 : 1) <= 0;
};

const svgColorVisible = function svgColorVisible(value, paintServers) {
  const raw = String(value || "").trim();
  const localPaint = raw.match(/^url\(\s*(?<quote>['"]?)#(?<paint>[^'")]+)\k<quote>\s*\)$/iu);

  if (localPaint) {
    let fragment;

    try {
      fragment = decodeURIComponent(localPaint[2]);
    } catch {
      return false;
    }

    const server = paintServers.get(fragment);

    return Boolean(server && SVG_PAINT_SERVERS.has(svgLocalName(server.name)));
  }

  const literal = raw.replaceAll(/\s+/gu, "").toLowerCase();

  if (["", "none", "transparent"].includes(literal)) {
    return false;
  }

  if (/^#(?:[0-9a-f]{4}|[0-9a-f]{8})$/u.test(literal)) {
    return !/^#(?:[0-9a-f]{3}0|[0-9a-f]{6}00)$/u.test(literal);
  }

  const alpha = literal.match(/^(?:rgba|hsla)\(.*,(?<alpha>[^,)]*)\)$/u);

  return !(alpha && svgZeroOpacity(alpha[1]));
};

export const svgPaintVisible = function svgPaintVisible(
  style,
  paintServers,
  { fill = true, stroke = true } = {},
) {
  const visible = (channel) => {
    const paint = style[channel] === "currentcolor" ? style.color : style[channel];

    return svgColorVisible(paint, paintServers) && !svgZeroOpacity(style[`${channel}-opacity`]);
  };

  return (
    (fill && visible("fill")) ||
    (stroke && visible("stroke") && svgNumber(style["stroke-width"], 1) > 0)
  );
};

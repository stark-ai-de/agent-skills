export const attrsFrom = (tag) => {
  const attrs = new Map();

  attrs.duplicates = new Set();

  const pattern =
    /(?<name>[:\w-]+)\s*=\s*(?:"(?<double>[^"]*)"|'(?<single>[^']*)'|(?<bare>[^\s>]+))/gu;

  for (const { groups } of tag.matchAll(pattern)) {
    const { name, double, single, bare } = groups;
    const key = name.toLowerCase();

    if (attrs.has(key)) {
      attrs.duplicates.add(key);
    } else {
      attrs.set(key, double ?? single ?? bare ?? "");
    }
  }

  return attrs;
};

const stripQuotedText = (tag) => {
  let quote = null;
  let outsideQuotes = "";

  for (const character of tag) {
    if (quote) {
      if (character === quote) {
        quote = null;
      }

      outsideQuotes += " ";
    } else if (character === '"' || character === "'") {
      quote = character;
      outsideQuotes += " ";
    } else {
      outsideQuotes += character;
    }
  }

  return outsideQuotes;
};

const styleProperties = (style) => {
  const properties = new Map();

  for (const declaration of style.split(";")) {
    const [rawName, ...rawValue] = declaration.split(":");

    if (rawValue.length === 0) {
      continue;
    }

    properties.set(
      rawName.trim().toLowerCase(),
      rawValue
        .join(":")
        .replace(/\s*!important\s*$/iu, "")
        .trim()
        .toLowerCase(),
    );
  }

  return properties;
};

const hasZeroOpacity = (opacity) => {
  const prefix = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/u.exec(opacity?.trimStart() ?? "");
  const [decimal] = prefix ?? [];
  const numeric = Number(decimal);

  return Number.isFinite(numeric) && numeric <= 0;
};

export const isObviouslyHiddenTag = (tag, attrs = attrsFrom(tag)) => {
  if (attrs.has("hidden") || /\shidden(?=\s|=|\/?>)/iu.test(stripQuotedText(tag))) {
    return true;
  }

  const properties = styleProperties(attrs.get("style") || "");

  return (
    properties.get("display") === "none" ||
    ["hidden", "collapse"].includes(properties.get("visibility")) ||
    hasZeroOpacity(properties.get("opacity"))
  );
};

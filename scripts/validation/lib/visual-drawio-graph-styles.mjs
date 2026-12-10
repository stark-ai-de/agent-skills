const DRAWIO_PROFILE_STYLE_KEYS = new Set([
  "designProfile",
  "shape",
  "dataRole",
  "strokeColor",
  "fillColor",
  "gradientColor",
  "gradientDirection",
  "shadow",
  "glass",
  "arcSize",
  "strokeWidth",
  "fontColor",
  "fontSize",
  "profileRole",
]);

const hasControl = (value) =>
  [...value].some((char) => {
    const codePoint = char.codePointAt(0);

    return codePoint <= 31 || (codePoint >= 127 && codePoint <= 159);
  });

const verifyStyleValue = function verifyStyleValue(cellId, styleKey, styleValue) {
  if (
    !styleValue ||
    [...styleValue].length > 2048 ||
    hasControl(cellId) ||
    hasControl(styleKey) ||
    hasControl(styleValue)
  ) {
    throw new Error(`drawio_graph has invalid profile style value for ${JSON.stringify(styleKey)}`);
  }
};

const parseProfileStyle = function parseProfileStyle(mapping) {
  if (mapping.length > 8192) {
    throw new Error("drawio_graph has an oversized profile style mapping");
  }

  const parts = mapping.split(":");
  const encodedComponent = /^(?:[A-Za-z0-9_.~-]|%[0-9A-Fa-f]{2})+$/u;

  if (parts.length !== 3 || parts.some((part) => !encodedComponent.test(part))) {
    throw new Error(`drawio_graph has invalid profile style mapping ${JSON.stringify(mapping)}`);
  }

  let cellId;
  let styleKey;
  let styleValue;

  try {
    [cellId, styleKey, styleValue] = parts.map((part) => decodeURIComponent(part));
  } catch {
    throw new Error(`drawio_graph has invalid profile style mapping ${JSON.stringify(mapping)}`);
  }

  if (!/^[A-Za-z0-9_.:-]{1,128}$/u.test(cellId)) {
    throw new Error(`drawio_graph has invalid profile style ID ${JSON.stringify(cellId)}`);
  }

  if (!/^[A-Za-z][A-Za-z0-9_.-]{0,63}$/u.test(styleKey)) {
    throw new Error(`drawio_graph has invalid profile style key ${JSON.stringify(styleKey)}`);
  }

  if (!DRAWIO_PROFILE_STYLE_KEYS.has(styleKey)) {
    throw new Error(`drawio_graph has unsupported profile style key ${JSON.stringify(styleKey)}`);
  }

  verifyStyleValue(cellId, styleKey, styleValue);

  return [cellId, styleKey, styleValue];
};

export const parseProfileStyles = function parseProfileStyles(options) {
  const rawProfileStyles = options.has("profile_styles")
    ? options.get("profile_styles").split(",")
    : [];

  if (rawProfileStyles.length > 128) {
    throw new Error("drawio_graph profile_styles exceeds 128 entries");
  }

  return rawProfileStyles.map(parseProfileStyle);
};

export const parseGroupMemberships = function parseGroupMemberships(value) {
  const groupMemberships = (value || "")
    .split(",")
    .filter(Boolean)
    .map((mapping) => {
      const match = /^(?<cell>[A-Za-z0-9_.:-]{1,128})@(?<group>[A-Za-z0-9_.:-]{1,128})$/u.exec(
        mapping,
      );

      if (!match) {
        throw new Error(`drawio_graph has invalid group membership ${JSON.stringify(mapping)}`);
      }

      return [match.groups.cell, match.groups.group];
    });

  if (groupMemberships.length > 128) {
    throw new Error("drawio_graph group_memberships exceeds 128 entries");
  }

  return groupMemberships;
};

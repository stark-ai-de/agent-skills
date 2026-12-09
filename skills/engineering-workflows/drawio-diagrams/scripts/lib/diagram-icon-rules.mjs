const SEMANTIC_ICON_TOKENS = new Set([
  "actor",
  "cloud",
  "collate",
  "cylinder",
  "cylinder3d",
  "database",
  "document",
  "ellipse",
  "folder",
  "hexagon",
  "note",
  "parallelogram",
  "process",
  "rhombus",
  "tape",
  "triangle",
  "umlactor",
]);

const NON_ICON_MXGRAPH_STENCILS =
  /(?<prefix>^|[._])(?<shape>container|group|label|line|partialrectangle|rect|rectangle|swimlane|table)(?<suffix>[._]|$)/u;

const ICON_WRAPPER_SELECTORS = new Map([
  ["mxgraph.aws4.resourceicon", "resIcon"],
  ["mxgraph.kubernetes.icon2", "prIcon"],
]);

export const SPLIT_SVG_DATA_URI_RE = /(?:^|;)image=data:image\/svg\+xml;base64,/iu;

const isMxGraphIcon = (styleName, style) => {
  if (!styleName.startsWith("mxgraph.")) {
    return false;
  }

  const selector = ICON_WRAPPER_SELECTORS.get(styleName);

  return selector ? Boolean(style[selector]) : !NON_ICON_MXGRAPH_STENCILS.test(styleName);
};

const isIconLike = function isIconLike(cell, isValidEmbeddedImage) {
  if (cell.attrs.vertex !== "1") {
    return false;
  }

  const rawStyle = cell.attrs.style || "";

  const flags = new Set(
    rawStyle
      .split(";")
      .filter((token) => token && !token.includes("="))
      .map((token) => token.toLowerCase()),
  );

  const styleName = (cell.style.shape || "").toLowerCase();
  flags.add(styleName);

  if (flags.has("image")) {
    return !SPLIT_SVG_DATA_URI_RE.test(rawStyle) && isValidEmbeddedImage(cell.style.image || "");
  }

  if ([...flags].some((flag) => SEMANTIC_ICON_TOKENS.has(flag))) {
    return true;
  }

  return isMxGraphIcon(styleName, cell.style);
};

export const isImageCell = function isImageCell(cell) {
  const styleName = (cell.style.shape || "").toLowerCase();

  if (styleName === "image") {
    return true;
  }

  return (cell.attrs.style || "")
    .split(";")
    .some((token) => token.trim().toLowerCase() === "image");
};

export const hasComponentIcon = function hasComponentIcon(component, cells, isValidEmbeddedImage) {
  if (isIconLike(component, isValidEmbeddedImage)) {
    return true;
  }

  const componentId = component.attrs.id;

  return cells.some(
    (cell) =>
      componentId &&
      cell.attrs.parent === componentId &&
      cell.style.dataRole === "icon" &&
      isIconLike(cell, isValidEmbeddedImage),
  );
};

export const isDecorativeEdge = function isDecorativeEdge(cell) {
  const id = cell.attrs.id || "";
  const value = (cell.attrs.value || "").toLowerCase();
  const role = (cell.style.dataRole || cell.style.semantic || "").toLowerCase();

  return (
    ["decorative-", "legend-"].some((prefix) => id.startsWith(prefix)) ||
    ["decorative", "legend", "false"].includes(role) ||
    ["decorative", "legend"].some((marker) => value.includes(marker))
  );
};

export const checkVertexIcons = (cell, { cells, reference, isValidEmbeddedImage }, { errors, warnings }) => {
  if (isImageCell(cell)) {
    if (SPLIT_SVG_DATA_URI_RE.test(cell.attrs.style || "")) {
      warnings.push(
        `WARN  [${reference}] SVG data URI uses a ;base64 style delimiter; use percent-encoded SVG or draw.io's marker-less base64 form so the icon is not truncated`,
      );
    }

    const hasFixedAspect = ["aspect=fixed", "imageAspect=1", "dataRole=decorative-image"].some(
      (marker) => (cell.attrs.style || "").includes(marker),
    );

    if (!hasFixedAspect) {
      errors.push(
        `ERROR [${reference}] image/logo missing aspect=fixed or imageAspect=1; logos must preserve their original aspect ratio`,
      );
    }
  }

  if (
    cell.style.dataRole === "component" &&
    !hasComponentIcon(cell, cells, isValidEmbeddedImage)
  ) {
    warnings.push(
      `WARN  [${reference}] component has no icon/logo; use an icon-like native/service shape or add a dataRole=icon child`,
    );
  }
};

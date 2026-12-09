export const itemTitle = function itemTitle(item) {
  return String(item.title || item.name || item.label || "");
};

export const itemTags = function itemTags(item) {
  return Array.isArray(item.tags) ? item.tags.join(" ") : String(item.tags || "");
};

const itemStyle = function itemStyle(item) {
  return String(item.style || item.mystyle || item.mxStyle || "");
};

export const resultFor = function resultFor(item) {
  return {
    title: itemTitle(item),
    style: itemStyle(item),
    w: item.w ?? null,
    h: item.h ?? null,
    type: item.type || null,
  };
};

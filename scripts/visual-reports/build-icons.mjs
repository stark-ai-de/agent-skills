const iconModules = {
  activity: () => import("@lucide/icons/icons/activity"),
  "arrow-right": () => import("@lucide/icons/icons/arrow-right"),
  "chart-column": () => import("@lucide/icons/icons/chart-column"),
  check: () => import("@lucide/icons/icons/check"),
  "circle-question-mark": () => import("@lucide/icons/icons/circle-question-mark"),
  clock: () => import("@lucide/icons/icons/clock"),
  code: () => import("@lucide/icons/icons/code"),
  "file-text": () => import("@lucide/icons/icons/file-text"),
  "git-compare": () => import("@lucide/icons/icons/git-compare"),
  info: () => import("@lucide/icons/icons/info"),
  layers: () => import("@lucide/icons/icons/layers"),
  search: () => import("@lucide/icons/icons/search"),
  server: () => import("@lucide/icons/icons/server"),
  "triangle-alert": () => import("@lucide/icons/icons/triangle-alert"),
  wallet: () => import("@lucide/icons/icons/wallet"),
};

export const selected = Object.keys(iconModules);

const serializeNode = ([tag, props]) => {
  if (!["path", "circle", "line", "polyline", "polygon", "rect", "ellipse"].includes(tag)) {
    throw new Error("Unsafe icon tag");
  }

  const safe = Object.entries(props)
    .filter(([key]) => key !== "key")
    .map(([key, value]) => {
      if (
        !/^(?:d|cx|cy|r|x|y|x1|x2|y1|y2|width|height|rx|ry|points)$/u.test(key) ||
        /["<>&]/u.test(String(value))
      ) {
        throw new Error(`Unsafe icon attribute ${key}`);
      }

      return `${key}="${value}"`;
    });

  return `<${tag} ${safe.join(" ")}/>`;
};

const loadIcon = async (name) => {
  const { default: data } = await iconModules[name]();
  const nodes = Array.isArray(data) ? data : data.node;

  if (!Array.isArray(nodes)) {
    throw new TypeError(`Unsupported Lucide data: ${name}`);
  }

  return nodes.map(serializeNode).join("");
};

export const loadIcons = async () => {
  const entries = await Promise.all(selected.map(async (name) => [name, await loadIcon(name)]));

  return Object.fromEntries(entries);
};

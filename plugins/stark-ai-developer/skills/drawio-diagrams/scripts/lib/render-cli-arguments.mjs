import { parseToolArguments } from "./cli-input.mjs";

export const renderUsage = function renderUsage() {
  return [
    "Usage: node scripts/render-drawio.mjs path/to/file.drawio [--page-index <1-based-index>]",
    "Safety boundary: the transactional renderer requires Linux /proc/self/fd and a Linux-native draw.io CLI.",
    "On macOS, Windows, or a WSL-hosted Windows draw.io.exe, export manually and validate before replacing maintained artifacts.",
  ].join("\n");
};

const parsePageIndex = function parsePageIndex(value) {
  if (!value || !/^\d+$/u.test(value) || Number(value) < 1) {
    throw new Error("--page-index must be a positive 1-based integer");
  }

  return Number(value);
};

export const parseRenderArgs = function parseRenderArgs(argv) {
  const pageIndex = { key: "pageIndex", parse: parsePageIndex };

  return parseToolArguments(argv, {
    initial: { input: null, pageIndex: null },
    options: { "--page-index": pageIndex, "-p": pageIndex },
    inputs: ["input"],
    fail: (message) => {
      throw new Error(message);
    },
  });
};

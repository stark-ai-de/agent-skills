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
  let input = null;
  let pageIndex = null;

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];

    if (["--help", "-h"].includes(arg)) {
      return { help: true, input, pageIndex };
    }

    if (["--page-index", "-p"].includes(arg)) {
      index += 1;
      pageIndex = parsePageIndex(argv[index]);

      continue;
    }

    if (arg.startsWith("-")) {
      throw new Error(`Unknown argument: ${arg}`);
    }

    if (input) {
      throw new Error(`Unexpected extra input: ${arg}`);
    }

    input = arg;
  }

  return { help: false, input, pageIndex };
};

const requireOption = function requireOption(args, key) {
  if (!args[key]) {
    throw new Error(
      `Missing required option: --${key.replaceAll(/[A-Z]/gu, (m) => `-${m.toLowerCase()}`)}`,
    );
  }
};

const hasControlCharacters = function hasControlCharacters(value) {
  return [...String(value)].some((character) => {
    const code = character.codePointAt(0);

    return code <= 0x1f || code === 0x7f;
  });
};

const decodeAssetPath = function decodeAssetPath(value, option) {
  let decoded = value;

  for (let iteration = 0; iteration < 4; iteration += 1) {
    let next;

    try {
      next = decodeURIComponent(decoded);
    } catch {
      throw new Error(`${option} contains invalid percent encoding`);
    }

    if (next === decoded) {
      break;
    }

    decoded = next;
  }

  return decoded;
};

const validateAssetPath = function validateAssetPath(value, option) {
  const decoded = decodeAssetPath(value, option);

  if (/%[0-9a-f]{2}/iu.test(decoded)) {
    throw new Error(`${option} is over-encoded`);
  }

  if (hasControlCharacters(decoded)) {
    throw new Error(`${option} contains control characters`);
  }

  if (decoded !== decoded.trim()) {
    throw new Error(`${option} contains URL whitespace`);
  }

  const normalized = decoded.replaceAll("\\", "/");

  if (
    !normalized ||
    normalized.startsWith("/") ||
    /^[A-Za-z][A-Za-z0-9+.-]*:/u.test(normalized) ||
    normalized.split("/").includes("..")
  ) {
    throw new Error(`${option} must be a safe relative repository path`);
  }
};

const validateModeSources = function validateModeSources(args) {
  if (
    args.mode === "quality-first" &&
    !args.animatedWebp &&
    !args.animatedApng &&
    !args.animatedGif
  ) {
    throw new Error("quality-first mode requires at least one animated source");
  }

  if (args.mode === "conservative" && !args.animatedGif) {
    throw new Error("conservative mode requires --animated-gif");
  }
};

const validateAssetOptions = function validateAssetOptions(args) {
  for (const [key, value] of Object.entries(args)) {
    if (!/(?:fallback|staticWebp|staticPng|animatedWebp|animatedApng|animatedGif)/u.test(key)) {
      continue;
    }

    validateAssetPath(value, `--${key.replaceAll(/[A-Z]/gu, (m) => `-${m.toLowerCase()}`)}`);
  }
};

export const validateSnippetOptions = function validateSnippetOptions(args) {
  for (const key of ["fallback", "alt", "width", "height"]) {
    requireOption(args, key);
  }

  if (!["quality-first", "conservative", "static-only"].includes(args.mode)) {
    throw new Error("--mode must be quality-first, conservative, or static-only");
  }

  for (const key of ["width", "height"]) {
    if (!/^[1-9]\d*$/u.test(args[key])) {
      throw new Error(`--${key} must be a positive integer`);
    }
  }

  validateAssetOptions(args);

  if (hasControlCharacters(args.alt)) {
    throw new Error("--alt must not contain control characters");
  }

  validateModeSources(args);
};

export const usage = function usage(message) {
  if (message) {
    console.error(message);
  }

  console.error(
    'Usage: pnpm run adr:new -- "Use category-based skill folders" --category governance --tags "adr, taxonomy" --applies-when "Changing skill categories." --gist "Skills use durable workflow categories." [--owner stark-ai-de]',
  );
  process.exit(1);
};

export const slugify = function slugify(value) {
  return value
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/gu, "-")
    .replaceAll(/^-+|-+$/gu, "")
    .replaceAll(/-{2,}/gu, "-");
};

const allowed = new Set(["category", "tags", "applies-when", "gist", "owner"]);

const parseOption = function parseOption(flag, value, options) {
  if (!flag?.startsWith("--") || !allowed.has(flag.slice(2))) {
    usage(`Unknown option: ${flag ?? "<missing>"}`);
  }

  if (!value || value.startsWith("--")) {
    usage(`Missing value for ${flag}`);
  }

  const name = flag.slice(2);

  if (Object.hasOwn(options, name)) {
    usage(`Duplicate option: ${flag}`);
  }

  options[name] = value.trim();
};

export const parseArguments = function parseArguments(argv) {
  if (!argv.length || argv[0].startsWith("--")) {
    usage("ADR title is required");
  }

  const [title] = argv;
  const options = {};

  for (let index = 1; index < argv.length; index += 2) {
    parseOption(argv[index], argv[index + 1], options);
  }

  for (const required of ["category", "tags", "applies-when", "gist"]) {
    if (!options[required]) {
      usage(`--${required} is required`);
    }
  }

  return { title: title.trim(), ...options, owner: options.owner || "stark-ai-de" };
};

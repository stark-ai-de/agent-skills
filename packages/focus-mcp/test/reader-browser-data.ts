export const options = { enabled: true, prefixRatio: 0.5, minWordLength: 3 };

export const result = (markdown: string, source: string, settings = options) => ({
  content: [],
  structuredContent: {
    schemaVersion: 1,
    ok: true,
    markdown,
    options: settings,
    changed: markdown !== source,
    inputBytes: new TextEncoder().encode(source).length,
    outputBytes: new TextEncoder().encode(markdown).length,
    formatterVersion: "1",
    serviceVersion: "1",
  },
});

export const unavailable = {
  content: [],
  isError: true,
  structuredContent: { schemaVersion: 1, ok: false, error: { code: "busy", message: "Busy" } },
};

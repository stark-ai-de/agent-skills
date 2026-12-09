export const options = { enabled: true, prefixRatio: 0.5, minWordLength: 3 };

interface ReaderToolSuccessFixture {
  content: never[];
  structuredContent: {
    schemaVersion: number;
    ok: boolean;
    markdown: string;
    options: typeof options;
    changed: boolean;
    inputBytes: number;
    outputBytes: number;
    formatterVersion: string;
    serviceVersion: string;
  };
}

export const result = (
  markdown: string,
  source: string,
  settings = options,
): ReaderToolSuccessFixture => ({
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

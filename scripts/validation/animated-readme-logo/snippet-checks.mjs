const verifySnippetPaths = ({ expectRun, snippetArgs }) => {
  expectRun("README snippet safe asset", process.execPath, snippetArgs("assets/logo.svg"), [
    0,
    /src="assets\/logo\.svg"/u,
  ]);

  const unsafeSnippetCases = [
    ["README snippet traversal", "../outside.svg", /safe relative repository path/u],
    ["README snippet absolute", "/etc/passwd", /safe relative repository path/u],
    ["README snippet Windows path", `C:\\private\\logo.svg`, /safe relative repository path/u],
    ["README snippet UNC path", `\\\\server\\share\\logo.svg`, /safe relative repository path/u],
    [
      "README snippet external URL",
      "https://example.com/logo.svg",
      /safe relative repository path/u,
    ],
    ["README snippet literal tab", "assets/\tlogo.svg", /control characters/u],
    ["README snippet encoded tab", "assets/%09logo.svg", /control characters/u],
    [
      "README snippet double-encoded traversal",
      "%252e%252e/outside.svg",
      /safe relative repository path/u,
    ],
  ];

  for (const [name, assetPath, expected] of unsafeSnippetCases) {
    expectRun(name, process.execPath, snippetArgs(assetPath), [1, expected]);
  }
};

export const checkSnippet = (context) => {
  verifySnippetPaths(context);
};

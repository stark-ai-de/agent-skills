const checkSafeAuditPath = ({ runAuditFixture }) => {
  runAuditFixture(
    "README audit safe asset",
    `# Fixture\n\n<img src="assets/logo.svg" alt="Fixture logo" width="64" height="64">\n`,
    0,
    /`assets\/logo\.svg` \| yes \| yes/u,
  );
};

const listUnsafeAuditCases = () => {
  const unsafeAuditCases = [
    [
      "README audit traversal",
      `![Logo](../outside.svg)`,
      /parent traversal|escapes the repository root/u,
    ],
    ["README audit absolute path", `![Logo](/etc/passwd)`, /relative repository path/u],
    [
      "README audit Windows path",
      `<img src="C:\\private\\logo.svg" alt="Logo" width="64" height="64">`,
      /relative repository path/u,
    ],
    [
      "README audit UNC path",
      `<img src="\\\\server\\share\\logo.svg" alt="Logo" width="64" height="64">`,
      /relative repository path/u,
    ],
    ["README audit external symlink", `![Logo](assets/external-link.svg)`, /through a symlink/u],
    [
      "README audit preserves symlink parent semantics",
      `![Logo](assets/external-directory-link/../leak.svg)`,
      /through a symlink/u,
    ],
    ["README audit dangling symlink", `![Logo](assets/dangling.svg)`, /dangling symlink/u],
    ["README audit directory target", `![Logo](assets/directory)`, /regular file/u],
    [
      "README audit literal tab",
      `<img src="assets/\tlogo.svg" alt="Logo" width="64" height="64">`,
      /control characters/u,
    ],
    [
      "README audit encoded tab",
      `<img src="assets/%09logo.svg" alt="Logo" width="64" height="64">`,
      /control characters/u,
    ],
    [
      "README audit double-encoded traversal",
      `![Logo](%252e%252e/outside.svg)`,
      /parent traversal|escapes the repository root/u,
    ],
  ];

  return { unsafeAuditCases };
};

const checkPathAndFetchPolicy = ({ runAuditFixture, unsafeAuditCases }) => {
  for (const [name, markdown, expected] of unsafeAuditCases) {
    runAuditFixture(name, markdown, 2, expected);
  }

  runAuditFixture(
    "README audit external URL",
    `<img src="https://example.com/logo.svg" alt="Logo" width="64" height="64">`,
    1,
    /Local asset references found: 0[\s\S]*readiness is unverified[\s\S]*not fetched/u,
  );
  runAuditFixture(
    "README audit data srcset",
    `<picture><source srcset="data:image/svg+xml,%3Csvg%3E 1x"><img src="https://example.com/logo.svg" alt="Logo" width="64" height="64"></picture>`,
    1,
    /Local asset references found: 0[\s\S]*embedded data image/u,
  );
  runAuditFixture(
    "README audit missing local asset",
    `![Logo](assets/missing.png)`,
    1,
    /missing local asset/u,
  );
  runAuditFixture(
    "README audit strict SMIL rejection",
    `![Logo](assets/smil.svg)`,
    1,
    /declarative-animation/u,
  );
  runAuditFixture(
    "README audit strict CSS obfuscation rejection",
    `![Logo](assets/css-obfuscated.svg)`,
    1,
    /css-escape-forbidden/u,
  );
};

const checkUnsupportedAssetReadiness = ({ runAuditFixture }) => {
  runAuditFixture(
    "README audit unsupported readiness",
    `![Logo](assets/unsupported.jpg)`,
    1,
    /format is not SVG, GIF, PNG\/APNG, or WebP/u,
  );
  runAuditFixture(
    "README audit detects animated PNG without reduced motion",
    `<img src="assets/animated.png" alt="Logo" width="64" height="64">`,
    1,
    /verified animated source without a reduced-motion source/u,
  );
  runAuditFixture(
    "README audit verifies static reduced-motion source",
    `<picture><source media="(prefers-reduced-motion: reduce)" srcset="assets/static.png"><source srcset="assets/animated.png"><img src="assets/static.png" alt="Logo" width="64" height="64"></picture>`,
    0,
    /No compatibility findings/u,
  );
};

export const checkAuditPaths = (context) => {
  checkSafeAuditPath(context);
  Object.assign(context, listUnsafeAuditCases());
  checkPathAndFetchPolicy(context);
  checkUnsupportedAssetReadiness(context);
};

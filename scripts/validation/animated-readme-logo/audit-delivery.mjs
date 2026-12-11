import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const checkPictureDelivery = ({ runAuditFixture }) => {
  runAuditFixture(
    "README audit nested picture fails closed",
    `<picture><picture><img src="assets/static.png" alt="Logo" width="1" height="1"></picture></picture>`,
    2,
    /Nested HTML <picture> elements are unsupported/u,
  );
  runAuditFixture(
    "README audit image block limit",
    Array.from({ length: 4097 }, () => `![Logo](assets/logo.svg)`).join("\n"),
    2,
    /4096 image-block limit/u,
  );
  runAuditFixture(
    "README audit balanced inline destination",
    `![Logo](assets/logo_(v2).png)`,
    0,
    /`assets\/logo_\(v2\)\.png` \| yes \| yes/u,
  );
  runAuditFixture(
    "README audit balanced destination root escape",
    `![Logo](../outside_(v2).png)`,
    2,
    /escapes the repository root/u,
  );
  runAuditFixture(
    "README audit escaped reference label",
    `![Logo \\]][mark \\]]\n\n[mark \\]]: assets/logo.svg`,
    0,
    /`assets\/logo\.svg` \| yes \| yes/u,
  );
  runAuditFixture(
    "README audit unresolved image reference is unverified",
    `![Logo][missing-definition]`,
    1,
    /Markdown image readiness is unverified[\s\S]*reference definition was not resolved/u,
  );
};

const checkTraversalsAndNestedReadme = ({ expectRun, auditCli, auditRoot, runAuditFixture }) => {
  runAuditFixture(
    "README audit reference image traversal",
    `![Logo][mark]\n\n[mark]: /etc/passwd`,
    2,
    /relative repository path/u,
  );
  runAuditFixture(
    "README audit angle image traversal",
    `![Logo](<../outside.svg>)`,
    2,
    /escapes the repository root/u,
  );

  const nestedDocs = path.join(auditRoot, "docs");
  mkdirSync(nestedDocs);
  writeFileSync(path.join(nestedDocs, "README.md"), `![Logo](../assets/logo.svg)`);
  expectRun(
    "README audit allows root-bounded parent segment",
    process.execPath,
    [auditCli, "--root", auditRoot, "--readme", "docs/README.md"],
    [0, /`assets\/logo\.svg` \| yes \| yes/u],
  );
};

export const checkAuditDelivery = (context) => {
  checkPictureDelivery(context);
  checkTraversalsAndNestedReadme(context);
};

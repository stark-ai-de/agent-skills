import { mkdirSync, symlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import { makePng } from "./apng-fixtures.mjs";
import { makeWebp } from "./webp-fixtures.mjs";

const createAuditRepository = ({ temp }) => {
  const auditRoot = path.join(temp, "audit-repository");
  const auditAssets = path.join(auditRoot, "assets");
  const auditReadme = path.join(auditRoot, "README.md");
  mkdirSync(auditAssets, { recursive: true });
  writeFileSync(
    path.join(auditAssets, "logo.svg"),
    `<svg width="10" height="10" viewBox="0 0 10 10"><circle cx="5" cy="5" r="4"/></svg>`,
  );
  writeFileSync(path.join(auditAssets, "static.png"), makePng({ animated: false }));
  writeFileSync(path.join(auditRoot, "safe.png"), makePng({ animated: false }));
  writeFileSync(path.join(auditAssets, "logo_(v2).png"), makePng({ animated: false }));
  writeFileSync(path.join(auditAssets, "animated.png"), makePng({ animated: true }));
  writeFileSync(path.join(auditAssets, "animated.webp"), makeWebp({ animated: true }));
  writeFileSync(path.join(auditAssets, "unsupported.jpg"), Buffer.from("not-a-jpeg"));
  writeFileSync(
    path.join(auditAssets, "smil.svg"),
    `<svg width="10" height="10" viewBox="0 0 10 10"><circle cx="5" cy="5" r="4"><animate attributeName="r" values="3;4"/></circle></svg>`,
  );
  writeFileSync(
    path.join(auditAssets, "css-obfuscated.svg"),
    String.raw`<svg width="10" height="10" viewBox="0 0 10 10"><style>circle{fill:u\72l(https://example.com/a)}</style><circle cx="5" cy="5" r="4"/></svg>`,
  );

  return { auditRoot, auditAssets, auditReadme };
};

const createAuditSymlinkFixtures = ({
  expectRun,
  auditCli,
  temp,
  auditRoot,
  auditAssets,
  auditReadme,
}) => {
  const outsideAsset = path.join(temp, "outside.svg");
  writeFileSync(
    outsideAsset,
    `<svg width="10" height="10" viewBox="0 0 10 10"><path d="M0 0h1v1z"/></svg>`,
  );
  symlinkSync(outsideAsset, path.join(auditAssets, "external-link.svg"));
  const outsideDirectory = path.join(temp, "outside-directory");
  const outsideSubdirectory = path.join(outsideDirectory, "sub");
  mkdirSync(outsideSubdirectory, { recursive: true });
  writeFileSync(
    path.join(outsideDirectory, "leak.svg"),
    `<svg width="10" height="10" viewBox="0 0 10 10"><path d="M0 0h1v1z"/></svg>`,
  );
  symlinkSync(outsideSubdirectory, path.join(auditAssets, "external-directory-link"), "dir");
  symlinkSync(path.join(temp, "missing-target.svg"), path.join(auditAssets, "dangling.svg"));
  mkdirSync(path.join(auditAssets, "directory"));

  const runAuditFixture = (name, markdown, expectedStatus, expectedOutput) => {
    writeFileSync(auditReadme, markdown);
    expectRun(
      name,
      process.execPath,
      [auditCli, "--root", auditRoot, "--readme", "README.md"],
      [expectedStatus, expectedOutput],
    );
  };

  return { runAuditFixture };
};

export const prepareAudit = (context) => {
  Object.assign(context, createAuditRepository(context));
  Object.assign(context, createAuditSymlinkFixtures(context));
};

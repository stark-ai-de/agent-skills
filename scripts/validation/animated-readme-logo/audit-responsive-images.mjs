const checkSourceAttributesAndDescriptors = ({ runAuditFixture }) => {
  runAuditFixture(
    "README audit rejects inert source src",
    `<picture><source media="(prefers-reduced-motion: reduce)" src="assets/static.png"><source srcset="assets/animated.png"><img src="assets/static.png" alt="Logo" width="64" height="64"></picture>`,
    1,
    /<source> must use srcset[\s\S]*without a reduced-motion source/u,
  );

  for (const descriptor of ["0w", "0x", "bogus"]) {
    runAuditFixture(
      `README audit rejects srcset descriptor ${descriptor}`,
      `<picture><source media="(prefers-reduced-motion: reduce)" srcset="assets/static.png ${descriptor}"><source srcset="assets/animated.png"><img src="assets/static.png" alt="Logo" width="64" height="64"></picture>`,
      1,
      /srcset must contain exactly one bare URL[\s\S]*without a reduced-motion source/u,
    );
  }

  runAuditFixture(
    "README audit rejects animated fallback reused for reduce",
    `<picture><source media="(prefers-reduced-motion: reduce)" srcset="assets/animated.webp"><img src="assets/animated.webp" alt="Logo" width="64" height="64"></picture>`,
    1,
    /reduced-motion source[\s\S]*is animated[\s\S]*no reduced-motion source was verified static/u,
  );
  runAuditFixture(
    "README audit ignores non-rendered examples",
    `\`\`\`md\n![Fenced](../outside.svg)\n[mark]: /etc/passwd\n\`\`\`\n\n    ![Indented](../outside.svg)\n\n\`![Inline][mark]\`\n<!-- <img src="/etc/shadow"> -->`,
    0,
    /Image blocks found: 0[\s\S]*No compatibility findings/u,
  );
  runAuditFixture(
    "README audit inline-code comment opener does not mask live image",
    `\`<!--\`\n<img src="/etc/passwd" alt="Logo" width="64" height="64">`,
    2,
    /relative repository path/u,
  );
};

const checkResponsiveParsingAndDescriptors = ({ runAuditFixture }) => {
  runAuditFixture(
    "README audit quoted HTML comment opener does not mask live image",
    `<img alt="<!--" src="safe.png" width="1" height="1">\n\n![leak](/etc/passwd)\n-->`,
    2,
    /relative repository path/u,
  );
  runAuditFixture(
    "README audit quoted HTML backtick does not mask live image",
    `<img alt="\`" src="assets/logo.svg" width="1" height="1">\n\n![leak](/etc/passwd)\n\`\n\``,
    2,
    /relative repository path/u,
  );
  runAuditFixture(
    "README audit quoted greater-than img attribute",
    `<img alt=">" src="/etc/passwd" width="1" height="1">`,
    2,
    /relative repository path/u,
  );
  runAuditFixture(
    "README audit ignores Markdown syntax inside HTML attributes",
    `<img alt="![example](/etc/passwd)" src="assets/logo.svg" width="1" height="1">`,
    0,
    /No compatibility findings/u,
  );
  runAuditFixture(
    "README audit quoted greater-than source attribute",
    `<picture><source data-label=">" srcset="/etc/passwd"><img src="assets/logo.svg" alt="Logo" width="1" height="1"></picture>`,
    2,
    /relative repository path/u,
  );
  runAuditFixture(
    "README audit unclosed picture fails closed",
    `<picture><source srcset="assets/animated.png"><img src="assets/static.png" alt="Logo" width="1" height="1">`,
    2,
    /HTML <picture> element is not closed/u,
  );
};

const checkResponsiveAttributesAndSize = ({ runAuditFixture }) => {
  for (const tag of ["img", "source"]) {
    runAuditFixture(
      `README audit over-limit live ${tag} tag`,
      `<${tag} data-padding="${"x".repeat(64 * 1024)}" src="assets/logo.svg">`,
      2,
      new RegExp(`HTML <${tag}> tag did not close within the 65536-byte syntax limit`, "u"),
    );
  }

  for (const [name, srcset] of [
    ["absolute", "assets/logo.svg,/etc/passwd.svg"],
    ["traversal", "assets/logo.svg,../outside.svg"],
    ["UNC", String.raw`assets/logo.svg,\\server\share\logo.svg`],
  ]) {
    runAuditFixture(
      `README audit no-whitespace srcset ${name}`,
      `<picture><source srcset="${srcset}"><img src="assets/logo.svg" alt="Logo" width="1" height="1"></picture>`,
      2,
      /relative repository path|escapes the repository root/u,
    );
  }
};

export const checkResponsiveImages = (context) => {
  checkSourceAttributesAndDescriptors(context);
  checkResponsiveParsingAndDescriptors(context);
  checkResponsiveAttributesAndSize(context);
};

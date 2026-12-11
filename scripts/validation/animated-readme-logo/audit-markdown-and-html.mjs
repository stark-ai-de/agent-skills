const checkMarkupAttributes = ({ runAuditFixture }) => {
  runAuditFixture(
    "README audit duplicate src preserves unsafe first value",
    `<img src="/etc/passwd" src="assets/logo.svg" alt="Logo" width="64" height="64">`,
    2,
    /duplicate src attributes[\s\S]*relative repository path/u,
  );
  runAuditFixture(
    "README audit reduced-motion source ordering",
    `<picture><source srcset="assets/animated.png"><source media="(prefers-reduced-motion: reduce)" srcset="assets/static.png"><img src="assets/static.png" alt="Logo" width="64" height="64"></picture>`,
    1,
    /verified-static reduced-motion source must precede animated candidate/u,
  );
  runAuditFixture(
    "README audit negated reduced-motion media is not accepted",
    `<picture><source media="not (prefers-reduced-motion: reduce)" srcset="assets/static.png"><source srcset="assets/animated.png"><img src="assets/static.png" alt="Logo" width="64" height="64"></picture>`,
    1,
    /not an unambiguous positive reduced-motion query[\s\S]*without a reduced-motion source/u,
  );
  runAuditFixture(
    "README audit animated img fallback fails despite static reduce",
    `<picture><source media="(prefers-reduced-motion: reduce)" srcset="assets/static.png"><img src="assets/animated.png" alt="Logo" width="64" height="64"></picture>`,
    1,
    /final <img> fallback[\s\S]*was not verified static/u,
  );
  runAuditFixture(
    "README audit missing img fallback",
    `<picture><source media="(prefers-reduced-motion: reduce)" srcset="assets/static.png"><source srcset="assets/animated.png"></picture>`,
    1,
    /picture is missing a final <img> fallback/u,
  );
  runAuditFixture(
    "README audit empty picture",
    `<picture></picture>`,
    1,
    /picture is missing a final <img> fallback/u,
  );
};

const checkCommentedFallbacks = ({ runAuditFixture }) => {
  runAuditFixture(
    "README audit ignores commented picture fallback",
    `<picture><!-- <img src="assets/static.png" alt="Logo" width="1" height="1"> --></picture>`,
    1,
    /picture is missing a final <img> fallback/u,
  );
  runAuditFixture(
    "README audit standalone img requires a candidate",
    `<img alt="Logo" width="1" height="1">`,
    1,
    /must contain a non-empty src or srcset candidate/u,
  );
  runAuditFixture(
    "README audit picture img requires a candidate",
    `<picture><img alt="Logo" width="1" height="1"></picture>`,
    1,
    /must contain a non-empty src or srcset candidate/u,
  );
};

const checkHiddenFallbacks = ({ runAuditFixture }) => {
  for (const [name, markup] of [
    ["hidden img fallback", '<img hidden src="assets/logo.svg" alt="Logo" width="1" height="1">'],
    [
      "display-none img fallback",
      '<img style="display:none" src="assets/logo.svg" alt="Logo" width="1" height="1">',
    ],
    [
      "hidden picture fallback",
      '<picture hidden><img src="assets/logo.svg" alt="Logo" width="1" height="1"></picture>',
    ],
    [
      "hidden wrapper around img fallback",
      '<div hidden><img src="assets/logo.svg" alt="Logo" width="1" height="1"></div>',
    ],
    [
      "display-none wrapper around picture fallback",
      '<div style="display:none"><picture><img src="assets/logo.svg" alt="Logo" width="1" height="1"></picture></div>',
    ],
    [
      "mismatched closer inside hidden wrapper",
      '<div hidden></bogus><img src="assets/logo.svg" alt="Logo" width="1" height="1">',
    ],
  ]) {
    runAuditFixture(
      `README audit rejects ${name}`,
      markup,
      1,
      /hidden(?: ancestor)? and cannot provide a meaningful/u,
    );
  }
};

const checkFallbackDimensions = ({ runAuditFixture }) => {
  for (const [dimension, value] of [
    ["width", "0"],
    ["width", "-1"],
    ["height", "wide"],
  ]) {
    const width = dimension === "width" ? value : "1";
    const height = dimension === "height" ? value : "1";
    runAuditFixture(
      `README audit rejects invalid ${dimension} ${value}`,
      `<img src="assets/logo.svg" alt="Logo" width="${width}" height="${height}">`,
      1,
      new RegExp(`<img> ${dimension} must be a positive integer`, "u"),
    );
  }

  runAuditFixture(
    "README audit source after final img is rejected structurally",
    `<picture><source srcset="assets/static.png"><img src="assets/static.png" alt="Logo" width="1" height="1"><source srcset="assets/static.png"></picture>`,
    1,
    /final <img> fallback must follow every <source> candidate/u,
  );
};

export const checkAuditMarkup = (context) => {
  checkMarkupAttributes(context);
  checkCommentedFallbacks(context);
  checkHiddenFallbacks(context);
  checkFallbackDimensions(context);
};

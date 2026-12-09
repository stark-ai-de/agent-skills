import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const listInvalidXmlSources = () => {
  const invalidSources = [
    [
      "invalid-character-reference",
      '<svg xmlns="http://www.w3.org/2000/svg" width="2" height="1"><text>&#0;</text></svg>',
    ],
    [
      "wrong-root-namespace",
      '<svg xmlns="urn:not-svg" width="2" height="1"><rect width="1" height="1"/></svg>',
    ],
    [
      "raw-cdata-terminator",
      '<svg xmlns="http://www.w3.org/2000/svg" width="2" height="1"><text>bad]]>text</text></svg>',
    ],
    [
      "malformed-comment-ending",
      '<svg xmlns="http://www.w3.org/2000/svg" width="2" height="1"><!--bad---></svg>',
    ],
    [
      "malformed-xml-declaration",
      '<?xml garbage?><svg xmlns="http://www.w3.org/2000/svg" width="2" height="1"/>',
    ],
    [
      "undeclared-xlink-prefix",
      '<svg xmlns="http://www.w3.org/2000/svg" width="2" height="1"><defs><rect id="mark" width="1" height="1"/></defs><use xlink:href="#mark"/></svg>',
    ],
    [
      "aliased-external-xlink",
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:foo="http://www.w3.org/1999/xlink" width="2" height="1"><use foo:href="https://example.invalid/mark.svg#mark"/></svg>',
    ],
    [
      "external-xml-base",
      '<svg xmlns="http://www.w3.org/2000/svg" xml:base="https://example.invalid/"><defs><rect id="mark" width="1" height="1"/></defs><use href="#mark"/></svg>',
    ],
    [
      "foreign-default-namespace-child",
      '<svg xmlns="http://www.w3.org/2000/svg" width="2" height="1"><g xmlns="urn:not-svg"><rect width="1" height="1"/></g></svg>',
    ],
    [
      "reset-default-namespace-child",
      '<svg xmlns="http://www.w3.org/2000/svg" width="2" height="1"><g xmlns=""><rect width="1" height="1"/></g></svg>',
    ],
    [
      "split-style-external-reference",
      '<svg xmlns="http://www.w3.org/2000/svg" width="2" height="1"><style>.mark{fill:u<!--split-->rl(https://example.invalid/paint.svg#paint)}</style><rect class="mark" width="1" height="1"/></svg>',
    ],
  ];

  return { invalidSources };
};

const checkInvalidXmlSourceRecipes = ({ run, exporterCli, exportRoot, invalidSources }) => {
  for (const [name, svg] of invalidSources) {
    writeFileSync(path.join(exportRoot, `${name}.svg`), svg);
    writeFileSync(
      path.join(exportRoot, `${name}-recipe.mjs`),
      readFileSync(path.join(exportRoot, "recipe.mjs"), "utf-8").replace(
        'source: "logo.svg"',
        `source: "${name}.svg"`,
      ),
    );

    const result = run(process.execPath, [
      exporterCli,
      "--root",
      exportRoot,
      "--recipe",
      `${name}-recipe.mjs`,
      "--check",
      "--json",
    ]);

    assert.equal(result.status, 1, result.output);
    assert.match(result.stdout, /"code":"INVALID_SOURCE"/u);
  }

  const namespaceLessSvg =
    '<svg width="2" height="1" viewBox="0 0 2 1"><rect width="1" height="1"/></svg>';

  writeFileSync(path.join(exportRoot, "namespace-less.svg"), namespaceLessSvg);

  return { namespaceLessSvg };
};

const checkNamespaceLessRecipe = ({ run, exporterCli, exportRoot, namespaceLessSvg }) => {
  writeFileSync(
    path.join(exportRoot, "namespace-less-recipe.mjs"),
    `export default {
  schemaVersion: 1,
  source: "namespace-less.svg",
  staticOutput: "assets/namespace-less.png",
  animatedOutput: "assets/namespace-less.gif",
  width: 2,
  height: 1,
  fps: 10,
  frameCount: 2,
  renderFrame() { return ${JSON.stringify(namespaceLessSvg)}; },
};\n`,
  );

  const accepted = run(process.execPath, [
    exporterCli,
    "--root",
    exportRoot,
    "--recipe",
    "namespace-less-recipe.mjs",
    "--check",
    "--json",
  ]);

  assert.equal(accepted.status, 0, accepted.output);

  const prefixedSvg =
    '<s:svg xmlns:s="http://www.w3.org/2000/svg" width="2" height="1" viewBox="0 0 2 1"><s:g><s:rect width="1" height="1"/></s:g></s:svg>';

  writeFileSync(path.join(exportRoot, "prefixed-svg.svg"), prefixedSvg);

  return { prefixedSvg };
};

const checkPrefixedNamespaceRecipe = ({ run, exporterCli, exportRoot, prefixedSvg }) => {
  writeFileSync(
    path.join(exportRoot, "prefixed-svg-recipe.mjs"),
    `export default {
  schemaVersion: 1,
  source: "prefixed-svg.svg",
  staticOutput: "assets/prefixed-svg.png",
  animatedOutput: "assets/prefixed-svg.gif",
  width: 2,
  height: 1,
  fps: 10,
  frameCount: 2,
  renderFrame() { return ${JSON.stringify(prefixedSvg)}; },
};\n`,
  );

  const prefixedAccepted = run(process.execPath, [
    exporterCli,
    "--root",
    exportRoot,
    "--recipe",
    "prefixed-svg-recipe.mjs",
    "--check",
    "--json",
  ]);

  assert.equal(prefixedAccepted.status, 0, prefixedAccepted.output);

  const bomSvg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="2" height="1"><rect width="1" height="1"/></svg>';

  writeFileSync(
    path.join(exportRoot, "bom-prefixed.svg"),
    Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(bomSvg)]),
  );

  return { bomSvg };
};

const checkBomRecipe = ({ run, exporterCli, exportRoot, bomSvg }) => {
  writeFileSync(
    path.join(exportRoot, "bom-prefixed-recipe.mjs"),
    `export default {
  schemaVersion: 1,
  source: "bom-prefixed.svg",
  staticOutput: "assets/bom-prefixed.png",
  animatedOutput: "assets/bom-prefixed.gif",
  width: 2,
  height: 1,
  fps: 10,
  frameCount: 2,
  renderFrame() { return ${JSON.stringify(`\uFEFF${bomSvg}`)}; },
};\n`,
  );

  const bomAccepted = run(process.execPath, [
    exporterCli,
    "--root",
    exportRoot,
    "--recipe",
    "bom-prefixed-recipe.mjs",
    "--check",
    "--json",
  ]);

  assert.equal(bomAccepted.status, 0, bomAccepted.output);
};

const enforcesXmlCharacterAndSvgNamespaceRules = ({ run, exporterCli, exportRoot }) => {
  const { invalidSources } = listInvalidXmlSources();

  const { namespaceLessSvg } = checkInvalidXmlSourceRecipes({
    run,
    exporterCli,
    exportRoot,
    invalidSources,
  });

  const { prefixedSvg } = checkNamespaceLessRecipe({
    run,
    exporterCli,
    exportRoot,
    namespaceLessSvg,
  });

  const { bomSvg } = checkPrefixedNamespaceRecipe({
    run,
    exporterCli,
    exportRoot,
    prefixedSvg,
  });

  checkBomRecipe({ run, exporterCli, exportRoot, bomSvg });
};

export const checkXmlContract = (context) => {
  context.check("README logo exporter enforces XML character and SVG namespace rules", () =>
    enforcesXmlCharacterAndSvgNamespaceRules(context),
  );
};

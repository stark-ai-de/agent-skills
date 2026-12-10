import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const checkLocalSvgReference = ({ run, exporterCli, exportRoot }) => {
  const localSvg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="2" height="1"><defs><rect id="mark" width="1" height="1"/></defs><use href="#mark"/></svg>';

  writeFileSync(path.join(exportRoot, "local-reference.svg"), localSvg);
  writeFileSync(
    path.join(exportRoot, "local-reference-recipe.mjs"),
    `export default {
  schemaVersion: 1,
  source: "local-reference.svg",
  staticOutput: "assets/local-reference.png",
  animatedOutput: "assets/local-reference.gif",
  width: 2,
  height: 1,
  fps: 10,
  frameCount: 2,
  renderFrame() { return ${JSON.stringify(localSvg)}; },
};\n`,
  );

  const accepted = run(process.execPath, [
    exporterCli,
    "--root",
    exportRoot,
    "--recipe",
    "local-reference-recipe.mjs",
    "--check",
    "--json",
  ]);

  assert.equal(accepted.status, 0, accepted.output);

  const xmlIdSvg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="2" height="1"><defs><rect xml:id="mark" width="1" height="1"/></defs><use href="#mark"/></svg>';

  writeFileSync(path.join(exportRoot, "xml-id-reference.svg"), xmlIdSvg);

  return { localSvg, xmlIdSvg };
};

const checkXmlIdReference = ({ run, exporterCli, exportRoot, localSvg, xmlIdSvg }) => {
  writeFileSync(
    path.join(exportRoot, "xml-id-reference-recipe.mjs"),
    `export default {
  schemaVersion: 1,
  source: "xml-id-reference.svg",
  staticOutput: "assets/xml-id-reference.png",
  animatedOutput: "assets/xml-id-reference.gif",
  width: 2,
  height: 1,
  fps: 10,
  frameCount: 2,
  renderFrame() { return ${JSON.stringify(xmlIdSvg)}; },
};\n`,
  );

  const xmlIdAccepted = run(process.execPath, [
    exporterCli,
    "--root",
    exportRoot,
    "--recipe",
    "xml-id-reference-recipe.mjs",
    "--check",
    "--json",
  ]);

  assert.equal(xmlIdAccepted.status, 0, xmlIdAccepted.output);

  writeFileSync(
    path.join(exportRoot, "external-reference.svg"),
    localSvg.replace('href="#mark"', 'href="https://example.invalid/mark.svg#mark"'),
  );
  writeFileSync(
    path.join(exportRoot, "external-reference-recipe.mjs"),
    readFileSync(path.join(exportRoot, "recipe.mjs"), "utf-8").replace(
      'source: "logo.svg"',
      'source: "external-reference.svg"',
    ),
  );
};

const checkExternalSvgReference = ({ run, exporterCli, exportRoot }) => {
  const rejected = run(process.execPath, [
    exporterCli,
    "--root",
    exportRoot,
    "--recipe",
    "external-reference-recipe.mjs",
    "--check",
    "--json",
  ]);

  assert.equal(rejected.status, 1, rejected.output);
  assert.match(rejected.stdout, /"code":"INVALID_SOURCE"/u);
};

const allowsResolvedSameDocumentSvgFragmentsOnly = ({ run, exporterCli, exportRoot }) => {
  const { localSvg, xmlIdSvg } = checkLocalSvgReference({ run, exporterCli, exportRoot });
  checkXmlIdReference({ run, exporterCli, exportRoot, localSvg, xmlIdSvg });
  checkExternalSvgReference({ run, exporterCli, exportRoot });
};

const checkTextWithUrlSyntax = ({ run, exporterCli, exportRoot }) => {
  const textSvg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="2" height="1"><text>See url(example) docs</text></svg>';

  writeFileSync(path.join(exportRoot, "url-text.svg"), textSvg);
  writeFileSync(
    path.join(exportRoot, "url-text-recipe.mjs"),
    `export default {
  schemaVersion: 1,
  source: "url-text.svg",
  staticOutput: "assets/url-text.png",
  animatedOutput: "assets/url-text.gif",
  width: 2,
  height: 1,
  fps: 10,
  frameCount: 2,
  renderFrame() { return ${JSON.stringify(textSvg)}; },
};\n`,
  );

  const accepted = run(process.execPath, [
    exporterCli,
    "--root",
    exportRoot,
    "--recipe",
    "url-text-recipe.mjs",
    "--check",
    "--json",
  ]);

  assert.equal(accepted.status, 0, accepted.output);

  writeFileSync(
    path.join(exportRoot, "encoded-external.svg"),
    '<svg xmlns="http://www.w3.org/2000/svg" width="2" height="1"><rect width="1" height="1" fill="u&#114;l(https://example.invalid/paint.svg#paint)"/></svg>',
  );
};

const checkEncodedExternalSvg = ({ run, exporterCli, exportRoot }) => {
  writeFileSync(
    path.join(exportRoot, "encoded-external-recipe.mjs"),
    readFileSync(path.join(exportRoot, "recipe.mjs"), "utf-8").replace(
      'source: "logo.svg"',
      'source: "encoded-external.svg"',
    ),
  );

  const rejected = run(process.execPath, [
    exporterCli,
    "--root",
    exportRoot,
    "--recipe",
    "encoded-external-recipe.mjs",
    "--check",
    "--json",
  ]);

  assert.equal(rejected.status, 1, rejected.output);
  assert.match(rejected.stdout, /"code":"INVALID_SOURCE"/u);
};

const scansOnlyDecodedSvgReferenceBearingContent = ({ run, exporterCli, exportRoot }) => {
  checkTextWithUrlSyntax({ run, exporterCli, exportRoot });
  checkEncodedExternalSvg({ run, exporterCli, exportRoot });
};

export const checkSvgReferences = (context) => {
  context.check("README logo exporter allows resolved same-document SVG fragments only", () =>
    allowsResolvedSameDocumentSvgFragmentsOnly(context),
  );
  context.check("README logo exporter scans only decoded SVG reference-bearing content", () =>
    scansOnlyDecodedSvgReferenceBearingContent(context),
  );
};

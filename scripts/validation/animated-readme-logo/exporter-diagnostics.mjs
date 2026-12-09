import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const classifiesRecipeModuleFailuresAsValidation = ({ run, exporterCli, exportRoot }) => {
  const privateMarker = "private-module-evaluation-marker";
  writeFileSync(path.join(exportRoot, "syntax-error-recipe.mjs"), "export default {");
  writeFileSync(
    path.join(exportRoot, "evaluation-error-recipe.mjs"),
    `throw new Error(${JSON.stringify(privateMarker)});\n`,
  );

  for (const recipe of ["syntax-error-recipe.mjs", "evaluation-error-recipe.mjs"]) {
    const result = run(process.execPath, [
      exporterCli,
      "--root",
      exportRoot,
      "--recipe",
      recipe,
      "--check",
      "--json",
    ]);

    assert.equal(result.status, 1, result.output);
    assert.match(result.stdout, /"code":"RECIPE_LOAD_FAILED"/u);
    assert.doesNotMatch(result.output, new RegExp(privateMarker, "u"));
  }

  const missingModuleMarker = "private-missing-recipe-dependency";
  writeFileSync(
    path.join(exportRoot, "missing-import-recipe.mjs"),
    `import ${JSON.stringify(`./${missingModuleMarker}.mjs`)};\nexport default {};\n`,
  );

  const missingImport = run(process.execPath, [
    exporterCli,
    "--root",
    exportRoot,
    "--recipe",
    "missing-import-recipe.mjs",
    "--check",
    "--json",
  ]);

  assert.equal(missingImport.status, 2, missingImport.output);
  assert.match(missingImport.stdout, /"code":"RECIPE_LOAD_FAILED"/u);
  assert.doesNotMatch(missingImport.output, new RegExp(missingModuleMarker, "u"));
};

const redactsUnknownArgumentValues = ({ run, exporterCli, temp }) => {
  const privateMarker = path.join(temp, "private-repository", "secret-bearing-token");

  for (const args of [
    [exporterCli, "--json", privateMarker],
    [exporterCli, privateMarker],
  ]) {
    const result = run(process.execPath, args);
    assert.equal(result.status, 2, result.output);
    assert.match(result.output, /UNKNOWN_OPTION/u);
    assert.doesNotMatch(result.output, new RegExp(privateMarker.replaceAll("\\", "\\\\"), "u"));
  }
};

const redactsUnsupportedRecipeFieldNames = ({ run, exporterCli, exportRoot }) => {
  const privateMarker = "private-secret-bearing-recipe-field";
  writeFileSync(
    path.join(exportRoot, "unknown-field-recipe.mjs"),
    readFileSync(path.join(exportRoot, "recipe.mjs"), "utf-8").replace(
      "schemaVersion: 1,",
      `schemaVersion: 1,\n  ${JSON.stringify(privateMarker)}: true,`,
    ),
  );

  const result = run(process.execPath, [
    exporterCli,
    "--root",
    exportRoot,
    "--recipe",
    "unknown-field-recipe.mjs",
    "--check",
    "--json",
  ]);

  assert.equal(result.status, 1, result.output);
  assert.match(result.stdout, /"code":"INVALID_RECIPE"/u);
  assert.doesNotMatch(result.output, new RegExp(privateMarker, "u"));
};

export const checkDiagnostics = (context) => {
  context.check("README logo exporter classifies recipe module failures as validation", () =>
    classifiesRecipeModuleFailuresAsValidation(context),
  );
  context.check("README logo exporter redacts unknown argument values", () =>
    redactsUnknownArgumentValues(context),
  );
  context.check("README logo exporter redacts unsupported recipe field names", () =>
    redactsUnsupportedRecipeFieldNames(context),
  );
};

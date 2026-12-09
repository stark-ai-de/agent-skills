import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const checkNondeterministicFrames = ({ exportRoot }) => {
  const recipePrefix = `const base = {
  schemaVersion: 1,
  source: "logo.svg",
  width: 2,
  height: 1,
  fps: 10,
  frameCount: 2,
};\n`;

  writeFileSync(
    path.join(exportRoot, "nondeterministic-recipe.mjs"),
    `${recipePrefix}let count = 0;
export default {
  ...base,
  staticOutput: "assets/nondeterministic.png",
  animatedOutput: "assets/nondeterministic.gif",
  renderFrame({ width, height }) {
    count += 1;
    return \`<svg xmlns="http://www.w3.org/2000/svg" width="\${width}" height="\${height}" data-count="\${count}"><rect width="1" height="1" /></svg>\`;
  },
};\n`,
  );
  writeFileSync(
    path.join(exportRoot, "multi-root-recipe.mjs"),
    `${recipePrefix}export default {
  ...base,
  staticOutput: "assets/multi-root.png",
  animatedOutput: "assets/multi-root.gif",
  renderFrame({ width, height }) {
    return \`<svg xmlns="http://www.w3.org/2000/svg" width="\${width}" height="\${height}"></svg><svg xmlns="http://www.w3.org/2000/svg" width="\${width}" height="\${height}"></svg>\`;
  },
};\n`,
  );
};

const checkMultiRootFrames = ({ run, exporterCli, exportRoot }) => {
  writeFileSync(
    path.join(exportRoot, "interior-nondeterministic-recipe.mjs"),
    `let calls = 0;
export default {
  schemaVersion: 1,
  source: "logo.svg",
  staticOutput: "assets/interior-nondeterministic.png",
  animatedOutput: "assets/interior-nondeterministic.gif",
  width: 2,
  height: 1,
  fps: 10,
  frameCount: 3,
  renderFrame({ frameIndex, width, height }) {
    const pass = Math.floor(calls / 3);
    calls += 1;
    const marker = frameIndex === 1 ? pass : frameIndex;
    return \`<svg xmlns="http://www.w3.org/2000/svg" width="\${width}" height="\${height}" data-marker="\${marker}"><rect width="1" height="1" /></svg>\`;
  },
};\n`,
  );

  for (const [recipe, code] of [
    ["nondeterministic-recipe.mjs", "NONDETERMINISTIC_RECIPE"],
    ["interior-nondeterministic-recipe.mjs", "NONDETERMINISTIC_RECIPE"],
    ["multi-root-recipe.mjs", "INVALID_FRAME"],
  ]) {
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
    assert.match(result.stdout, new RegExp(`"code":"${code}"`, "u"));
  }
};

const rejectsNondeterministicAndMultiRootFrames = ({ run, exporterCli, exportRoot }) => {
  checkNondeterministicFrames({ exportRoot });
  checkMultiRootFrames({ run, exporterCli, exportRoot });
};

const rejectsMissingFfmpegCapabilities = ({
  run,
  exporterCli,
  temp,
  exportRoot,
  exporterEnvironment,
}) => {
  const result = run(
    process.execPath,
    [exporterCli, "--root", exportRoot, "--recipe", "recipe.mjs", "--replace", "--json"],
    {
      cwd: temp,
      env: { ...exporterEnvironment, LOGO_EXPORT_MISSING_FILTERS: "1" },
    },
  );

  assert.equal(result.status, 1, result.output);
  assert.match(result.stdout, /"code":"MISSING_TOOL_CAPABILITY"/u);
};

const reportsMissingCapability = ({ run, exporterCli, temp, exportRoot }) => {
  const missingTools = path.join(temp, "missing-export-tools");
  mkdirSync(missingTools);

  const result = run(
    process.execPath,
    [exporterCli, "--root", exportRoot, "--recipe", "recipe.mjs", "--replace", "--json"],
    { cwd: temp, env: { ...process.env, PATH: missingTools } },
  );

  assert.equal(result.status, 1, result.output);
  assert.match(result.stdout, /"code":"MISSING_OR_BROKEN_TOOL"/u);
  assert.match(result.stdout, /references\/local-tooling\.md/u);
  assert.doesNotMatch(result.stdout, new RegExp(exportRoot.replaceAll("\\", "\\\\"), "u"));
};

export const checkFrameValidity = (context) => {
  context.check("README logo exporter rejects nondeterministic and multi-root frames", () =>
    rejectsNondeterministicAndMultiRootFrames(context),
  );
  context.check("README logo exporter rejects missing FFmpeg capabilities", () =>
    rejectsMissingFfmpegCapabilities(context),
  );
  context.check("README logo exporter reports missing capability", () =>
    reportsMissingCapability(context),
  );
};

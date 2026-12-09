import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const readOnlyRecipeCheck = ({ run, exporterCli, temp, exportRoot, exportAssets }) => {
  const result = run(
    process.execPath,
    [exporterCli, "--root", exportRoot, "--recipe", "recipe.mjs", "--check", "--json"],
    { cwd: temp },
  );

  assert.equal(result.status, 0, result.output);
  const payload = JSON.parse(result.stdout);
  assert.equal(payload.status, "checked");
  assert.equal(payload.frameCount, 2);
  assert.equal(existsSync(path.join(exportAssets, "logo-static.png")), false);
  assert.equal(existsSync(path.join(exportAssets, "logo-animated.gif")), false);
};

const makeFrameBudgetFixtures = () => {
  const frame =
    '<svg xmlns="http://www.w3.org/2000/svg" width="2" height="1"><text x="0" y="1">é</text></svg>';

  const exactBudget = Buffer.byteLength(frame, "utf-8") * 2;

  return { frame, exactBudget };
};

const checkFrameBudgets = ({ run, exporterCli, exportRoot, exportAssets, frame, exactBudget }) => {
  for (const { name, budget, expectedStatus } of [
    { name: "frame-budget-boundary", budget: exactBudget, expectedStatus: 0 },
    { name: "frame-budget-exceeded", budget: exactBudget - 1, expectedStatus: 1 },
  ]) {
    writeFileSync(
      path.join(exportRoot, `${name}-recipe.mjs`),
      `export default {
  schemaVersion: 1,
  source: "logo.svg",
  staticOutput: "assets/${name}.png",
  animatedOutput: "assets/${name}.gif",
  width: 2,
  height: 1,
  fps: 10,
  frameCount: 2,
  maxTotalFrameBytes: ${budget},
  renderFrame() { return ${JSON.stringify(frame)}; },
};\n`,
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

    assert.equal(result.status, expectedStatus, result.output);
    const payload = JSON.parse(result.stdout);

    if (expectedStatus === 0) {
      assert.equal(payload.maxTotalFrameBytes, exactBudget);
    } else {
      assert.deepEqual(
        payload.errors.map(({ code }) => code),
        ["INVALID_FRAME"],
      );
    }

    assert.equal(existsSync(path.join(exportAssets, `${name}.png`)), false);
    assert.equal(existsSync(path.join(exportAssets, `${name}.gif`)), false);
  }
};

const enforcesTheCumulativeUtf8FrameByteBudget = ({
  run,
  exporterCli,
  exportRoot,
  exportAssets,
}) => {
  const { frame, exactBudget } = makeFrameBudgetFixtures();
  checkFrameBudgets({ run, exporterCli, exportRoot, exportAssets, frame, exactBudget });
};

const parsesCanonicalAndRenderedSvgXml = ({ run, exporterCli, exportRoot }) => {
  writeFileSync(
    path.join(exportRoot, "malformed-source.svg"),
    '<svg xmlns="http://www.w3.org/2000/svg" width="2" height="1"><g></svg>',
  );
  writeFileSync(
    path.join(exportRoot, "malformed-source-recipe.mjs"),
    readFileSync(path.join(exportRoot, "recipe.mjs"), "utf-8").replace(
      'source: "logo.svg"',
      'source: "malformed-source.svg"',
    ),
  );
  writeFileSync(
    path.join(exportRoot, "malformed-frame-recipe.mjs"),
    `export default {
  schemaVersion: 1,
  source: "logo.svg",
  staticOutput: "assets/malformed-frame.png",
  animatedOutput: "assets/malformed-frame.gif",
  width: 2,
  height: 1,
  fps: 10,
  frameCount: 2,
  renderFrame({ width, height }) {
    return \`<svg xmlns="http://www.w3.org/2000/svg" width="\${width}" height="\${height}"><g></svg>\`;
  },
};\n`,
  );

  for (const [recipe, code] of [
    ["malformed-source-recipe.mjs", "INVALID_SOURCE"],
    ["malformed-frame-recipe.mjs", "INVALID_FRAME"],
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

const rejectsDeclarativeSvgAnimationInRenderedFrames = ({ run, exporterCli, exportRoot }) => {
  const svgPrefix =
    '<svg xmlns="http://www.w3.org/2000/svg" width="2" height="1"><defs><rect id="mark" width="1" height="1"/><path id="motion" d="M0 0h1"/></defs>';

  const frames = [
    [
      "set-external-href",
      `${svgPrefix}<use href="#mark"><set attributeName="href" to="https://example.invalid/mark.svg"/></use></svg>`,
    ],
    [
      "animate-external-href",
      `${svgPrefix}<use href="#mark"><animate attributeName="href" values="#mark;https://example.invalid/mark.svg"/></use></svg>`,
    ],
    ["animate-color", `${svgPrefix}<rect><animateColor attributeName="fill"/></rect></svg>`],
    ["animate-motion", `${svgPrefix}<rect><animateMotion path="M0 0h1"/></rect></svg>`],
    [
      "animate-transform",
      `${svgPrefix}<rect><animateTransform attributeName="transform"/></rect></svg>`,
    ],
    ["discard", `${svgPrefix}<rect><discard begin="1s"/></rect></svg>`],
    ["mpath", `${svgPrefix}<mpath href="#motion"/></svg>`],
  ];

  for (const [name, frame] of frames) {
    writeFileSync(
      path.join(exportRoot, `${name}-frame-recipe.mjs`),
      `export default {
  schemaVersion: 1,
  source: "logo.svg",
  staticOutput: "assets/${name}-frame.png",
  animatedOutput: "assets/${name}-frame.gif",
  width: 2,
  height: 1,
  fps: 10,
  frameCount: 2,
  renderFrame() { return ${JSON.stringify(frame)}; },
};\n`,
    );

    const result = run(process.execPath, [
      exporterCli,
      "--root",
      exportRoot,
      "--recipe",
      `${name}-frame-recipe.mjs`,
      "--check",
      "--json",
    ]);

    assert.equal(result.status, 1, result.output);
    assert.match(result.stdout, /"code":"INVALID_FRAME"/u);
  }
};

export const checkSvgInputs = (context) => {
  context.check("README logo exporter read-only recipe check", () => readOnlyRecipeCheck(context));
  context.check("README logo exporter enforces the cumulative UTF-8 frame-byte budget", () =>
    enforcesTheCumulativeUtf8FrameByteBudget(context),
  );
  context.check("README logo exporter parses canonical and rendered SVG XML", () =>
    parsesCanonicalAndRenderedSvgXml(context),
  );
  context.check("README logo exporter rejects declarative SVG animation in rendered frames", () =>
    rejectsDeclarativeSvgAnimationInRenderedFrames(context),
  );
};

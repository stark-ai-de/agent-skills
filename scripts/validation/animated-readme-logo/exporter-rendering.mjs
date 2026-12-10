import assert from "node:assert/strict";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

const createExporterEnvironment = ({ fakeTools, exporterPng, exporterGif, exporterLog }) => {
  const exporterEnvironment = {
    ...process.env,
    PATH: `${fakeTools}${path.delimiter}${process.env.PATH ?? ""}`,
    LOGO_EXPORT_PNG: exporterPng,
    LOGO_EXPORT_GIF: exporterGif,
    LOGO_EXPORT_LOG: exporterLog,
    FFREPORT: "unexpected-export-report.log",
  };

  return { exporterEnvironment };
};

const writeStatefulFrameRecipe = ({
  run,
  exporterCli,
  temp,
  exportRoot,
  exporterLog,
  exporterEnvironment,
}) => {
  const frame =
    '<svg xmlns="http://www.w3.org/2000/svg" width="2" height="1"><rect width="1" height="1"/></svg>';

  const largerFrame = frame.replace("</svg>", "<desc>x</desc></svg>");
  const budget = Buffer.byteLength(frame, "utf-8") * 2;
  writeFileSync(
    path.join(exportRoot, "stateful-frame-budget-recipe.mjs"),
    `let calls = 0;
export default {
  schemaVersion: 1,
  source: "logo.svg",
  staticOutput: "assets/stateful-frame-budget.png",
  animatedOutput: "assets/stateful-frame-budget.gif",
  width: 2,
  height: 1,
  fps: 10,
  frameCount: 2,
  maxTotalFrameBytes: ${budget},
  renderFrame() {
    calls += 1;
    return calls <= 4 ? ${JSON.stringify(frame)} : ${JSON.stringify(largerFrame)};
  },
};\n`,
  );

  const rsvgRecords = () =>
    existsSync(exporterLog)
      ? readFileSync(exporterLog, "utf-8")
          .split("\n")
          .filter((line) => line.includes('"tool":"rsvg"')).length
      : 0;

  const before = rsvgRecords();

  const result = run(
    process.execPath,
    [exporterCli, "--root", exportRoot, "--recipe", "stateful-frame-budget-recipe.mjs", "--json"],
    { cwd: temp, env: exporterEnvironment },
  );

  assert.equal(result.status, 0, result.output);
  assert.equal(rsvgRecords() - before, 2);
};

const checkVerifiedFrameBytes = ({ exportAssets, exporterLog }) => {
  assert.equal(existsSync(path.join(exportAssets, "stateful-frame-budget.png")), true);
  assert.equal(existsSync(path.join(exportAssets, "stateful-frame-budget.gif")), true);
  rmSync(path.join(exportAssets, "stateful-frame-budget.png"));
  rmSync(path.join(exportAssets, "stateful-frame-budget.gif"));
  writeFileSync(exporterLog, "");
};

const emitsTheFrameBytesVerifiedByTwoCompletePasses = ({
  run,
  exporterCli,
  temp,
  exportRoot,
  exportAssets,
  exporterLog,
  exporterEnvironment,
}) => {
  writeStatefulFrameRecipe({
    run,
    exporterCli,
    temp,
    exportRoot,
    exporterLog,
    exporterEnvironment,
  });
  checkVerifiedFrameBytes({ exportAssets, exporterLog });
};

export const checkRendering = (context) => {
  Object.assign(context, createExporterEnvironment(context));
  context.check("README logo exporter emits the frame bytes verified by two complete passes", () =>
    emitsTheFrameBytesVerifiedByTwoCompletePasses(context),
  );
};

import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, rmSync } from "node:fs";
import path from "node:path";
import { inspectAnimatedImageFile } from "../../../skills/engineering-workflows/animated-readme-logo/scripts/lib/animated-image.mjs";

const checkInitialExport = ({
  run,
  exporterCli,
  temp,
  exportRoot,
  exportAssets,
  exporterEnvironment,
}) => {
  const args = [exporterCli, "--root", exportRoot, "--recipe", "recipe.mjs", "--json"];
  const first = run(process.execPath, args, { cwd: temp, env: exporterEnvironment });
  assert.equal(first.status, 0, first.output);
  const firstPayload = JSON.parse(first.stdout);
  assert.equal(firstPayload.status, "completed");
  assert.deepEqual(firstPayload.tools, {
    rsvgVersion: "rsvg-convert 1.0",
    ffmpegVersion: "ffmpeg 1.0",
  });
  assert.equal(firstPayload.recoveryRetained, false);
  const staticOutput = path.join(exportAssets, "logo-static.png");
  const animatedOutput = path.join(exportAssets, "logo-animated.gif");
  const firstStatic = readFileSync(staticOutput);
  const firstAnimated = readFileSync(animatedOutput);
  const inspected = inspectAnimatedImageFile(animatedOutput);

  return { args, staticOutput, animatedOutput, firstStatic, firstAnimated, inspected };
};

const checkRefusedAndReplacedExports = ({
  run,
  temp,
  exporterEnvironment,
  args,
  staticOutput,
  animatedOutput,
  firstStatic,
  firstAnimated,
  inspected,
}) => {
  assert.equal(inspected.width, 2);
  assert.equal(inspected.height, 1);
  assert.equal(inspected.frameCount, 2);
  assert.equal(inspected.loop, "infinite");
  assert.deepEqual(inspected.frameDelaysCentiseconds, [10, 10]);
  assert.equal(inspected.durationCentiseconds, 20);

  const refused = run(process.execPath, args, { cwd: temp, env: exporterEnvironment });
  assert.equal(refused.status, 1, refused.output);
  assert.match(refused.stdout, /"code":"OUTPUT_EXISTS"/u);
  assert.deepEqual(readFileSync(staticOutput), firstStatic);
  assert.deepEqual(readFileSync(animatedOutput), firstAnimated);

  const second = run(process.execPath, [...args, "--replace"], {
    cwd: temp,
    env: exporterEnvironment,
  });

  return { second };
};

const checkRecoveryBackups = ({
  exportAssets,
  exporterLog,
  staticOutput,
  animatedOutput,
  firstStatic,
  firstAnimated,
  second,
}) => {
  assert.equal(second.status, 0, second.output);
  assert.equal(JSON.parse(second.stdout).recoveryRetained, true);
  assert.deepEqual(readFileSync(staticOutput), firstStatic);
  assert.deepEqual(readFileSync(animatedOutput), firstAnimated);

  const retainedRecovery = readdirSync(exportAssets).filter((entry) =>
    entry.startsWith(".readme-logo-"),
  );

  assert.equal(retainedRecovery.length, 2);
  const retainedStatic = retainedRecovery.find((entry) => entry.includes("static-stage"));
  const retainedAnimated = retainedRecovery.find((entry) => entry.includes("animated-stage"));
  assert.deepEqual(
    readFileSync(path.join(exportAssets, retainedStatic, "backup-logo-static.png")),
    firstStatic,
  );
  assert.deepEqual(
    readFileSync(path.join(exportAssets, retainedAnimated, "backup-logo-animated.gif")),
    firstAnimated,
  );

  for (const entry of retainedRecovery) {
    rmSync(path.join(exportAssets, entry), { recursive: true, force: true });
  }

  const records = readFileSync(exporterLog, "utf-8")
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line));

  return { records };
};

const checkRenderingToolRecords = ({ exportRoot, records }) => {
  const rsvg = records.find((record) => record.tool === "rsvg");
  const ffmpeg = records.filter((record) => record.tool === "ffmpeg");
  assert.deepEqual(rsvg.env, {
    LANG: "C",
    LC_ALL: "C",
    SOURCE_DATE_EPOCH: "0",
    TZ: "UTC",
  });
  assert.equal(ffmpeg.length, 4);
  assert.equal(
    ffmpeg.every((record) => !("FFREPORT" in record.env)),
    true,
  );
  assert.equal(existsSync(path.join(exportRoot, "unexpected-export-report.log")), false);
  assert.equal(
    ffmpeg.every((record) => record.args.includes("-threads")),
    true,
  );
  assert.equal(
    ffmpeg.some((record) => record.args.includes("-map_metadata")),
    true,
  );
  assert.equal(
    ffmpeg.some((record) => record.args.includes("-bitexact")),
    true,
  );
  assert.equal(
    ffmpeg.some((record) => record.args.includes("-loop")),
    true,
  );
};

const deterministicAtomicExport = ({
  run,
  exporterCli,
  temp,
  exportRoot,
  exportAssets,
  exporterLog,
  exporterEnvironment,
}) => {
  const { args, staticOutput, animatedOutput, firstStatic, firstAnimated, inspected } =
    checkInitialExport({ run, exporterCli, temp, exportRoot, exportAssets, exporterEnvironment });

  const { second } = checkRefusedAndReplacedExports({
    run,
    temp,
    exporterEnvironment,
    args,
    staticOutput,
    animatedOutput,
    firstStatic,
    firstAnimated,
    inspected,
  });

  const { records } = checkRecoveryBackups({
    exportAssets,
    exporterLog,
    staticOutput,
    animatedOutput,
    firstStatic,
    firstAnimated,
    second,
  });

  checkRenderingToolRecords({ exportRoot, records });
};

export const checkDeterminism = (context) => {
  context.check("README logo exporter deterministic atomic export", () =>
    deterministicAtomicExport(context),
  );
};

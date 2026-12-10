import assert from "node:assert/strict";
import { inspectAnimatedImageFile } from "../../../skills/engineering-workflows/animated-readme-logo/scripts/lib/animated-image.mjs";
import { makeGif } from "./gif-fixtures.mjs";
import { makePng } from "./apng-fixtures.mjs";
import { makeWebp } from "./webp-fixtures.mjs";

const createFormatFixtures = ({ fixture }) => {
  const formats = [
    {
      name: "gif",
      animated: makeGif({ animated: true }),
      static: makeGif({ animated: false }),
    },
    {
      name: "apng",
      animated: makePng({ animated: true }),
      static: makePng({ animated: false }),
    },
    {
      name: "webp",
      animated: makeWebp({ animated: true }),
      static: makeWebp({ animated: false }),
    },
  ].map((entry) => ({
    ...entry,
    animatedFile: fixture(`animated.${entry.name}`, entry.animated),
    staticFile: fixture(`static.${entry.name === "apng" ? "png" : entry.name}`, entry.static),
    truncatedFile: fixture(`truncated.${entry.name}`, entry.animated.subarray(0, -1)),
  }));

  return { formats };
};

const verifyRecognition = ({ check, run, expectRun, animatedCli }, format) => {
  check(`${format.name} library inspection`, () => {
    const inspected = inspectAnimatedImageFile(format.animatedFile);
    assert.equal(inspected.width, 2);
    assert.equal(inspected.height, 1);
    assert.equal(inspected.frameCount, 2);
    assert.equal(inspected.animated, true);
    assert.equal(inspected.loop, "infinite");
    assert.equal(inspected.format, format.name === "apng" ? "apng" : format.name);
  });
  expectRun(
    `${format.name} CLI validation`,
    process.execPath,
    [animatedCli, format.animatedFile],
    [0, /Frames: 2/u],
  );
  check(`${format.name} JSON validation`, () => {
    const parsed = JSON.parse(
      run(process.execPath, [animatedCli, "--json", format.animatedFile]).stdout,
    );

    assert.equal(parsed.valid, true);
    assert.equal(parsed.frameCount, 2);
    assert.equal(parsed.animated, true);
  });
};

const verifyInspectorLimits = ({ expectRun, animatedCli }, format) => {
  expectRun(
    `${format.name} static rejection`,
    process.execPath,
    [animatedCli, format.staticFile],
    [1, /\[STATIC_IMAGE\]/u],
  );
  expectRun(
    `${format.name} truncation rejection`,
    process.execPath,
    [animatedCli, format.truncatedFile],
    [1, /\[(?:TRUNCATED_FILE|MISSING_GIF_TRAILER|WEBP_SIZE_MISMATCH)\]/u],
  );
  expectRun(
    `${format.name} frame limit`,
    process.execPath,
    [animatedCli, "--max-frames", "1", format.animatedFile],
    [1, /\[FRAME_LIMIT\]/u],
  );
  expectRun(
    `${format.name} dimension limit`,
    process.execPath,
    [animatedCli, "--max-dimension", "1", format.animatedFile],
    [1, /\[DIMENSION_LIMIT\]/u],
  );
  expectRun(
    `${format.name} chunk limit`,
    process.execPath,
    [animatedCli, "--max-chunk-bytes", "1", format.animatedFile],
    [1, /\[CHUNK_LIMIT\]/u],
  );
};

export const checkFormatRecognition = (context) => {
  Object.assign(context, createFormatFixtures(context));

  for (const format of context.formats) {
    verifyRecognition(context, format);
    verifyInspectorLimits(context, format);
  }
};

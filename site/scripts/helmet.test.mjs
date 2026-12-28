import assert from "node:assert/strict";
import { test } from "node:test";
import { bindControls } from "../src/lib/helmet/controls.ts";
import { duration } from "../src/lib/helmet/phrase.ts";
import { createMotion } from "../src/lib/helmet/motion.ts";

const pointer = (kind, id, x, y) =>
  Object.assign(new Event(kind), {
    pointerId: id,
    isPrimary: true,
    clientX: x,
    clientY: y,
    button: 0,
    buttons: kind === "pointerup" ? 0 : 1,
  });

const harness = () => {
  const captures = new Set();

  const area = Object.assign(new EventTarget(), {
    dataset: {},
    clientWidth: 200,
    setPointerCapture: (id) => captures.add(id),
    releasePointerCapture: (id) => captures.delete(id),
    hasPointerCapture: (id) => captures.has(id),
  });

  const controller = new AbortController();
  const motion = createMotion({ seed: 113 });
  const end = bindControls(area, motion, () => {}, controller.signal);

  return { area, motion, end, controller, captures };
};

test("captured drag ignores other pointers; release outside continues the chosen pose", () => {
  const { area, motion, captures } = harness();
  area.dispatchEvent(pointer("pointerdown", 1, 20, 20));
  assert.ok(captures.has(1));
  const before = motion.advance(0);
  area.dispatchEvent(pointer("pointerup", 2, 14, 30));
  area.dispatchEvent(pointer("pointermove", 2, 80, 40));
  assert.deepEqual(motion.advance(1).pose, before.pose);
  area.dispatchEvent(pointer("pointermove", 1, 270, 24));
  const moved = motion.advance(1);
  assert.ok(Math.abs(moved.pose.yaw - before.pose.yaw - 2.5 * Math.PI) < 1e-8);
  area.dispatchEvent(pointer("pointerup", 1, 270, 24));
  assert.equal(captures.size, 0);
  assert.deepEqual(motion.advance(0).pose, moved.pose);
  assert.ok(motion.advance(0.1).pose.yaw > moved.pose.yaw);
});

test("cancel, lost capture, blur and teardown cannot leave a grab stuck", () => {
  for (const reason of ["pointercancel", "lostpointercapture", "blur", "abort"]) {
    const { area, motion, end, controller, captures } = harness();
    area.dispatchEvent(pointer("pointerdown", 1, 25, 25));
    const held = motion.advance(0.1).pose;

    if (reason === "abort") {
      controller.abort();
    } else if (reason === "blur") {
      end();
    } else {
      area.dispatchEvent(pointer(reason, 1, 25, 25));
    }

    assert.equal(captures.size, 0);
    assert.ok(motion.advance(0.1).pose.yaw > held.yaw);
  }
});

test("holding a pose does not suspend material changes or catch up on release", () => {
  const motion = createMotion({ seed: 113 });
  const start = motion.advance(0.35);
  motion.grab();
  const held = motion.advance(2);
  assert.deepEqual(held.pose, start.pose);
  assert.ok(held.effects.heat > 0.9);
  assert.notEqual(held.effects.time, start.effects.time);
  motion.drag(0.25, 0.04);
  const moved = motion.advance(0);
  assert.ok(moved.pose.yaw > held.pose.yaw);
  assert.ok(moved.pose.pitch > held.pose.pitch);
  assert.deepEqual(motion.advance(duration).pose, moved.pose);
  motion.release();
  assert.deepEqual(motion.advance(0).pose, moved.pose);
  assert.ok(motion.advance(1 / 60).pose.yaw > moved.pose.yaw);
});

test("a complete turn preserves the optical seam and the opening pose", () => {
  const motion = createMotion({ seed: 113 });
  const start = motion.advance(0);
  const profile = duration / 24;
  const { pose } = motion.advance(profile);
  assert.ok(pose.yaw - start.pose.yaw > 0.4);
  const end = motion.advance(duration - profile);
  assert.ok(Math.abs(end.pose.yaw - start.pose.yaw - 2 * Math.PI) < 1e-10);
  assert.equal(end.effects.zoom, start.effects.zoom);
  assert.ok(Number.isFinite(start.effects.zoom));
});

test("drag distances scale with the element and tilt is bounded", () => {
  const motion = createMotion({ autoRotate: false, maxTilt: 0.4, dragSensitivity: 2 });
  const start = motion.advance(0);
  motion.drag(2, 1);
  const { pose } = motion.advance(1);
  assert.equal(pose.yaw, start.pose.yaw + 4);
  assert.equal(pose.pitch, 0.4);
  assert.deepEqual(motion.advance(duration).pose, pose);
  motion.drag(-0.2, -2);
  assert.ok(Math.abs(motion.advance(0).pose.pitch + 0.4) < 1e-10);
});

test("a manual yaw persists while tilt eases back independently of frame rate", () => {
  const motion = createMotion({ rotationPeriod: 4.8, effectSpeed: 0.5 });
  const initial = motion.advance(0);
  motion.grab();
  motion.drag(0.25, 0.04);
  const chosen = motion.advance(0);
  motion.release();
  const next = motion.advance(0.000001);
  assert.ok(Math.abs(next.pose.pitch - chosen.pose.pitch) < 0.00001);
  const { pose, effects } = motion.advance(4.799999);
  assert.ok(Math.abs(pose.pitch - initial.pose.pitch) < 0.00001);
  assert.ok(Math.abs(pose.yaw - chosen.pose.yaw - 2 * Math.PI) < 1e-8);
  assert.ok(Math.abs(effects.time - 2.4) < 1e-8);
});

test("seeded loops vary, including glitch and low-poly, even without turning", () => {
  const motion = createMotion({ seed: 113, autoRotate: false });
  const loops = new Set();

  for (let cycle = 0; cycle < 8; cycle += 1) {
    const cues = Array.from({ length: duration * 10 }, () => motion.advance(0.1).effects);
    assert.ok(cues.some(({ error }) => error > 0.9));
    assert.ok(cues.some(({ poly }) => poly > 0.9));
    assert.ok(cues.every(({ zoom }) => Number.isFinite(zoom)));
    loops.add(cues[10].jitter);
  }

  assert.equal(loops.size, 8);
});

test("malformed flags cannot switch on automatic movement", () => {
  for (const options of [{ autoplay: "false" }, { autoRotate: 0 }, { seed: 1.2 }]) {
    assert.throws(() => createMotion(options));
  }
});

test("invalid nonpositive values do not produce invalid camera angles", () => {
  for (const options of [
    { rotationPeriod: 0 },
    { effectSpeed: -1 },
    { maxTilt: Number.NaN },
    { dragSensitivity: Infinity },
  ]) {
    assert.throws(() => createMotion(options), RangeError);
  }
});

test("presentation flags reject malformed controls and unknown backdrops", () => {
  for (const options of [
    { background: "page" },
    { sound: 1 },
    { controls: "false" },
    { controls: null },
    { controls: { drag: 1 } },
    { controls: { playback: "true" } },
    { controls: { sound: null } },
    { controls: { dragHint: 0 } },
  ]) {
    assert.throws(() => createMotion(options), TypeError);
  }
});

test("icon compilation emits only the lit inlays, orbit and material palette", async () => {
  const { readFile } = await import("node:fs/promises");
  const { compileOptics } = await import("./helmet-optics.mjs");
  const svg = await readFile(new URL("../public/icon.svg", import.meta.url), "utf-8");
  const originalParser = globalThis.DOMParser;
  const { inlays, arcs, colors } = compileOptics(svg);
  assert.equal(inlays.length, 8);
  assert.equal(arcs.length, 29);
  assert.equal(colors.ink, 0x03_0a_1b);
  assert.ok(arcs.some((arc) => arc.z > 0) && arcs.some((arc) => arc.z < 0));

  for (const { vertices, indices } of [...inlays, ...arcs]) {
    assert.ok(vertices.length > 0 && vertices.every(Number.isSafeInteger));
    assert.equal(indices.length % 3, 0);
    assert.ok(indices.every((index) => index >= 0 && index < vertices.length / 3));
  }

  assert.throws(() => compileOptics("<svg/>"), /contours/u);
  assert.equal(globalThis.DOMParser, originalParser);
});

test("fixed trim batches preserve material, coordinates and triangle count", async () => {
  const { Group, Mesh, BoxGeometry, MeshStandardMaterial, Box3 } = await import("three");
  const { batchTrim } = await import("../src/lib/helmet/batch.ts");
  const trim = new Group();
  const steel = new MeshStandardMaterial();
  const dark = new MeshStandardMaterial();

  for (const [i, finish] of [steel, dark, steel].entries()) {
    const part = new Mesh(new BoxGeometry(), finish);
    part.position.set(i, 2 * i, -i);
    part.rotation.z = Math.PI / 2;
    trim.add(part);
  }

  const before = new Box3().setFromObject(trim, true);
  batchTrim(trim);
  assert.equal(trim.children.length, 2);
  assert.equal(trim.children.find((part) => part.material === steel).geometry.index.count, 72);
  const after = new Box3().setFromObject(trim, true);
  assert.ok(after.min.distanceTo(before.min) + after.max.distanceTo(before.max) < 1e-6);
});

test("resolution starts sharp on dense screens and backs off under sustained load", async () => {
  const { createResolution } = await import("../src/lib/helmet/resolution.ts");
  const sample = createResolution();

  const feed = (seconds, count) =>
    Array.from({ length: count }, () => sample(360, 3, seconds)).at(-1);

  assert.equal(createResolution()(360, 1, 0), 360);
  assert.equal(sample(360, 3, 0), 540);
  assert.equal(feed(0.1, 1), 540);
  assert.equal(feed(1 / 60, 300), 720);
  assert.equal(feed(0, 100), 720);
  assert.equal(feed(1 / 45, 80), 720);
  assert.ok(feed(1 / 30, 30) < 720);
  assert.equal(feed(1 / 30, 200), 360);
  assert.equal(feed(1 / 20, 200), 270);
  // Allow the mixed window to finish before five full promotion windows.
  assert.equal(feed(1 / 60, 360), 720);
  assert.equal(sample(880, 3, 0), 1024);
  assert.equal(sample(360, 1, 0), 360);
});

test("a partial recovery cannot promote a slow renderer back to native size", async () => {
  const { createResolution } = await import("../src/lib/helmet/resolution.ts");
  const sample = createResolution();

  const feed = (fps, frames) =>
    Array.from({ length: frames }, () => sample(400, 1, 1 / fps)).at(-1);

  assert.equal(feed(20, 24), 300);
  assert.equal(feed(30, 96), 300);
  assert.equal(feed(60, 60), 400);
});

test("drag, hint, playback and optional audio are independent", async () => {
  const { resolveControls } = await import("../src/lib/helmet/controls.ts");
  assert.deepEqual(resolveControls({ controls: false, sound: true }), {
    drag: false,
    dragHint: false,
    playback: false,
    sound: false,
  });
  assert.deepEqual(resolveControls({}), {
    drag: true,
    dragHint: true,
    playback: true,
    sound: false,
  });
  assert.deepEqual(
    resolveControls({ sound: true, controls: { dragHint: false, playback: false } }),
    {
      drag: true,
      dragHint: false,
      playback: false,
      sound: true,
    },
  );
  assert.deepEqual(resolveControls({ sound: true, controls: { drag: false, sound: false } }), {
    drag: false,
    dragHint: false,
    playback: true,
    sound: false,
  });
});

const outputFixture = async (lostDuringSetup = false) => {
  const { HelmetOutput } = await import("../src/lib/helmet/output.ts");
  const source = {};

  const host = {
    dataset: {},
    firstChild: null,
    replaceChildren(canvas) {
      this.firstChild = canvas ?? null;
    },
  };

  const pass = {
    canvas: {},
    run() {},
    disposed: false,
    dispose() {
      this.disposed = true;
    },
  };

  const loss = Promise.withResolvers();
  const ready = Promise.withResolvers();

  const display = new HelmetOutput(source, host, ready.resolve, () =>
    Promise.resolve({
      spectrum(_source, fallback) {
        loss.resolve(fallback);

        if (lostDuringSetup) {
          fallback();
        }

        return Promise.resolve(pass);
      },
    }),
  );

  const frame = createMotion({ seed: 1 }).advance(0);
  display.show(frame);
  assert.equal(host.firstChild, source);
  const lose = await loss.promise;
  await ready.promise;

  return { display, frame, host, lose, pass, source };
};

test("a lost WebGPU canvas cannot hide the poster while redraw is suspended", async () => {
  const { display, frame, host, lose, pass } = await outputFixture();
  display.show(frame);
  assert.equal(host.firstChild, pass.canvas);
  lose();
  assert.ok(pass.disposed);
  assert.equal(host.firstChild, null);
  assert.equal(host.dataset.renderer, undefined);
  display.dispose();
  assert.equal(host.firstChild, null);
});

test("loss during WebGPU initialization never replaces the working WebGL output", async () => {
  const { display, frame, host, pass, source } = await outputFixture(true);
  display.show(frame);
  assert.ok(pass.disposed);
  assert.equal(host.firstChild, source);
  assert.equal(host.dataset.renderer, "webgl2");
  display.dispose();
  assert.equal(host.firstChild, null);
});

test("the next frame after device loss restores WebGL and respects a replacement owner", async () => {
  const { display, frame, host, lose, source } = await outputFixture();
  display.show(frame);
  lose();
  display.show(frame);
  assert.equal(host.firstChild, source);
  assert.equal(host.dataset.renderer, "webgl2");
  const replacement = {};
  host.replaceChildren(replacement);
  display.dispose();
  assert.equal(host.firstChild, replacement);
});

const at = (seconds) => createMotion({ seed: 113 }).advance(seconds).effects;

test("the seven acts share a seamless clock and keep inspection distinct from type", () => {
  assert.equal(duration, 27);
  assert.deepEqual(at(0), at(duration));
  assert.equal(at(0).awake, 1);
  assert.equal(at(0).burn, 1);
  assert.equal(at(0).poly, 1);
  assert.equal(at(1.6).glass, 1);
  assert.equal(at(24.7).awake, 0);
  assert.equal(at(24.7).glass, 0);
  assert.equal(at(26).awake, 1);
  assert.equal(at(3).heat, 1);
  assert.equal(at(6).scan, 1);
  assert.equal(at(11).split, 1);
  assert.equal(at(16).glyph, 1);
  assert.equal(at(16).scan, 0);
  assert.equal(at(20).burn, 1);
  assert.equal(at(20).trail, 1);
  assert.ok(at(22).scatter > at(24).scatter);
  assert.equal(at(26).scatter, 0);
});

test("drag impulse is bounded, reversible and decays independently of frame rate", () => {
  const a = createMotion();
  const b = createMotion();

  for (const motion of [a, b]) {
    motion.drag(1, 0);
    assert.equal(motion.advance(0).impulse, 1);
    motion.drag(-1, 0);
    assert.equal(motion.advance(0).impulse, -1);
  }

  a.advance(0.1);
  assert.ok(Math.abs(a.advance(0.1).impulse - b.advance(0.2).impulse) < 1e-8);
});

test("paused inspection keeps the manual pose without retaining drag deflection", () => {
  const motion = createMotion({ seed: 113 });
  motion.drag(0.25, 0);
  const frame = motion.advance(0, false);
  assert.equal(frame.impulse, 0);
  assert.equal(frame.pose.yaw, 0.53 + Math.PI / 2);
  assert.deepEqual(motion.advance(2, false), frame);
  assert.deepEqual(motion.advance(0), frame);
});

test("dust follows exposed plate area rather than concentrating on small folds", async () => {
  const { Group, Mesh, MeshStandardMaterial } = await import("three");
  const { fold } = await import("../src/lib/helmet/geometry.ts");
  const { buildInterior } = await import("../src/lib/helmet/interior.ts");
  const head = new Group();

  const geometry = fold(
    [
      "steel",
      [0.5, 0.5, 0],
      [0, 0, -0.5],
      [
        [0, 0, 0],
        [1, 0, 0],
        [1, 1, 0],
        [0, 1, 0],
      ],
    ],
    1,
  );

  const finish = new MeshStandardMaterial({ vertexColors: true });
  const small = new Mesh(geometry, finish);
  const large = new Mesh(geometry, finish);
  large.position.x = 2;
  large.scale.setScalar(2);
  buildInterior({ head, parts: [small, large] }, false);
  const cloud = head.children.find((child) => child.isPoints);
  const { position } = cloud.geometry.attributes;
  assert.equal(position.count, 12_000);
  let onSmall = 0;

  for (let i = 0; i < position.count; i += 1) {
    assert.equal(position.getZ(i), 0);

    if (position.getX(i) < 2) {
      onSmall += 1;
    }
  }

  assert.equal(onSmall, 2400);
});

test("the techno loop has 24 bounded kick attacks and a quiet seam", async () => {
  const { renderTechno } = await import("../src/lib/helmet/techno.ts");
  const rate = 48_000;
  const samples = new Float32Array(9 * rate);
  renderTechno(samples, rate);
  assert.ok(samples.every((value) => Math.abs(value) <= 0.721));
  assert.equal(Math.abs(samples[0]), 0);
  assert.ok(Math.abs(samples.at(-1)) < 0.025);

  for (let beat = 0; beat < 24; beat += 1) {
    const start = (beat * rate * 60) / 160;
    assert.ok(samples.subarray(start, start + 1200).some((value) => value > 0.5));
  }
});

test("the return turn punches into transparent facets, then resolves through ASCII", () => {
  const frames = Array.from({ length: 480 }, (_, i) => at((i * duration) / 480));
  const peak = frames.filter((frame) => frame.closeUp > 0.9);
  assert.ok(peak.length >= 5 && peak.length <= 11);
  assert.ok(peak.every((frame) => frame.poly > 0.44 && frame.facets > 0.44));
  assert.ok(frames.every((frame) => frame.closeUp === 0 || frame.poly > 0.44));
  assert.equal(at(22.75).facets, 1);
  assert.equal(at(23.25).poly, 0);
  assert.equal(at(23.25).glyph, 1);
  assert.equal(at(23.6).closeUp, 0);
  assert.equal(at(24.1).glyph, 0);
  assert.equal(at(0).facets, 0);
});

test("the two ink panels sweep from lime to black before the burn peaks", () => {
  assert.equal(at(17.5).panels, 0);
  assert.equal(at(18.3).panels, 1);
  assert.equal(at(18.75).acid, 0);
  assert.ok(Math.abs(at(18.78).wipe - 0.5) < 1e-8);
  assert.ok(at(18.3).wipe < 0.32);
  assert.equal(at(19.6).panels, 1);
  assert.ok(at(19.6).wipe > 0.8);
  assert.equal(at(20).panels, 0);
  assert.equal(at(20).wipe, 0);
});

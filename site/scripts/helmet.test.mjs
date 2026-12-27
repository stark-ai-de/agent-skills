import assert from "node:assert/strict";
import { test } from "node:test";
import { bindControls } from "../src/lib/helmet/controls.ts";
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
  assert.deepEqual(motion.advance(9.6).pose, moved.pose);
  motion.release();
  assert.deepEqual(motion.advance(0).pose, moved.pose);
  assert.ok(motion.advance(1 / 60).pose.yaw > moved.pose.yaw);
});

test("a complete turn preserves the optical seam and the V2 pose", () => {
  const motion = createMotion({ seed: 113 });
  const start = motion.advance(0);
  const { pose } = motion.advance(3.8);
  assert.ok(Math.abs(pose.yaw - 2.9236091363789387) < 1e-10);
  assert.ok(Math.abs(pose.pitch - 0.1306565091093806) < 1e-10);
  assert.ok(Math.abs(pose.roll - 0.2783670854058352) < 1e-10);
  const end = motion.advance(5.8);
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
  assert.deepEqual(motion.advance(9.6).pose, pose);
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
    const cues = Array.from({ length: 96 }, () => motion.advance(0.1).effects);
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

test("resolution starts at CSS size, upgrades slowly and backs off under sustained load", async () => {
  const { createResolution } = await import("../src/lib/helmet/resolution.ts");
  const sample = createResolution();

  const feed = (seconds, count) =>
    Array.from({ length: count }, () => sample(360, 3, seconds)).at(-1);

  assert.equal(sample(360, 3, 0), 360);
  assert.equal(feed(0.1, 1), 360);
  assert.equal(feed(1 / 60, 300), 720);
  assert.equal(feed(0, 100), 720);
  assert.equal(feed(1 / 45, 80), 720);
  assert.ok(feed(1 / 30, 30) < 720);
  assert.equal(feed(1 / 20, 200), 270);
  assert.equal(feed(1 / 60, 300), 720);
  assert.equal(sample(880, 3, 0), 1024);
  assert.equal(sample(360, 1, 0), 360);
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

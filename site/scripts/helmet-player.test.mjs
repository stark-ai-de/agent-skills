import assert from "node:assert/strict";
import { test } from "node:test";
import { HelmetPlayer } from "../src/lib/helmet/player.ts";

const ResizeObserverStub = function ResizeObserverStub() {
  return { observe() {}, disconnect() {} };
};

const withPlayer = (options, check) => {
  const preference = new EventTarget();
  const sound = Object.assign(new EventTarget(), { hidden: true, setAttribute() {} });
  const area = { dataset: {}, toggleAttribute() {}, removeAttribute() {} };
  const root = { dataset: {}, querySelector: (key) => (key === "[data-sound]" ? sound : area) };
  const frames = [];
  let notify;
  let paint;

  const browser = {
    document: new EventTarget(),
    window: { AudioContext: EventTarget },
    matchMedia: () => preference,
    IntersectionObserver: function IntersectionObserver(listener) {
      notify = (...states) => listener(states.map((isIntersecting) => ({ isIntersecting })));

      return { observe() {}, disconnect() {} };
    },
    ResizeObserver: ResizeObserverStub,
    requestAnimationFrame(listener) {
      paint = listener;

      return 1;
    },
    cancelAnimationFrame() {
      paint = undefined;
    },
  };

  const previous = Object.getOwnPropertyDescriptors(globalThis);
  Object.assign(globalThis, browser);
  let player;

  try {
    player = new HelmetPlayer(root, { ...options, controls: { drag: false, playback: false } });
    player.stage = { draw: (frame) => frames.push(frame) };
    check({ notify, tick: (now) => paint?.(now), frames, sound, preference });
  } finally {
    player?.dispose();

    for (const key of Object.keys(browser)) {
      if (previous[key]) {
        Object.defineProperty(globalThis, key, previous[key]);
      } else {
        Reflect.deleteProperty(globalThis, key);
      }
    }
  }
};

test("only the latest viewport entry controls playback, without catching up offscreen", () => {
  withPlayer({}, ({ notify, tick, frames }) => {
    notify(true, false);
    tick(0);
    assert.equal(frames.length, 0);
    notify(false, true);
    tick(100);
    tick(150);
    notify(false);
    tick(200);
    notify(true);
    tick(5000);
    assert.equal(frames.length, 3);
    assert.deepEqual(frames[1], frames[2]);
  });
});

test("a nine-second turn still takes nine visible seconds at five frames per second", () => {
  withPlayer({ effectSpeed: 3, rotationPeriod: 9 }, ({ notify, tick, frames }) => {
    notify(true);

    for (let now = 0; now <= 9000; now += 200) {
      tick(now);
    }

    assert.ok(Math.abs(frames.at(-1).pose.yaw - frames[0].pose.yaw - 2 * Math.PI) < 1e-8);
    assert.ok(frames.at(-1).effects.phase < 1e-8);
  });
});

test("sound is unavailable when playback is stopped with no play control", () => {
  withPlayer({ sound: true, autoplay: false }, ({ sound }) => assert.ok(sound.hidden));
  withPlayer({ sound: true }, ({ sound, preference }) => {
    assert.ok(!sound.hidden);
    preference.matches = true;
    preference.dispatchEvent(new Event("change"));
    assert.ok(sound.hidden);
  });
});

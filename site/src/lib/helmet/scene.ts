import * as T from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { buildHelmet } from "./model";
import type { HelmetFrame } from "./motion";
import type { Point } from "./plates";
import { buildShell } from "./shell";

const illuminate = (scene: T.Scene, renderer: T.WebGLRenderer) => {
  const room = new RoomEnvironment();
  const studio = new T.PMREMGenerator(renderer);
  const environment = studio.fromScene(room, 0.05, 0.1, 100, { size: 128 });

  scene.environment = environment.texture;
  scene.environmentIntensity = 0.48;
  room.dispose();
  studio.dispose();
  scene.add(new T.HemisphereLight(0xdd_f5_ff, 0x35_39_75, 0.95));

  const light = (color: number, strength: number, pos: Point) => {
    const lamp = new T.DirectionalLight(color, strength);

    lamp.position.set(...pos);
    scene.add(lamp);

    return lamp;
  };

  const key = light(0xff_fa_f0, 1.68, [3, 5, 4]);
  const rim = light(0xff_5e_89, 2.95, [2, 1, -4]);

  light(0x81_d6_ff, 1.06, [-3, 1, 3]);
  light(0x13_ed_ff, 3.8, [-4, 3, -4]);

  return { key, rim, environment };
};

const drawable = (part: T.Object3D): part is T.Mesh | T.Line | T.Points | T.Sprite =>
  part instanceof T.Mesh ||
  part instanceof T.Line ||
  part instanceof T.Points ||
  part instanceof T.Sprite;

// Collect the original finishes before the membrane can replace them.
const resources = (scene: T.Scene) => {
  const owned = new Set<T.BufferGeometry | T.Material | T.Texture>();

  scene.traverse((part) => {
    if (part instanceof T.Sprite && part.material.map) {
      owned.add(part.material.map);
    }

    if (drawable(part)) {
      owned.add(part.geometry);
      const materials: T.Material | T.Material[] = part.material;

      for (const finish of Array.isArray(materials) ? materials : [materials]) {
        owned.add(finish);
      }
    }
  });

  return owned;
};

// The zoom accents can now land on any pose, not just the original profile.
// Fit the solid silhouette, ignoring glow, dust and the freely moving orbit.
const frameShell = ({ head, parts }: ReturnType<typeof buildHelmet>, boxed: boolean) => {
  // Leave the outer 7% on each side for the transparent component's edge fade.
  const easeWidth = 0.035;
  const start = (boxed ? 0.975 : 0.86) - easeWidth;
  const bounds = new T.Box3();
  const armor = parts.filter((part) => !(part.geometry instanceof T.SphereGeometry));

  return (zoom: number, halfWidth: number) => {
    head.updateWorldMatrix(false, false);
    bounds.makeEmpty();

    for (const part of armor) {
      bounds.expandByObject(part, true);
    }

    const { min, max } = bounds;
    const reach = Math.max(-min.x, max.x, -min.y, max.y);
    const extent = (reach * zoom) / halfWidth;

    if (extent <= start) {
      return zoom;
    }

    // Ease into the margin without abruptly stopping a zoom while held.
    const excess = extent - start;

    return (zoom * (start + excess / (1 + excess / easeWidth))) / extent;
  };
};

const position = (head: T.Group, { pose, effects: s }: HelmetFrame) => {
  const q = s.phase * Math.PI * 2;
  head.rotation.set(pose.pitch, pose.yaw, pose.roll);
  head.position.set(
    0.085 * Math.sin(2 * q) + 0.045 * s.error * Math.sin(77 * s.time),
    -0.22 + 0.02 * Math.sin(q * 2) - 0.112 * s.scan - 0.039 * s.burn,
    0,
  );
};

const illuminateFrame = (
  key: T.DirectionalLight,
  rim: T.DirectionalLight,
  s: HelmetFrame["effects"],
) => {
  const q = s.phase * Math.PI * 2;
  key.intensity = 0.65 + 2.55 * s.awake;
  key.position.set(3.2 * Math.cos(q * 2), 4, 3.6 + Math.sin(q * 3));
  rim.position.x = 4.5 * Math.cos(q);
  rim.intensity = 2.3 + s.burn * 5;
};

interface Studio {
  compile: () => Promise<void>;
  head: T.Group;
  camera: T.OrthographicCamera;
  inspect: () => void;
  draw: (frame: HelmetFrame, side: number) => void;
  dispose: () => void;
}

export const createStudio = (renderer: T.WebGLRenderer, boxed: boolean): Studio => {
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-2.3, 2.3, 2.3, -2.3, 0.1, 24);
  const model = buildHelmet();
  const { head, halo } = model;
  const shell = buildShell(model, boxed);
  const fit = frameShell(model, boxed);

  camera.position.z = 10;
  scene.add(head, halo);

  const owned = resources(scene);
  const { key, rim, environment } = illuminate(scene, renderer);

  return {
    head,
    camera,
    async compile() {
      // Glass replaces the metal finishes during playback, so it isn't in the scene yet.
      const membrane = new T.Mesh(model.parts[0].geometry, shell.skin);

      await Promise.all([
        renderer.compileAsync(scene, camera),
        renderer.compileAsync(membrane, camera, scene),
      ]);
    },
    inspect() {
      camera.layers.set(1);
      renderer.render(scene, camera);
      camera.layers.set(0);
    },
    draw(frame, side) {
      const { effects: s, impulse } = frame;
      position(head, frame);
      shell.update(s, side, impulse);
      // Deliberately crop the wireframe for the brief ASCII transition.
      camera.zoom = fit(s.zoom, camera.right) * (1 + 1.55 * s.closeUp);
      camera.updateProjectionMatrix();
      illuminateFrame(key, rim, s);
      renderer.render(scene, camera);
    },
    dispose() {
      shell.dispose();

      for (const resource of owned) {
        resource.dispose();
      }

      environment.dispose();
    },
  };
};

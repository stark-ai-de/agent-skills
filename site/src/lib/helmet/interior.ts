import * as T from "three";
import type { Effects } from "./score";
import type { Helmet } from "./model";

const ribs = (inner: T.Group, blue: T.LineBasicMaterial, blush: T.LineBasicMaterial) => {
  // A cage of alternating ribs and an iris on the axis of rotation.
  const cool: T.Vector3[] = [];
  const warm: T.Vector3[] = [];

  // Explicit pairs keep separate ribs from acquiring connecting strokes.
  const contour = (coords: T.Vector3[], mat: T.LineBasicMaterial) => {
    const segments = mat === blue ? cool : warm;

    for (let i = 1; i < coords.length; i += 1) {
      segments.push(coords[i - 1], coords[i]);
    }
  };

  for (let j = 0; j < 25; j += 1) {
    const h = (j / 24 - 0.5) * 2.34;
    const r = Math.sqrt(Math.max(0.02, 1 - (h * h) / 1.49));

    const pts = Array.from({ length: 89 }, (_, i) => {
      const a = (i / 88) * Math.PI * 2;

      return new T.Vector3(
        0.97 * r * Math.cos(a),
        h + 0.047 * Math.cos(a * 3 + h * 4),
        1.04 * r * Math.sin(a) + 0.11 * Math.sin(h * 3),
      );
    });

    contour(pts, j % 9 === 1 ? blush : blue);
  }

  for (let j = 0; j < 34; j += 1) {
    const a = (j * Math.PI) / 17;
    contour(
      Array.from({ length: 41 }, (_, i) => {
        const b = (i * Math.PI) / 40;
        const r = Math.sin(b) * (0.875 + 0.06 * Math.sin(b * 10));

        return new T.Vector3(
          r * Math.cos(a + 0.31 * Math.cos(b)),
          1.24 * Math.cos(b),
          r * Math.sin(a + 0.31 * Math.cos(b)),
        );
      }),
      j % 3 ? blue : blush,
    );
  }

  inner.add(
    new T.LineSegments(new T.BufferGeometry().setFromPoints(cool), blue),
    new T.LineSegments(new T.BufferGeometry().setFromPoints(warm), blush),
  );
};

const cage = (head: T.Group) => {
  const inner = new T.Group();
  head.add(inner);

  const blue = new T.LineBasicMaterial({
    color: 0x79_de_ff,
    transparent: true,
    depthWrite: false,
    opacity: 0.74,
    blending: T.AdditiveBlending,
  });

  const blush = new T.LineBasicMaterial({
    color: 0xff_60_47,
    transparent: true,
    depthWrite: false,
    opacity: 0.8,
    blending: T.AdditiveBlending,
  });

  ribs(inner, blue, blush);

  const nucleus = new T.Mesh(
    new T.IcosahedronGeometry(0.41, 1),
    new T.MeshBasicMaterial({
      wireframe: true,
      color: 0xff_b7_69,
      transparent: true,
      opacity: 0.39,
      blending: T.AdditiveBlending,
    }),
  );

  inner.add(nucleus);

  return { inner, nucleus, blue, blush };
};

const samplePlate = (o: Helmet["parts"][number], rand: () => number) => {
  const {
    index: idx,
    attributes: { position: pos },
  } = o.geometry;

  const tri = 3 * Math.floor((rand() * (idx?.count ?? pos.count)) / 3);

  const vertex = (k: number) =>
    new T.Vector3().fromBufferAttribute(pos, idx?.getX(tri + k) ?? tri + k);

  let u = rand();
  let v = rand();

  if (u + v > 1) {
    u = 1 - u;
    v = 1 - v;
  }

  const p = vertex(0)
    .multiplyScalar(1 - u - v)
    .addScaledVector(vertex(1), u)
    .addScaledVector(vertex(2), v);

  return p.multiply(o.scale).applyQuaternion(o.quaternion).add(o.position);
};

// Deterministic barycentric samples on the armor, computed only once.
const sparks = (parts: Helmet["parts"]) => {
  const at: number[] = [];
  const salt: number[] = [];
  let seed = 217;

  const rand = () => {
    seed = (seed * 16_807) % 2_147_483_647;

    return seed / 2_147_483_647;
  };

  const surface = parts.filter(({ geometry }) => !(geometry instanceof T.CylinderGeometry));

  for (let i = 0; i < 12_000; i += 1) {
    const o = surface[Math.floor(rand() * surface.length)];
    const p = samplePlate(o, rand);
    at.push(p.x, p.y, p.z);
    salt.push(rand(), rand(), rand());
  }

  const points = new T.BufferGeometry();
  points.setAttribute("position", new T.Float32BufferAttribute(at, 3));
  points.setAttribute("salt", new T.Float32BufferAttribute(salt, 3));

  return points;
};

export const buildInterior = ({ head, parts }: Helmet): ((s: Effects, side: number) => void) => {
  const { inner, nucleus, blue, blush } = cage(head);
  const points = sparks(parts);
  const uniform = { value: new T.Vector4() };

  const dust = new T.Points(
    points,
    new T.ShaderMaterial({
      depthWrite: false,
      transparent: true,
      blending: T.AdditiveBlending,
      uniforms: { flow: uniform },
      vertexShader: `attribute vec3 salt; uniform vec4 flow;varying vec3 dye;
 void main(){vec3 p=position;float t=flow.x;float d=flow.y*salt.x;
 float a=t*3.+salt.z*12.+p.y*4.;p+=d*(.74*normalize(position)+vec3(sin(a)*.5,cos(a)*.3,sin(a*1.3)*.52));
 p.y+=d*(salt.y-.5)*1.6;
 vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;
 gl_PointSize=clamp(flow.z*(.6+salt.z*salt.z*1.9),1.,4.);
 dye=mix(mix(vec3(.12,.52,.99),vec3(.73,.9,1.),salt.y),vec3(1.,.24+.56*salt.z,.07),flow.w)*(.5+salt.z*.5);}`,
      fragmentShader: `varying vec3 dye; uniform vec4 flow;void main(){float r=length(gl_PointCoord-.5);gl_FragColor=vec4(dye,(1.-smoothstep(.2,.52,r))*(.08+.54*flow.y));}`,
    }),
  );

  dust.frustumCulled = false;
  dust.renderOrder = 4;
  head.add(dust);

  return (s, side) => {
    const t = s.time;
    const see = Math.max(s.glass, s.cell);
    const low = s.poly > 0.44;
    uniform.value.set(t, Math.max(s.spores, s.glass * 0.46), side / 970, Math.max(s.cell, s.burn));
    inner.visible = see > 0.09 && !low;
    dust.visible = inner.visible || s.spores > 0.03;
    nucleus.rotation.set(t * 0.76, t * 1.21, 0.2);
    inner.rotation.y = 0.32 * Math.sin(t * 2.7);
    blue.opacity = see * (0.235 - 0.14 * s.cell);
    blush.opacity = see * (0.31 - 0.16 * s.cell);
  };
};

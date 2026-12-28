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

  for (let j = 0; j < 19; j += 1) {
    const h = (j / 18 - 0.5) * 2.34;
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

  for (let j = 0; j < 24; j += 1) {
    const a = (j * Math.PI) / 12;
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

// Fold emits one outward face followed by three inset faces per outline edge.
// Weight the exposed metal by area so narrow bevels never collect dense knots.
const outerFaces = (parts: Helmet["parts"]) => {
  const faces: T.Triangle[] = [];

  for (const part of parts) {
    if (!part.material.vertexColors) {
      continue;
    }

    part.updateMatrix();
    const { position } = part.geometry.attributes;

    const point = (i: number) =>
      new T.Vector3().fromBufferAttribute(position, i).applyMatrix4(part.matrix);

    for (let i = 0; i < position.count; i += 12) {
      faces.push(new T.Triangle(point(i), point(i + 1), point(i + 2)));
    }
  }

  return faces;
};

const particleRandom = () => {
  let seed = 217;

  return () => {
    seed = (seed * 16_807) % 2_147_483_647;

    return seed / 2_147_483_647;
  };
};

// Stratify once over cumulative area, then jitter within each triangle.
const sparks = (parts: Helmet["parts"]) => {
  const at: number[] = [];
  const salt: number[] = [];
  const rand = particleRandom();
  const faces = outerFaces(parts);
  const step = faces.reduce((sum, face) => sum + face.getArea(), 0) / 12_000;
  const point = new T.Vector3();
  let end = 0;
  let sample = step / 2;

  for (const face of faces) {
    end += face.getArea();

    for (; sample < end; sample += step) {
      const r = Math.sqrt(rand());
      const u = r * rand();
      point
        .copy(face.a)
        .multiplyScalar(1 - r)
        .addScaledVector(face.b, u)
        .addScaledVector(face.c, r - u);
      at.push(point.x, point.y, point.z);
      salt.push(rand(), rand(), rand());
    }
  }

  const points = new T.BufferGeometry();
  points.setAttribute("position", new T.Float32BufferAttribute(at, 3));
  points.setAttribute("salt", new T.Float32BufferAttribute(salt, 3));

  return points;
};

const cloud = (
  points: T.BufferGeometry,
  uniform: { value: T.Vector4 },
  field: { value: T.Vector2 },
  boxed: boolean,
) => {
  const dust = new T.Points(
    points,
    new T.ShaderMaterial({
      depthWrite: false,
      transparent: true,
      blending: T.AdditiveBlending,
      uniforms: { flow: uniform, field, boxed: { value: boxed } },
      vertexShader: `uniform vec2 field; uniform bool boxed; attribute vec3 salt; uniform vec4 flow;varying vec3 dye; varying float opacity;
 void main(){vec3 p=position;float t=flow.x;float d=flow.y*salt.x;
 float a=t*3.+salt.z*12.+p.y*4.;p+=d*(.74*normalize(position)+vec3(sin(a)*.5,cos(a)*.3,sin(a*1.3)*.52));
 p.y+=d*(salt.y-.5)*1.6;
 // Dipole streamlines contract back onto their original barycentric anchors.
 float angle=d*(.42+.85*field.y)*sin(2.6*p.y+salt.z*3.+t*1.6)+field.x*salt.x;
 p.xz=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*p.xz;
 p.y+=.31*d*sin(3.*length(p.xz)-2.*t+field.x);
 p.x+=.34*field.x*(salt.y-.5);
 vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;
 gl_PointSize=clamp(flow.z*(.85+salt.z*salt.z*2.15),1.,3.);
 dye=mix(mix(vec3(.12,.52,.99),vec3(.73,.9,1.),salt.y),vec3(1.,.24+.56*salt.z,.07),flow.w)*(.5+salt.z*.5);
 opacity=1.;
 if(!boxed){
   // Stable thresholds thin the cloud without flickering as the head moves.
   float radius=length(gl_Position.xy/gl_Position.w);
   float density=1.-smoothstep(.55,.95,radius);
   float rank=fract(dot(salt,vec3(17.,31.,53.)));
   opacity=density*smoothstep(rank,rank+.12,density*1.12);
 }
}`,
      fragmentShader: `varying vec3 dye; varying float opacity; uniform vec4 flow;void main(){float r=length(gl_PointCoord-.5);gl_FragColor=vec4(dye,opacity*(1.-smoothstep(.2,.52,r))*(.035+.52*flow.y));}`,
    }),
  );

  dust.frustumCulled = false;
  dust.renderOrder = 4;

  return dust;
};

export const buildInterior = (
  { head, parts }: Helmet,
  boxed: boolean,
): ((s: Effects, side: number, impulse: number) => void) => {
  const { inner, nucleus, blue, blush } = cage(head);
  const points = sparks(parts);
  const uniform = { value: new T.Vector4() };

  const field = { value: new T.Vector2() };
  const dust = cloud(points, uniform, field, boxed);
  head.add(dust);

  return (s, side, impulse) => {
    const t = s.time;
    const see = Math.max(s.glass, s.cell);
    const low = s.poly > 0.44;
    const power = Math.max(s.spores, s.glass * 0.46, Math.abs(impulse) * 0.55);
    field.value.set(impulse, s.scatter);
    uniform.value.set(t, power, side / 810, Math.max(s.cell, s.burn));
    inner.visible = (see > 0.09 || s.scan > 0) && !low;

    for (const rib of inner.children) {
      rib.layers.set(see > 0.09 ? 0 : 1);
      rib.layers.enable(1);
    }

    dust.visible = see > 0.09 || power > 0.03;
    nucleus.rotation.set(t * 0.76, t * 1.21, 0.2);
    inner.rotation.y = 0.32 * Math.sin(t * 2.7);
    blue.opacity = Math.max(see, s.scan * 0.56) * (0.235 - 0.14 * s.cell);
    blush.opacity = Math.max(see, s.scan * 0.56) * (0.31 - 0.16 * s.cell);
  };
};

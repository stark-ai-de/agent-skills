import * as T from "three";
import type { Helmet } from "./model";
import type { Effects } from "./score";
import { buildInterior } from "./interior";

// A second, translucent material reveals the physical structure inside the mask.
// Local coordinates keep the pores locked to the moving plates, not the screen.
const membrane = `
varying vec3 localP,viewN;
varying float layer;
uniform vec4 state;
float hex(vec2 p){
  vec2 s=vec2(1.0,1.73205);
  vec2 a=mod(p,s)-s*.5, b=mod(p-s*.5,s)-s*.5;
  vec2 h=abs(dot(a,a)<dot(b,b)?a:b);
  return max(h.x,dot(h,vec2(.5,.866025)));
}
void main(){
 float t=state.x, cells=state.z;
 float rim=pow(max(0.,1.-abs(normalize(viewN).z)),2.35);
 float front=smoothstep(-1.45,1.3,layer);
 float lat=localP.y+.15*sin(4.*localP.z+2.*t);
 vec2 uv=vec2(atan(localP.z,localP.x)*1.12,lat);
 float d=hex(uv*4.85);
 float border=smoothstep(.421,.498,d);
 float ribs=pow(.5+.5*cos((lat+.07*sin(5.*uv.x+t))*163.),7.);
 float wave=.5+.5*sin(lat*6.-t*4.+cos(uv.x*3.+t));
 float spark=pow(wave,4.);
 vec3 silver=vec3(.026,.092,.21)+vec3(.47,.73,.96)*rim+vec3(.14,.28,.40)*ribs;
 vec3 ember=mix(vec3(.78,.072,.012),vec3(1.,.68,.22),spark);
 vec3 lattice=mix(vec3(.008,.015,.037),vec3(.67,.52,.36),border);
 lattice+=ember*(.018+spark)*(.32+border*.81);
 vec3 color=(mix(silver,lattice,cells)+vec3(.08,.14,.21)*rim)*mix(.19,1.,front);
 float opacity=mix(.048+.33*rim+.105*ribs,.42+.45*border+.08*spark,cells);
 if(!gl_FrontFacing)opacity*=.38;
 gl_FragColor=vec4(color,opacity);
 #include <colorspace_fragment>
}`;

const prepare = (part: Helmet["parts"][number], n: number, edgeMat: T.LineBasicMaterial) => {
  const g = part.geometry;
  g.computeBoundingBox();

  if (!g.boundingBox) {
    throw new Error("Missing plate bounds");
  }

  const center = g.boundingBox
    .getCenter(new T.Vector3())
    .multiply(part.scale)
    .applyQuaternion(part.quaternion)
    .add(part.position);

  const dir = center.clone().normalize();
  const plate = g.type === "BufferGeometry";
  let edges;

  if (plate) {
    edges = new T.LineSegments(new T.EdgesGeometry(g, 32), edgeMat);
    edges.visible = false;
    edges.renderOrder = 3;
    part.add(edges);
  }

  const o: T.Mesh<T.BufferGeometry, T.Material> = part;

  return {
    o,
    n,
    plate,
    center,
    dir,
    edges,
    base: part.material,
    rest: part.position.clone(),
    q: part.quaternion.clone(),
    axis: new T.Vector3(0.7 * Math.sin(n), 0.84 * Math.cos(n * 0.5), 0.55).normalize(),
  };
};

const separate = (
  piece: ReturnType<typeof prepare>,
  s: Effects,
  turn: T.Quaternion,
  offset: T.Vector3,
) => {
  const { o, n, dir, center, axis, plate } = piece;
  const t = s.time;
  const cut = s.split * (0.68 + 0.54 * Math.sin(n * 79.7 + t * 2.6) ** 2);
  const open = s.burn * (plate ? 0.135 : 0.065) * (1 + 0.5 * Math.cos(t * 7 + n));
  const reach = (plate ? cut : cut * 0.43) + open;
  o.position.addScaledVector(dir, reach);

  if (plate) {
    turn.setFromAxisAngle(axis, cut * (0.42 + 0.4 * Math.sin(n + t * 2.2)) + open * 0.56);
    o.quaternion.premultiply(turn);
    o.position.add(center).sub(offset.copy(center).applyQuaternion(turn));
  }
};

const animateOrbit = ({ halo, arcs }: Helmet, s: Effects, see: number) => {
  const q0 = s.phase * Math.PI * 2;
  halo.rotation.set(
    0.16 * Math.sin(2 * q0) + 0.73 * s.split,
    0.13 * Math.sin(3 * q0) + 0.46 * s.burn,
    q0 + 0.085 * Math.sin(3 * q0),
  );
  halo.position.y = -0.14 + 0.09 * Math.sin(2 * q0);
  halo.scale.setScalar(
    (0.941 - 0.066 * see + 0.19 * s.split - 0.091 * s.scan - 0.123 * s.burn) / Math.max(1, s.zoom),
  );

  for (const [i, material] of arcs.entries()) {
    material.opacity =
      (0.71 + 0.21 * Math.cos(3 * q0 + i)) *
      (1 - s.negative * 0.95) *
      (1 - 0.68 * see) *
      (1 - 0.4 * s.burn);
  }
};

const finishes = () => {
  const state = { value: new T.Vector4() };

  const skin = new T.ShaderMaterial({
    uniforms: { state },
    vertexShader: `varying vec3 localP,viewN;varying float layer;
 void main(){localP=position;viewN=normalMatrix*normal;vec4 world=modelMatrix*vec4(position,1.);layer=world.z;gl_Position=projectionMatrix*viewMatrix*world;}`,
    fragmentShader: membrane,
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
    forceSinglePass: true,
  });

  const edgeMat = new T.LineBasicMaterial({
    color: 0xbc_ed_ff,
    transparent: true,
    opacity: 0.6,
    depthWrite: false,
    blending: T.AdditiveBlending,
  });

  return { state, skin, edgeMat };
};

interface Shell {
  skin: T.ShaderMaterial;
  update: (s: Effects, side: number) => void;
  dispose: () => void;
}

export const buildShell = (helmet: Helmet): Shell => {
  const { parts, low, details } = helmet;
  const { state, skin, edgeMat } = finishes();

  const pieces = parts.map((part, n) => prepare(part, n, edgeMat));
  const interior = buildInterior(helmet);
  const turn = new T.Quaternion();
  const offset = new T.Vector3();

  const update = (s: Effects, side: number) => {
    const see = Math.max(s.glass, s.cell);
    low.visible = s.poly > 0.44;
    details.visible = !low.visible;
    state.value.set(s.time, s.glass, s.cell, s.burn);
    edgeMat.opacity = see * (0.135 - 0.065 * s.cell);

    for (const piece of pieces) {
      const { o, rest, q, base, dir, edges } = piece;
      o.visible = !low.visible;
      o.position.copy(rest);
      o.quaternion.copy(q);
      o.material = see > 0.49 + 0.24 * dir.y && !low.visible ? skin : base;

      if (edges) {
        edges.visible = see > 0.32;
      }

      if (s.split > 0 || s.burn > 0) {
        separate(piece, s, turn, offset);
      }
    }

    interior(s, side);
    animateOrbit(helmet, s, see);
  };

  return {
    skin,
    update,
    dispose() {
      skin.dispose();
    },
  };
};

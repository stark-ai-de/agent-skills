import * as T from "three";
import type { Helmet } from "./model";
import type { Effects } from "./score";
import { typeSheet } from "./plates-map";
import { buildInterior } from "./interior";

// A second, translucent material reveals the physical structure inside the mask.
// Local coordinates keep the pores locked to the moving plates, not the screen.
const membrane = `
varying vec3 localP,viewN;
varying float layer;
uniform vec4 state;
uniform float assemble;
uniform sampler2D letters;
varying vec3 localN;
vec4 typography(){
  // Project onto the dominant face in plate coordinates so letters turn with the metal.
  vec3 n=abs(localN);
  vec2 planeCoord=n.z>max(n.x,n.y)?localP.xy:(n.x>n.y?localP.zy:localP.xz);
  vec2 st=planeCoord*vec2(7.5,5.4);
  vec2 cell=floor(st);
  float seed=fract(sin(dot(cell,vec2(15.21,73.41)))*1929.);
  float light=abs(dot(normalize(viewN),normalize(vec3(.4,.6,.87))));
  float code=floor(2.+light*9.+seed*4.);
  // Differentiate the continuous surface, avoiding atlas jumps across glyph borders.
  vec2 stepSize=vec2(1./16.,1.);
  vec2 atlas=(vec2(code,0.)+fract(st))*stepSize;
  float ink=textureGrad(letters,atlas,dFdx(st)*stepSize*.78,dFdy(st)*stepSize*.78).a;
  ink=smoothstep(.08,.72,ink);
  vec3 paper=mix(vec3(.28,.65,.81),vec3(1.,.89,.71),light);
  if(seed>.92) paper=vec3(1.,.19,.04);
  // Stagger the fill by cell, leaving real gaps between the first strokes.
  if(assemble>0. && state.x<23.52){
    float fill=smoothstep(.03,.94,(state.x-22.96)*2.1+.2*localP.y-.32*seed);
    if(ink+fill<.52) discard;
    paper+=vec3(.18,.62,.85)*(1.-fill);
  }
  return vec4(paper*ink*(.38+.62*light)+vec3(.006,.011,.021),1.);
}
float hex(vec2 p){
  vec2 s=vec2(1.0,1.73205);
  vec2 a=mod(p,s)-s*.5, b=mod(p-s*.5,s)-s*.5;
  vec2 h=abs(dot(a,a)<dot(b,b)?a:b);
  return max(h.x,dot(h,vec2(.5,.866025)));
}
void main(){
 if(state.w>.0){
   gl_FragColor=typography();
   gl_FragColor.rgb*=state.w;
   return;
 }
 float t=state.x, cells=state.z;
 float rim=pow(max(0.,1.-abs(normalize(viewN).z)),2.35);
 float front=smoothstep(-1.45,1.3,layer);
 float lat=localP.y+.15*sin(4.*localP.z+2.*t);
 vec2 uv=vec2(atan(localP.z,localP.x)*1.12,lat);
 float d=hex(uv*4.85);
 float border=smoothstep(.421,.498,d);
 float stripe=(lat+.07*sin(5.*uv.x+t))*122.;
 float ribs=pow(.5+.5*cos(stripe),7.)*(1.-smoothstep(1.6,3.14,fwidth(stripe)));
 float wave=.5+.5*sin(lat*6.-t*4.+cos(uv.x*3.+t));
 float spark=pow(wave,4.);
 vec3 silver=vec3(.026,.092,.21)+vec3(.47,.73,.96)*rim+vec3(.14,.28,.40)*ribs;
 vec3 ember=mix(vec3(.78,.072,.012),vec3(1.,.68,.22),spark);
 vec3 lattice=mix(vec3(.008,.015,.037),vec3(.67,.52,.36),border);
 lattice+=ember*(.018+spark)*(.32+border*.81);
 vec3 color=(mix(silver,lattice,cells)+vec3(.08,.14,.21)*rim)*mix(.19,1.,front);
 float opacity=mix(.048+.33*rim+.105*ribs,.42+.45*border+.08*spark,cells);
 if(!gl_FrontFacing)opacity*=.21;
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
  impulse: number,
  { turn, offset }: { turn: T.Quaternion; offset: T.Vector3 },
) => {
  const { o, n, dir, center, axis, plate } = piece;
  const t = s.time;
  const travel = T.MathUtils.smoothstep(s.split, 0.16 * (1 - dir.y), 1);
  const cut = travel * (0.68 + 0.38 * Math.sin(n * 79.7 + s.jitter) ** 2);
  const lag = impulse * (0.03 + 0.08 * Math.abs(dir.y));
  const open = s.burn * (plate ? 0.135 : 0.065) * (1 + 0.5 * Math.cos(t * 7 + n));
  const reach = (plate ? cut : cut * 0.43) + open;
  o.position.addScaledVector(dir, reach);
  o.position.x -= lag * center.z;
  o.position.z += lag * center.x;

  if (plate) {
    turn.setFromAxisAngle(axis, cut * (0.42 + 0.31 * Math.sin(n + t * 0.61)) + open * 0.56 - lag);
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

  const letters = typeSheet();

  const skin = new T.ShaderMaterial({
    uniforms: { state, assemble: { value: 0 }, letters: { value: letters } },
    vertexShader: `varying vec3 localP,viewN,localN;varying float layer;
 void main(){localP=position;localN=normal;viewN=normalMatrix*normal;vec4 world=modelMatrix*vec4(position,1.);layer=world.z;gl_Position=projectionMatrix*viewMatrix*world;}`,
    fragmentShader: membrane,
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
    forceSinglePass: true,
  });

  const type = new T.ShaderMaterial({
    uniforms: skin.uniforms,
    vertexShader: skin.vertexShader,
    fragmentShader: skin.fragmentShader,
    side: T.DoubleSide,
  });

  const edgeMat = new T.LineBasicMaterial({
    color: 0xbc_ed_ff,
    transparent: true,
    opacity: 0.6,
    depthWrite: false,
    blending: T.AdditiveBlending,
  });

  return { state, skin, edgeMat, letters, type };
};

const dress = (piece: ReturnType<typeof prepare>, s: Effects, finish: T.Material, low: boolean) => {
  const { o, rest, q, base, dir, edges } = piece;
  const reveal = Math.max(s.glass, piece.plate && piece.n % 3 === 0 ? 0 : s.cell, s.glyph);
  o.visible = !low;
  o.position.copy(rest);
  o.quaternion.copy(q);
  o.material = reveal > 0.49 + 0.24 * dir.y ? finish : base;

  if (edges) {
    edges.visible = reveal > 0.32 || s.scan > 0;
    edges.layers.set(s.scan > 0 && reveal <= 0.32 ? 1 : 0);
    edges.layers.enable(1);
  }
};

const tintFacets = (materials: T.MeshStandardMaterial[], amount: number) => {
  const transparent = amount > 0;

  for (const material of materials) {
    if (material.transparent !== transparent) {
      material.transparent = transparent;
      material.needsUpdate = true;
    }

    material.depthWrite = !transparent;
    material.opacity = 1 - 0.86 * amount;
  }
};

interface Shell {
  skin: T.ShaderMaterial;
  update: (s: Effects, side: number, impulse: number) => void;
  dispose: () => void;
}

export const buildShell = (helmet: Helmet, boxed: boolean): Shell => {
  const { parts, low, details } = helmet;
  const { state, skin, edgeMat, letters, type } = finishes();

  const facets = low.children.flatMap((mesh) =>
    mesh instanceof T.Mesh && mesh.material instanceof T.MeshStandardMaterial
      ? [mesh.material]
      : [],
  );

  const pieces = parts.map((part, n) => prepare(part, n, edgeMat));
  const interior = buildInterior(helmet, boxed);
  const scratch = { turn: new T.Quaternion(), offset: new T.Vector3() };

  const update = (s: Effects, side: number, impulse: number) => {
    const see = Math.max(s.glass, s.cell);
    low.visible = s.poly > 0.44;
    skin.uniforms.assemble.value = s.assemble;

    if (low.visible) {
      tintFacets(facets, s.facets);
    }

    details.visible = !low.visible && s.glyph < 0.45;
    state.value.set(s.time, s.glass, s.cell, s.glyph);
    edgeMat.opacity = Math.max(s.scan * 0.32, see * (0.135 - 0.065 * s.cell), s.glyph * 0.12);

    for (const piece of pieces) {
      dress(piece, s, s.glyph > 0 ? type : skin, low.visible);

      if (s.split + s.burn + Math.abs(impulse) > 0.001) {
        separate(piece, s, impulse, scratch);
      }
    }

    interior(s, side, impulse);
    animateOrbit(helmet, s, see);
  };

  return {
    skin,
    update,
    dispose() {
      type.dispose();
      letters.dispose();
      skin.dispose();
    },
  };
};

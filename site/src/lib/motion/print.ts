// One reusable, fixed-resolution print plate. No per-card animation loop.
const vertex = `#version 300 es
void main(){
  vec2 p=vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position=vec4(p*2.-1.,0.,1.);
}`;

const fragment = `#version 300 es
precision highp float;
uniform float motif;
uniform vec3 ink;
out vec4 color;
void main(){
  vec2 grid = gl_FragCoord.xy / 4.;
  vec2 p = floor(grid) / vec2(96.,40.);
  float wave = p.y + .19*sin(7.*p.x + 2.*motif) + .09*cos(9.*p.y - p.x*5.);
  float band = .5+.5*cos(13.*wave + 4.*p.x);
  vec2 d = abs(fract(grid)-.5);
  float dist = length(d);
  if(motif==1.)dist=max(d.x,d.y);
  if(motif==2.)dist=d.x*1.35;
  if(motif==3.)dist=abs(fract(wave*7.)-.5)+d.y*.35;
  float coverage = 1.-smoothstep(.32*band,.18+.32*band,dist);
  color=vec4(ink,coverage);
}`;

const makePlate = () => {
  const canvas = document.createElement("canvas");

  canvas.width = 384;
  canvas.height = 160;

  const gl = canvas.getContext("webgl2", {
    antialias: false,
    depth: false,
    alpha: true,
    premultipliedAlpha: false,
  });

  const program = gl?.createProgram();

  if (!gl || !program) {
    return null;
  }

  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type);

    if (!shader) {
      return null;
    }

    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }

  gl.linkProgram(program);

  if (gl.getProgramParameter(program, gl.LINK_STATUS) !== true) {
    return null;
  }

  gl.useProgram(program);

  return { canvas, gl, program };
};

let plate: ReturnType<typeof makePlate> | undefined;

export const printSurface = (surface: HTMLElement) => {
  if (plate === undefined) {
    plate = makePlate();
  }

  if (!plate || plate.gl.isContextLost()) {
    return;
  }

  const { gl, program, canvas } = plate;
  const index = ["developer", "developer-tools", "focus", "ads"].indexOf(surface.dataset.ink ?? "");

  const colors = [
    [0.15, 0.37, 1],
    [0.12, 0.46, 1],
    [0.55, 0.35, 1],
    [1, 0.47, 0.12],
  ];

  if (index === -1) {
    return;
  }

  gl.uniform1f(gl.getUniformLocation(program, "motif"), index);
  gl.uniform3fv(gl.getUniformLocation(program, "ink"), colors[index]);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  const print = document.createElement("canvas");

  print.width = canvas.width;
  print.height = canvas.height;
  print.getContext("2d")?.drawImage(canvas, 0, 0);
  surface.append(print);
};

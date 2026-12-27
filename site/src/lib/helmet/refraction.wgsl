// VGPU final optical pass. The glass is a moving refractive solid, not a frame.
@group(0) @binding(0) var artwork: texture_2d<f32>;
@group(0) @binding(1) var linearTap: sampler;
@group(0) @binding(2) var<uniform> clock: vec4f; // time, phase, dropout, seed
@group(0) @binding(3) var<uniform> plate: vec4f; // lens, negative, acid, bias
@group(0) @binding(4) var<uniform> scale: vec4f; // aspect, texel
@group(0) @binding(5) var<uniform> glow: vec4f; // radiograph, honeycomb, burn, glyphs

fn noise2(p:vec2f) -> f32 {
  var p3=fract(vec3f(p.xyx)*vec3f(.1031,.1030,.0973));
  p3+=dot(p3,p3.yzx+vec3f(33.33));
  return fract((p3.x+p3.y)*p3.z);
}
fn readPlate(p: vec2f)->vec3f {
  return textureSampleLevel(artwork,linearTap,p,0.).rgb;
}
fn lensDistance(v:vec2f)->f32 {
  let q=abs(v)-vec2f(.191);
  return length(max(q,vec2f(0.)))+min(max(q.x,q.y),0.)-.053;
}
fn luminous(c:vec3f)->f32 {return dot(c,vec3f(.23,.66,.11));}
@fragment fn printFrame(@location(0) uv: vec2f)->@location(0) vec4f {
  let t=clock.x;
  let beat=floor(t*23.+clock.w*24.);
  let gap=clock.z;
  let acid=plate.z;
  let p=(uv-.5)*scale.xy;
  let px=scale.z;
  let center=vec2f(.186*sin(t*2.67+plate.w),.162*cos(t*2.33+.52+plate.w));
  let q=p-center;
  let d=lensDistance(q);
  let normal=normalize(vec2f(lensDistance(q+vec2f(px,0.))-d,lensDistance(q+vec2f(0.,px))-d)+vec2f(.000001));
  let inside=(1.-smoothstep(-.001,.001,d))*plate.x;
  let lip=exp(-abs(d)*41.);
  let grain=noise2(floor(uv*vec2f(textureDimensions(artwork)))+floor(clock.y*71.));
  let row=floor(p.y*49.);
  let tick=noise2(vec2f(row,beat));
  let lines=floor(p.y*274.);
  let tear=step(.73,tick)*(tick-.842)*.91+(noise2(vec2f(lines,beat))-.5)*.041;
  let base=uv+(normal*lip*.043-q*.162)*inside/scale.xy+vec2f(tear*gap,0.)/scale.xy;
  let aberration=(normal*(.0007+.012*lip)*inside+vec2f(.010+tick*.017,.001)*gap)/scale.xy;
  // Sample coverage at the same distorted coordinates as the artwork.
  let c=textureSampleLevel(artwork,linearTap,base,0.);
  let red=textureSampleLevel(artwork,linearTap,base+aberration,0.);
  let blue=textureSampleLevel(artwork,linearTap,base-aberration,0.);
  var alpha=max(c.a,max(red.a,blue.a));
  var col=vec3f(red.r,c.g,blue.b);
  let dark=1.-plate.y;
  // Two radii of scattered light preserve the black surround of the specimen.
  if(dark>.01){
    var shine=vec3f(0.);
    for(var i=0; i<12; i++){
      let a=f32(i)*2.399963;
      let dist=.0019+f32(i*i)*.000245;
      let tap=readPlate(base+vec2f(cos(a),sin(a))*dist/scale.xy);
      shine+=tap*max(luminous(tap)-.47,0.)/(1.+dist*94.);
    }
    alpha=max(alpha,min(1.,luminous(shine)*.11*dark));
    col+=shine*dark*(.091+.029*glow.x+.039*glow.z)*(1.-glow.w*.82-.45*glow.y);
  }
  if(acid>0.001){
    // Freeze narrow columns at independent heights; stitch damaged cells back
    // onto a lower plane of sulphur yellow ink and overprint a halftone grid.
    let band=floor(p.x*39.);
    let seed=noise2(vec2f(band,beat));
    let fine=noise2(vec2f(floor(p.x*390.),beat));
    let floorY=.06-.155*seed+.092*sin(25.*p.x+t*3.)+.067*(fine-.5);
    let cut=step(floorY,p.y);
    let tile=floor((p+vec2f(.5))*vec2f(39.,27.));
    let box=noise2(tile+beat);
    let direction=mix(-1.,1.,step(.5,seed));
    let drag=mix(.018,.445,step(.44,seed))*direction;
    let v=base+vec2f(.008*(fine-.5),drag+.08*(fine-.5)+.1*(box-.5))/scale.xy;
    let density=luminous(readPlate(v));
    let stripes=step(.66,fract(p.x*345.+p.y*3.+fine));
    let grit=step(.58,fract((p.x+p.y)*191.));
    let bayer=step(.5,fract(p.x*104.))*step(.5,fract(p.y*104.));
    var tone=clamp(.05+density*.77+.13*grit-.27*stripes-.14*bayer,0.,1.);
    if(box>.79){tone=mix(.02,.85,step(.48,fract(p.x*58.))*step(.48,fract(p.y*59.)));}
    if(box<.09){tone=.015;}
    let acidInk=mix(vec3f(.78,.78,.76),vec3f(.81,1.,.015),cut);
    col=mix(col,acidInk*tone,acid*(.78+.22*step(.23,box)));
  }
  if(plate.x>.0){
    let glint=.5+.5*cos(17.*q.x-11.*q.y+1.4*t);
    let spec=exp(-abs(d+.002)*517.)*(.44+.56*glint);
    alpha=max(alpha,plate.x*spec);
    col+=vec3f(.047,.054,.072)*inside+vec3f(.73,.87,1.)*plate.x*spec;
    col*=1.-plate.x*.31*exp(-abs(d-.007)*98.)*step(0.,d);
    col+=vec3f(.935,.54,.27)*inside*pow(lip,3.)*glint*.32;
  }
  // Keep the eye cores bright, roll specular highlights into the shoulder.
  let headroom=max(col-.79,vec3f(0.));
  col=min(col,vec3f(.79))+.21*(1.-exp(-headroom/.21));
  col+=(grain-.5)*(.022+.062*gap);
  return vec4f(clamp(col,vec3f(0.),vec3f(alpha)),alpha);
}

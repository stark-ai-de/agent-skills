varying vec2 tex;
uniform sampler2D history, artwork;
uniform vec4 flow; // time, step, impulse, injection
uniform float resetWake;

// Red and green hold emissive dye and heat. Blue and alpha carry signed velocity.
void main(){
  vec2 p=tex-.5;
  float dt=flow.y;
  vec2 speed=texture2D(history,tex).ba*2.-1.;
  vec2 src=tex-speed*dt*.56;
  vec4 prev=texture2D(history,src);
  vec2 drift=vec2(-p.y,p.x)*(.46+flow.z)+vec2(.07*sin(22.*p.y+flow.x),.16);
  vec2 velocity=mix(prev.ba*2.-1.,drift,1.-exp(-dt*5.));
  if(resetWake>.5){prev.rg=vec2(0.);velocity=drift;}
  vec3 c=texture2D(artwork,tex).rgb;
  // Feed only luminous boundaries into the wake, leaving the broad plates clear.
  float peak=max(c.g,max(c.r,c.b));
  float contour=smoothstep(.035,.38,fwidth(peak));
  float source=contour*smoothstep(.06,.48,peak)*flow.w;
  vec2 dye=max(prev.rg*exp(-dt*vec2(3.8,9.)),vec2(source));
  gl_FragColor=vec4(dye,.5+.5*velocity);
}

    varying vec2 tex;
    uniform sampler2D art,letters,notes;
    uniform bool boxed,fieldOnly;
    uniform vec4 pulse,material,scope,scan;
    const vec2 stretch = vec2(1.0);
    float grain(vec2 v){vec3 a=fract(v.xyx*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
    float luma(vec3 c){return dot(c,vec3(.21,.7,.09));}
    vec3 temp(float n){
      vec3 cold=mix(vec3(.045,.012,.14),vec3(.45,.018,.77),smoothstep(.0,.32,n));
      vec3 hot=mix(vec3(1.,.026,.255),vec3(1.,.54,.022),smoothstep(.58,.8,n));
      return mix(mix(cold,hot,smoothstep(.22,.54,n)),vec3(1.,.97,.70),smoothstep(.76,1.,n));
    }
    vec4 readArt(vec2 uv){
      if(fieldOnly) return vec4(0.);
      vec4 c=texture2D(art,uv);
      return vec4(sRGBTransferOETF(c).rgb,c.a);
    }
    float lens(vec2 p){vec2 a=abs(p)-.191;return length(max(a,0.))+min(max(a.x,a.y),0.)-.053;}
    void main(){
      float t=pulse.x,beat=floor(21.*t+20.*pulse.w),drop=pulse.z;
      float glass=material.x,ink=material.y,acid=material.z,hot=abs(material.w);
      float glyph=scope.x,cells=scope.y,poly=scope.z,fire=scope.w;
      vec2 p=(tex-.5)*stretch;
      float n=grain(floor(gl_FragCoord.xy)+floor(pulse.y*72.));
      float slice=grain(vec2(floor(p.y*54.),beat));
      vec2 uv=tex;
      vec2 lensLocal=p-vec2(.186*sin(t*2.67+scan.y),-.162*cos(t*2.33+.52+scan.y));
      float radius=lens(lensLocal);
      float rim=exp(-abs(radius)*58.);
      if(fieldOnly || scan.w>.5){
        uv-=(.15*lensLocal-.038*rim*normalize(lensLocal+vec2(.0001)))*scan.x*(1.-smoothstep(-.001,.001,radius))/stretch;
        uv.x+=drop*step(.67,slice)*(.15*(slice-.815)+.029*sin(slice*45.))/stretch.x;
      }
      // Freeze rows into stepped blocks, then release the next clean section.
      float amp=drop*step(.52,slice);
      vec2 blocks=vec2(71.,128.)*stretch;
      uv=mix(uv,(floor(uv*blocks)+.5)/blocks,amp*.84);
      vec4 c=readArt(uv);
      vec3 raw=c.rgb;
      float matte=clamp(c.a,0.,1.);
      float lum=luma(raw);
      vec2 e=vec2(.0018,0.);
      float seam=clamp(2.45*length(vec2(lum-luma(readArt(uv+e/stretch).rgb),lum-luma(readArt(uv+e.yx/stretch).rgb))),0.,1.);
      float v=length(p);
      vec3 bg=vec3(.009,.011,.021)+vec3(.008,.025,.051)*exp(-14.*v*v);
      // Preserve coverage of additive particles and thin, translucent orbital trim.
      float coverage=max(matte,max(raw.r,max(raw.g,raw.b)));
      if(!boxed && !fieldOnly) bg=vec3(0.);
      vec3 col=raw*(.96+.045*seam)+bg*(1.-matte);
      // Etched highlights follow the actual edges in the three.js color pass.
      col+=vec3(.075,.15,.19)*seam*(.54+glass*.45+poly*1.09);
      vec3 xray=vec3(.50,.73,.98)*pow(max(lum,0.),1.53)+vec3(.14,.27,.39)*seam;
      xray+=max(0.,raw.r-raw.b)*vec3(1.13,.37,.09);
      col=mix(col,xray+bg,glass*.74);
      if(hot>.001){
        float y=sign(material.w)*(.59-clamp((t-scan.z-1.6)/1.44,0.,1.)*1.18);
        float band=1.-smoothstep(.136,.151,abs(p.y-y));
        float web=sin(31.*p.y+sin(28.*p.x+t*4.)*2.+t*3.)*.075;
        vec3 thermal=temp(.14+.65*lum+.28*seam+web+.139*n);
        col=mix(col,thermal,hot*band*min(1.,1.6*max(matte,lum)));
        col+=vec3(.212,.043,.005)*hot*exp(-abs(abs(p.y-y)-.148)*610.)*matte;
      }
      if(glyph>.001 && !fieldOnly){
        vec2 pitch=vec2(97.,73.);
        vec2 f=p*pitch+.5;
        vec2 cell=floor(f);
        vec2 center=cell/pitch/stretch+.5;
        vec4 tap=readArt(center);
        float k=grain(cell+beat);
        float value=pow(min(1.,luma(tap.rgb)*.84+tap.a*.15),.76);
        float ch=floor(clamp(value*15.+(k-.5)*3.,0.,15.));
        float a=texture2D(letters,vec2((ch+fract(f.x))/16.,fract(f.y))).a;
        vec3 glyphs=mix(vec3(.54,.75,.86),vec3(1.),value)*sqrt(a)*(.72+.42*value);
        glyphs+=seam*vec3(.09,.23,.27)+.11*raw;
        col=mix(col,bg+glyphs,glyph);
        coverage=mix(coverage,max(.17*coverage,min(1.,a+seam*.25)),glyph);
      }
      if(cells>0.){
        col=mix(col,col*vec3(.95,.79,.69)+vec3(.48,.19,.04)*seam*pow(.5+.5*cos(p.y*26.+t*9.),4.),cells);
      }
      if(fire>.001){
        float wave=smoothstep(-.2,.1,.76-1.3*(t-7.63)-p.y);
        vec3 gold=temp(.23+.71*lum+.25*seam)*vec3(1.,1.,.66);
        float optic=smoothstep(.4,.83,raw.g-raw.r)*smoothstep(.69,.94,raw.b);
        col=mix(col,gold,(.52+.48*wave)*fire*matte*(1.-.86*optic));
        col+=fire*seam*vec3(.43,.21,.048);
      }
      // The second exposure is an ink silhouette in a field of bleached paper.
      if(ink>.0){
        float shade=.019+.41*pow(lum,2.13)+seam*.29;
        vec3 printColor=vec3(mix(.795-.065*v,shade,matte));
        printColor+=vec3(.006,.01,.015)*matte;
        col=mix(col,printColor,ink);
      }
      if(fieldOnly || scan.w>.5){
        // WebGL-only variant when the browser has no WebGPU adapter.
        float wiggle=drop*.018+.008*scan.x*rim;
        vec3 side=readArt(uv+vec2(wiggle/stretch.x,0.)).rgb;
        col.r+=.77*(side.r-raw.r);
        col.b+=.68*(readArt(uv-vec2(wiggle/stretch.x,0.)).b-raw.b);
        float cut=grain(vec2(floor(p.x*62.),beat));
        float dy=(cut-.5)*.51;
        float drag=luma(readArt(uv+vec2(0.,dy/stretch.y)).rgb);
        float bits=.5+.5*step(.3,fract(p.x*321.));
        col=mix(col,vec3(.79,1.,.048)*bits*(.88-.8*drag)*(.52+.48*step(p.y,cut*.3-.1)),acid*.89);
        coverage=max(coverage,scan.x*pow(rim,8.));
        col+=vec3(.8,.89,1.)*scan.x*pow(rim,8.);
        for(int i=0;i<6;i++){
          float a=float(i)*2.39996;vec2 dp=vec2(cos(a),sin(a))*(.003+.002*float(i));
          vec3 b=readArt(uv+dp/stretch).rgb;col+=max(luma(b)-.58,0.)*.16*b*(1.-ink);
        }
      }
      float hair=step(.987,grain(vec2(floor(p.y*356.),beat)));
      col+=drop*hair*vec3(.19,.255,.24)*(1.-smoothstep(.31,.52,abs(p.x)));
      col+=(n-.5)*(.021+glass*.072+ink*.042+drop*.042);
      // Composite the tracking marks after the effects; never key out dark armor by color.
      float alpha=(boxed || fieldOnly) ? 1. : coverage;
      vec4 hud=fieldOnly ? vec4(0.) : texture2D(notes,p+.5);
      vec3 exposed=clamp(col,0.,alpha);
      gl_FragColor=vec4(mix(exposed,hud.rgb,hud.a),alpha+(1.-alpha)*hud.a);
    }

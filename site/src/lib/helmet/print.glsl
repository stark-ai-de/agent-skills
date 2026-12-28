    varying vec2 tex;
    uniform sampler2D art,cutaway,trail,notes;
    uniform bool boxed;
    uniform vec4 fieldTile;
    uniform vec2 fieldCenter,panels;
    #define fieldOnly (fieldTile.z > 0.)
    uniform vec4 pulse,material,scope,scan,act;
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
    // Two backlit panes share the inspection lens profile. Each column
    // switches to black at a different height as the panes pass one another.
    vec4 inkPane(vec2 pos,float phase,float direction){
      vec2 center=direction*vec2(mix(-.24,.24,phase),.115+.036*sin(6.283*phase));
      vec2 q=pos-center;
      float d=lens(q/vec2(1.31,1.14));
      float edge=1.-smoothstep(-.003,.003,d);
      float column=grain(vec2(floor(pos.x*91.),direction));
      float fine=grain(vec2(floor(pos.x*377.),direction));
      float y=pos.y+.25*(column-.5)+.058*(fine-.5);
      float black=smoothstep(-.012,.012,y+2.7*(phase-.71));
      vec3 lime=vec3(.76,.88,.065)*(.91+.09*fine);
      vec3 paper=mix(vec3(.78),lime,smoothstep(.04,.26,phase));
      vec3 dye=mix(paper,vec3(.006,.009,.005),black);
      float glint=exp(-abs(d+.004)*310.)*(.54+.36*sin(12.*q.x-8.*q.y+phase*6.));
      return vec4(mix(dye,vec3(.9,1.,.92),glint),edge);
    }
    // Pull narrow strips of the rendered silhouette up and down with the ink.
    vec3 inkHelmet(vec2 uv,vec3 raw,float seam,float phase){
      float tick=floor(phase*13.);
      float stripe=grain(vec2(floor(uv.x*116.),tick));
      float fine=grain(vec2(floor(uv.x*406.),tick));
      float smear=smoothstep(.13,.31,phase)*(1.-smoothstep(.66,.88,phase));
      vec2 tap=uv+vec2(0.,(.48*(stripe-.5)+.08*(fine-.5))*smear);
      vec4 pulled=readArt(clamp(tap,0.,1.));
      float tone=.036+.31*luma(raw)+.22*seam;
      vec3 silhouette=vec3(tone);
      float streak=.08+.72*(1.-pulled.a)+.19*luma(pulled.rgb)+.12*fine;
      vec3 etched=vec3(.73,.88,.07)*streak;
      return mix(silhouette,etched,smear);
    }
    void main(){
      float t=pulse.x,beat=floor(21.*t+20.*pulse.w),drop=pulse.z;
      float glass=material.x,ink=material.y,acid=material.z,hot=abs(material.w);
      float glyph=scope.x,cells=scope.y,poly=scope.z,fire=scope.w;
      vec2 p=(tex-.5)*stretch;
      vec2 pixel=gl_FragCoord.xy+fieldTile.xy;
      if(fieldOnly) p=(pixel-.5*fieldTile.zw)*fwidth(tex);
      float n=grain(floor(pixel)+floor(pulse.y*72.));
      float slice=grain(vec2(floor(p.y*54.),beat));
      vec2 uv=tex;
      vec2 local=fieldOnly?p-fieldCenter:p;
      vec2 lensLocal=local-vec2(.186*sin(t*2.67+scan.y),-.162*cos(t*2.33+.52+scan.y));
      float radius=lens(lensLocal);
      float rim=exp(-abs(radius)*58.);
      vec2 printPos=p;
      float fringe=0.;
      if(scan.x>0. && (fieldOnly ? acid>.0 : scan.w>.5)){
        vec2 st=vec2(.5+local.x,.5-local.y);
        vec2 ripple=vec2(sin(st.y*41.+st.x*13.),-cos(st.x*38.-st.y*11.));
        float bevel=1.-smoothstep(0.,.09,-radius);
        float inside=scan.x*(1.-smoothstep(-fwidth(radius),fwidth(radius),radius));
        printPos+=(ripple*(.011+.025*bevel)-lensLocal*.21)*inside;
        uv=printPos/stretch+.5;
        fringe=(.002+.008*bevel)*inside;
      }
      if(fieldOnly || scan.w>.5){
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
      vec2 e=vec2(1./float(textureSize(art,0).x),0.);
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
        float y=sign(material.w)*(.59-clamp((t-scan.z-1.65)/2.3,0.,1.)*1.18);
        float band=1.-smoothstep(.136,.151,abs(p.y-y));
        float web=sin(31.*p.y+sin(28.*p.x+t*4.)*2.+t*3.)*.075;
        vec3 thermal=temp(.14+.65*lum+.28*seam+web+.139*n);
        col=mix(col,thermal,hot*band*min(1.,1.6*max(matte,lum)));
        col+=vec3(.212,.043,.005)*hot*exp(-abs(abs(p.y-y)-.148)*610.)*matte;
      }
      if(!fieldOnly && glyph>.0){
        col=mix(col,raw*vec3(1.04,.97,.94)+bg*(1.-matte),glyph);
      }
      if(cells>0.){
        col=mix(col,col*vec3(.95,.79,.69)+vec3(.48,.19,.04)*seam*pow(.5+.5*cos(p.y*26.+t*9.),4.),cells);
      }
      if(fire>.001){
        // Wrap in the quiet interval between the thermal sweep and the opening impact.
        float fireTime=t>24.?t-27.:t;
        float wave=smoothstep(-.2,.1,.76-.67*(fireTime-19.25)-p.y);
        vec3 gold=temp(.18+.64*lum+.22*seam)*vec3(1.,.68,.92);
        gold+=vec3(.31,.045,.58)*pow(1.-min(lum,1.),2.);
        float optic=smoothstep(.4,.83,raw.g-raw.r)*smoothstep(.69,.94,raw.b);
        col=mix(col,gold,(.52+.48*wave)*fire*matte*(1.-.86*optic));
        // Narrow topographic lines pick out heat gradients on the facets.
        float level=lum*7.+p.y*9.+.26*sin(p.x*24.+fireTime*2.);
        float line=1.-smoothstep(.015,.055+min(.12,fwidth(level)),abs(fract(level)-.5));
        col+=fire*matte*(1.-smoothstep(.12,.45,fwidth(level)))*line*vec3(.25,.095,.15);
        col+=fire*seam*vec3(.51,.28,.085);
      }
      // The second exposure is an ink silhouette in a field of bleached paper.
      if(ink>.0){
        float shade=.019+.41*pow(lum,2.13)+seam*.29;
        vec3 printColor=vec3(mix(.795-.065*v,shade,matte));
        printColor+=vec3(.006,.01,.015)*matte;
        col=mix(col,printColor,ink);
      }
      if(!fieldOnly && scan.x>.0){
        // Read a second camera layer of actual ribs, hinges and plate edges.
        float reveal=scan.x*(1.-smoothstep(-.018,.001,radius));
        vec3 skeleton=texture2D(cutaway,uv).rgb;
        float trace=max(skeleton.r,max(skeleton.g,skeleton.b));
        vec3 blueprint=vec3(.016,.09,.13)*matte+vec3(.13,.5,.68)*seam+.32*raw+skeleton*.66;
        col=mix(col,blueprint,reveal*(1.-acid*.7));
        coverage=max(coverage,reveal*min(1.,trace*1.5));
      }
      if(fieldOnly || scan.w>.5){
        // WebGL-only variant when the browser has no WebGPU adapter.
        float wiggle=drop*.018+fringe;
        vec3 side=readArt(uv+vec2(wiggle/stretch.x,0.)).rgb;
        col.r+=.77*(side.r-raw.r);
        col.b+=.68*(readArt(uv-vec2(wiggle/stretch.x,0.)).b-raw.b);
        float cut=grain(vec2(floor(printPos.x*62.),beat));
        float dy=(cut-.5)*.51;
        float drag=luma(readArt(uv+vec2(0.,dy/stretch.y)).rgb);
        float bits=.5+.5*step(.3,fract(printPos.x*321.));
        col=mix(col,vec3(.79,1.,.048)*bits*(.88-.8*drag)*(.52+.48*step(printPos.y,cut*.3-.1)),acid*.89);
        if(!fieldOnly && scan.x>0.){
          float edge=scan.x*pow(rim,8.);
          float pane=scan.x*(1.-smoothstep(-.003,.003,radius));
          float shadow=scan.x*exp(-abs(radius-.006)*160.);
          if(!boxed){
            col=clamp(col,0.,coverage);
            col+=vec3(.047,.054,.072)*pane*(1.-coverage);
            coverage=max(coverage,max(.15*pane+.38*shadow,edge));
          }
          col+=vec3(.8,.89,1.)*edge;
        }
        for(int i=0;i<6;i++){
          float a=float(i)*2.39996;vec2 dp=vec2(cos(a),sin(a))*(.0017+.00095*float(i));
          vec3 b=readArt(uv+dp/stretch).rgb;col+=max(luma(b)-.69,0.)*.11*b*(1.-ink)*(1.-.85*glyph-.49*cells);
        }
      }
      if(!fieldOnly){
        float eye=smoothstep(.17,.5,raw.b-raw.r)*smoothstep(.48,.92,raw.g);
        float sleepLight=.17+.83*act.x;
        float ripple=exp(-abs(p.y+.44-.88*act.x)*26.)*4.*act.x*(1.-act.x);
        col*=mix(sleepLight,.65+.35*act.y,eye*(1.-act.x));
        col+=vec3(.18,.89,1.)*ripple*seam;
        float solid=1.-.91*act.w*(1.-eye)*(1.-smoothstep(.15,.55,raw.b-raw.r));
        col*=solid;
        if(!boxed) coverage*=solid;
        if(act.z>.0){
          vec2 dye=texture2D(trail,tex).rg;
          vec3 echo=mix(vec3(.45,.095,.99),vec3(1.,.34,.19),dye.g);
          float filament=smoothstep(.045,.4,dye.r);
          float strength=act.z*filament*max(0.,dye.r-.31*dye.g)*(1.-.82*matte);
          col+=echo*strength;
          coverage=max(coverage,strength);
        }
      }
      float hair=step(.987,grain(vec2(floor(p.y*356.),beat)));
      col+=drop*hair*vec3(.19,.255,.24)*(1.-smoothstep(.31,.52,abs(p.x)));
      col+=(n-.5)*(.021+glass*.072+ink*.042+drop*.042);
      // Composite the tracking marks after the effects; never key out dark armor by color.
      float alpha=(boxed || fieldOnly) ? 1. : coverage;
      vec4 hud=fieldOnly ? vec4(0.) : texture2D(notes,printPos+.5);
      vec3 exposed=clamp(col,0.,alpha);
      if(!fieldOnly && panels.x>0.){
        vec4 back=inkPane(p,panels.y,1.);
        vec4 front=inkPane(p,panels.y,-1.);
        float mask=max(back.a,front.a)*panels.x;
        vec3 dye=mix(back.rgb,front.rgb,front.a);
        float body=clamp(coverage,0.,1.);
        float printFade=panels.x*(1.-smoothstep(.72,.93,panels.y));
        exposed=mix(exposed,inkHelmet(uv,raw,seam,panels.y)*body,printFade*matte);
        float behind=mask*(1.-body);
        if(boxed) exposed=mix(exposed,dye,behind);
        else {
          exposed+=dye*behind;
          alpha+=behind;
        }
      }
      gl_FragColor=vec4(mix(exposed,hud.rgb,hud.a),alpha+(1.-alpha)*hud.a);
    }

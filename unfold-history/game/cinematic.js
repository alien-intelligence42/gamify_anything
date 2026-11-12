import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';

// Flames, god rays, mist and trails are additive veils, not surfaces: keep them out of depth-based passes.
function hideVeils(scene,cache){scene.traverse(o=>{if(o.visible&&(o.isMesh||o.isPoints)&&o.material?.transparent){o.visible=false;cache.push(o);}});}
function restore(cache){for(const o of cache)o.visible=true;cache.length=0;}

// Dark-fantasy film grade: crushed ink blacks, teal shadows, amber highlights,
// lens falloff, slight chromatic fringe and animated grain. GTAO grounds every object;
// depth of field isolates faces in conversation and cinematics.
export function createCinematicRenderer(renderer, scene, camera) {
  const composer=new EffectComposer(renderer);
  composer.renderTarget1.samples=4;composer.renderTarget2.samples=4;
  composer.addPass(new RenderPass(scene,camera));
  const gtao=new GTAOPass(scene,camera,innerWidth,innerHeight);
  gtao.updateGtaoMaterial({radius:.45,distanceExponent:1.4,thickness:1.2,scale:1.15,samples:12});
  gtao.updatePdMaterial({lumaPhi:10,depthPhi:2,normalPhi:3,radius:5,rings:2,samples:12});
  gtao.blendIntensity=1;
  {const veils=[],override=gtao._overrideVisibility.bind(gtao),back=gtao._restoreVisibility.bind(gtao);gtao._overrideVisibility=()=>{override();hideVeils(scene,veils);};gtao._restoreVisibility=()=>{back();restore(veils);};}
  composer.addPass(gtao);
  const bokeh=new BokehPass(scene,camera,{focus:3,aperture:.0035,maxblur:.008});
  {const veils=[],render=bokeh.render.bind(bokeh);bokeh.render=(...args)=>{hideVeils(scene,veils);render(...args);restore(veils);};}
  bokeh.enabled=false;composer.addPass(bokeh);
  // This is Three.js's bloom implementation, not an Unreal Engine dependency.
  const bloom=new UnrealBloomPass(new THREE.Vector2(innerWidth,innerHeight),.55,.75,.82);
  composer.addPass(bloom);composer.addPass(new OutputPass());
  const grade=new ShaderPass({uniforms:{tDiffuse:{value:null},time:{value:0},aspect:{value:innerWidth/innerHeight},fx:{value:1},pulse:{value:0},desat:{value:0}},
    vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform sampler2D tDiffuse;uniform float time,aspect,fx,pulse,desat;varying vec2 vUv;
      float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
      void main(){
        vec2 d=vUv-.5;float r=length(d*vec2(1.,.85))*1.6;
        // Impact pulse: a brief radial smear outward from the centre of frame.
        vec3 c=vec3(0.);float taps=1.+pulse*5.;
        for(int i=0;i<6;i++){if(float(i)>=taps)break;vec2 uv=vUv-d*float(i)*.012*pulse;vec2 ca=d*(.0035*fx+.01*pulse)*smoothstep(.15,.75,r);c+=vec3(texture2D(tDiffuse,uv+ca).r,texture2D(tDiffuse,uv).g,texture2D(tDiffuse,uv-ca).b);}
        c/=floor(taps+.999);
        float l=dot(c,vec3(.2126,.7152,.0722));
        // Desaturate, more so in the shadows, keep fire saturated.
        c=mix(vec3(l),c,mix(.55,.95,smoothstep(.15,.75,l))*(1.-desat*.85));
        // Split toning: cold jade shadows, burnished-gold highlights.
        vec3 shadowTint=vec3(.86,1.0,1.06),highTint=vec3(1.08,.98,.84);
        c*=mix(shadowTint,highTint,smoothstep(.05,.6,l));
        // Filmic S-curve with a lifted, inky toe.
        c=clamp(c,0.,1.);c=c*c*(3.-2.*c)*.55+c*.45;c=pow(c,vec3(1.08));c=c*.965+vec3(.008,.010,.012);
        float vig=1.-(.62+desat*.25)*smoothstep(.35-desat*.15,1.05,r);c*=vig;
        float g=h(vUv*vec2(1731.,977.)+fract(time*7.31))-.5;c+=g*.035*fx*(1.-l*.6);
        gl_FragColor=vec4(max(c,vec3(0.)),1.);}`});
  grade.material.toneMapped=false;composer.addPass(grade);
  let focusTarget=null,focus=3,aperture=0,low=false;
  function resize(){composer.setPixelRatio(renderer.getPixelRatio());composer.setSize(innerWidth,innerHeight);gtao.setSize(innerWidth*renderer.getPixelRatio(),innerHeight*renderer.getPixelRatio());grade.uniforms.aspect.value=innerWidth/innerHeight;}
  resize();
  return {
    render(t,dt=.016){
      grade.uniforms.time.value=t||0;
      // Focus pulls ease in and out rather than snapping.
      const goal=focusTarget&&!low?focusTarget.strength:0;aperture+=(goal-aperture)*(1-Math.exp(-4*dt));
      if(focusTarget)focus+=(focusTarget.distance-focus)*(1-Math.exp(-6*dt));
      bokeh.enabled=aperture>.0002;bokeh.uniforms.aperture.value=aperture;bokeh.uniforms.focus.value=focus;
      grade.uniforms.pulse.value*=Math.exp(-9*dt);if(grade.uniforms.pulse.value<.01)grade.uniforms.pulse.value=0;
      composer.render(dt);
    },
    // distance in metres from the camera; strength ~ .002 (subtle) to .008 (portrait).
    focus(distance,strength=.004){focusTarget=distance?{distance,strength}:null;},
    pulse(v){grade.uniforms.pulse.value=Math.max(grade.uniforms.pulse.value,v*(low?0:1));},
    desaturate(v){grade.uniforms.desat.value=v;},
    resize,
    quality(isLow){low=isLow;gtao.enabled=!low;bloom.enabled=true;bloom.strength=low?.4:.55;grade.uniforms.fx.value=low?0:1;for(const rt of [composer.renderTarget1,composer.renderTarget2]){rt.samples=low?0:4;rt.dispose();}},
    dispose(){composer.dispose();bloom.dispose();gtao.dispose();bokeh.dispose();grade.material.dispose();}
  };
}

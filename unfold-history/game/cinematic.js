import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

// Dark-fantasy film grade: crushed ink blacks, teal shadows, amber highlights,
// lens falloff, slight chromatic fringe and animated grain.
export function createCinematicRenderer(renderer, scene, camera) {
  const composer=new EffectComposer(renderer);
  composer.renderTarget1.samples=4;composer.renderTarget2.samples=4;
  composer.addPass(new RenderPass(scene,camera));
  // This is Three.js's bloom implementation, not an Unreal Engine dependency.
  const bloom=new UnrealBloomPass(new THREE.Vector2(innerWidth,innerHeight),.55,.75,.82);
  composer.addPass(bloom);composer.addPass(new OutputPass());
  const grade=new ShaderPass({uniforms:{tDiffuse:{value:null},time:{value:0},aspect:{value:innerWidth/innerHeight},fx:{value:1}},
    vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform sampler2D tDiffuse;uniform float time,aspect,fx;varying vec2 vUv;
      float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
      void main(){
        vec2 d=vUv-.5;float r=length(d*vec2(1.,.85))*1.6;
        vec2 ca=d*.0035*fx*smoothstep(.15,.75,r);
        vec3 c=vec3(texture2D(tDiffuse,vUv+ca).r,texture2D(tDiffuse,vUv).g,texture2D(tDiffuse,vUv-ca).b);
        float l=dot(c,vec3(.2126,.7152,.0722));
        // Desaturate, more so in the shadows, keep fire saturated.
        c=mix(vec3(l),c,mix(.55,.95,smoothstep(.15,.75,l)));
        // Split toning: cold jade shadows, burnished-gold highlights.
        vec3 shadowTint=vec3(.86,1.0,1.06),highTint=vec3(1.08,.98,.84);
        c*=mix(shadowTint,highTint,smoothstep(.05,.6,l));
        // Filmic S-curve with a lifted, inky toe.
        c=clamp(c,0.,1.);c=c*c*(3.-2.*c)*.55+c*.45;c=pow(c,vec3(1.08));c=c*.965+vec3(.008,.010,.012);
        float vig=1.-.62*smoothstep(.35,1.05,r);c*=vig;
        float g=h(vUv*vec2(1731.,977.)+fract(time*7.31))-.5;c+=g*.035*fx*(1.-l*.6);
        gl_FragColor=vec4(max(c,vec3(0.)),1.);}`});
  grade.material.toneMapped=false;composer.addPass(grade);
  function resize(){composer.setPixelRatio(renderer.getPixelRatio());composer.setSize(innerWidth,innerHeight);grade.uniforms.aspect.value=innerWidth/innerHeight;}
  resize();
  return {render:t=>{grade.uniforms.time.value=t||0;composer.render();},resize,quality(low){bloom.enabled=true;bloom.strength=low?.4:.55;grade.uniforms.fx.value=low?0:1;for(const rt of [composer.renderTarget1,composer.renderTarget2]){rt.samples=low?0:4;rt.dispose();}},dispose(){composer.dispose();bloom.dispose();grade.material.dispose();}};
}

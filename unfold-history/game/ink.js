import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

// A restrained ink-and-wash treatment. The grain is stationary: no boiling noise.
export function createInkRenderer(renderer, scene, camera) {
  const composer = new EffectComposer(renderer);
  composer.renderTarget1.samples=4;
  composer.renderTarget2.samples=4;
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new OutputPass());
  const pass = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, resolution: { value: new THREE.Vector2() } },
    vertexShader: `varying vec2 vUv;
      void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `
      uniform sampler2D tDiffuse;
      uniform vec2 resolution;
      varying vec2 vUv;
      float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
      float luma(vec3 c){return dot(c,vec3(.299,.587,.114));}
      void main(){
        vec2 px=1./resolution;
        float paperGrain=noise(vUv*resolution*.52)*.6+noise(vUv*resolution*.12)*.4;
        float pool=noise(vUv*resolution*.022);
        vec2 warp=vec2(noise(vUv*resolution*.043),noise(vUv*resolution*.043+37.))-.5;
        vec2 uv=clamp(vUv+warp*px*.65,px,1.-px);
        vec3 c=texture2D(tDiffuse,uv).rgb;
        vec3 l=texture2D(tDiffuse,uv-vec2(px.x,0)).rgb;
        vec3 r=texture2D(tDiffuse,uv+vec2(px.x,0)).rgb;
        vec3 u=texture2D(tDiffuse,uv+vec2(0,px.y)).rgb;
        vec3 d=texture2D(tDiffuse,uv-vec2(0,px.y)).rgb;
        float edge=length(vec2(luma(r)-luma(l),luma(u)-luma(d)));
        vec3 wash=mix(c,(c*4.+l+r+u+d)/8.,.35);
        float tone=luma(wash);
        float density=clamp(pow(clamp((.94-tone)/.69,0.,1.),.85)+edge*.62,0.,.96);
        density*=1.+(pool-.5)*.16+(paperGrain-.5)*.07;
        vec3 paper=vec3(.944,.927,.877)+(paperGrain-.5)*.022;
        vec3 pigment=vec3(.075,.122,.105);
        vec3 color=mix(paper,pigment,density);
        // Retain a little mineral green and cinnabar without reviving glossy PBR.
        vec3 chroma=wash-vec3(tone);
        color+=chroma*.29;
        float dryBrush=smoothstep(.64,.91,paperGrain)*density*.055;
        color=mix(color,paper,dryBrush);
        float border=pow(abs(vUv.x-.5)*2.,10.)*.065+pow(abs(vUv.y-.5)*2.,12.)*.035;
        color=mix(color,paper,border);
        gl_FragColor=vec4(color,1.);
      }`
  });
  pass.material.toneMapped = false;
  composer.addPass(pass);
  function resize(){const ratio=renderer.getPixelRatio();composer.setPixelRatio(ratio);composer.setSize(innerWidth,innerHeight);pass.uniforms.resolution.value.set(innerWidth*ratio,innerHeight*ratio);}
  resize();
  return {render:()=>composer.render(),resize,quality(low){for(const target of [composer.renderTarget1,composer.renderTarget2]){target.samples=low?0:4;target.dispose();}},dispose(){composer.dispose();pass.material.dispose();}};
}

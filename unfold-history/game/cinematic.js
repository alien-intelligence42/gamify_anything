import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

export function createCinematicRenderer(renderer, scene, camera) {
  const composer=new EffectComposer(renderer);
  composer.renderTarget1.samples=4;composer.renderTarget2.samples=4;
  composer.addPass(new RenderPass(scene,camera));
  // This is Three.js's bloom implementation, not an Unreal Engine dependency.
  const bloom=new UnrealBloomPass(new THREE.Vector2(innerWidth,innerHeight),.22,.45,1.1);
  composer.addPass(bloom);composer.addPass(new OutputPass());
  const grade=new ShaderPass({uniforms:{tDiffuse:{value:null}},
    vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform sampler2D tDiffuse;varying vec2 vUv;
      void main(){vec3 c=texture2D(tDiffuse,vUv).rgb;float l=dot(c,vec3(.2126,.7152,.0722));
        c=mix(vec3(l),c,.83);c*=mix(vec3(.94,1.015,1.07),vec3(1.035,1.,.95),smoothstep(.06,.7,l));
        c=(c-.5)*1.035+.5;float vignette=1.-.18*smoothstep(.25,.8,length((vUv-.5)*vec2(1.,.85)));
        gl_FragColor=vec4(max(c*vignette,vec3(0.)),1.);}`});
  grade.material.toneMapped=false;composer.addPass(grade);
  function resize(){composer.setPixelRatio(renderer.getPixelRatio());composer.setSize(innerWidth,innerHeight);}
  resize();
  return {render:()=>composer.render(),resize,quality(low){bloom.enabled=!low;for(const rt of [composer.renderTarget1,composer.renderTarget2]){rt.samples=low?0:4;rt.dispose();}},dispose(){composer.dispose();bloom.dispose();grade.material.dispose();}};
}

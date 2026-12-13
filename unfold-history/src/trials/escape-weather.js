import * as THREE from 'three';

// Shaders share a small, repeating tile of value noise. Colours here are
// display-referred, just like the backlit displays inside the station.
const noise = `
  uniform sampler2D grain;
  uniform float time, flash;
  float n(vec2 p) { return texture2D(grain, p / 256.).r; }
  float cloud(vec2 p) {
    return n(p)*.54 + n(p*2.1)*.25 + n(p*4.3)*.12 + n(p*8.7)*.06 + n(p*17.5)*.03;
  }
`;
const sky = noise + `
  varying vec3 world;
  void main(){
    vec3 d = normalize(world-cameraPosition);
    vec3 moon = normalize(vec3(1., .185, -.408));
    float r = length(d-moon);
    // A low cloud deck, with higher and slower silver edges behind it.
    vec2 p = d.xz / (.18 + max(d.y, 0.)) * 3.2;
    float cover = cloud(p + vec2(.057,-.021)*time);
    float haze = exp(-max(d.y,0.)*6.);
    float halo = exp(-r*4.5);
    vec3 col = mix(vec3(.045,.133,.215), vec3(.62,.795,.85), haze*.76 + halo*.58);
    float rim = smoothstep(.25,.50,cover);
    col += vec3(.43,.59,.66) * rim * (1.-smoothstep(.39,.58,cover)) * (.28 + halo);
    col = mix(col, vec3(.043,.106,.156), smoothstep(.42,.69,cover) * (.92-.4*haze));
    col += vec3(.67,.84,.91) * (1.-smoothstep(.043,.045,r)) * (1.-smoothstep(.42,.66,cover));
    col += vec3(.41,.62,.69) * exp(-r*14.) * (.95-cover);
    col = mix(vec3(.45,.67,.735), col, smoothstep(-.035,.07,d.y));
    float cape = .066*n(d.xz*13.)+.017*n(d.xz*58.)-.036;
    col = mix(col, vec3(.21,.36,.43), .58*(1.-smoothstep(cape-.006,cape,d.y)));
    gl_FragColor = vec4(col + flash * .42, 1.);
  }
`;
const swell = `
  uniform float time;
  varying vec3 world;
  varying float crest;
  void main() {
    vec3 p = position;
    crest = sin(p.x*.52 + p.y*.27 + time*1.08)*.33 +
            sin(p.y*.98 - time*1.42)*.18 + sin(p.x*1.1 - p.y*.64 + time*2.1)*.12;
    p.z += crest;
    vec4 w = modelMatrix*vec4(p,1.);
    world = w.xyz;
    gl_Position = projectionMatrix*viewMatrix*w;
  }
`;
const water = noise + `
  varying vec3 world;
  varying float crest;
  void main(){
    vec3 eye = normalize(cameraPosition-world);
    float dist = length(cameraPosition-world);
    vec2 uv = world.xz*vec2(1.4,.37);
    vec2 drift = vec2(.72,.19)*time;
    float a = n(uv+drift), b = n(uv*3.4-drift), c = n(uv*9.+drift*3.);
    float chop = .44*a+.33*b+.23*c;
    vec3 slope = normalize(cross(dFdx(world),dFdy(world)));
    vec3 normal = normalize(slope + vec3((chop-.5)*.6,0.,(a-b)*.28));
    float reflection = 1. - abs(dot(eye,normal));
    vec3 col = mix(vec3(.004,.036,.063), vec3(.13,.37,.45), reflection*reflection);
    col *= .53+chop*.76;
    float glitter = smoothstep(.57,.83,chop+.21*crest);
    float surf = 1.-smoothstep(4.,7.,length(vec2(abs(world.x)-22., world.z+6.)));
    float white = smoothstep(.75,.9,chop + crest*.64 + surf*.27);
    float silver = exp(-length(eye.xz-vec2(-.925,.38))*8.);
    vec2 lamp = normalize(cameraPosition.xz - vec2(22., -6.));
    float gold = exp(-length(normalize(eye.xz)-lamp)*17.);
    col += vec3(.41,.86,.91)*(white + silver*(glitter+.072));
    col += vec3(1.,.55,.17)*gold*(glitter*1.96+.091);
    col = mix(col, vec3(.38,.60,.68), smoothstep(18.,92.,dist)*.88);
    gl_FragColor = vec4(col + flash*.21,1.);
  }
`;

export function createWeather({ scene, resources, geometry, mesh, random, high }) {
  const data = Uint8Array.from({ length: 256*256 }, () => random()*256);
  const grain = new THREE.DataTexture(data, 256, 256, THREE.RedFormat);
  grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
  grain.magFilter = grain.minFilter = THREE.LinearFilter;
  grain.needsUpdate = true;
  resources.textures.add(grain);
  const uniforms = { time: { value: 0 }, flash: { value: 0 }, grain: { value: grain } };
  function layer(shape, options, y) {
    const surface = new THREE.ShaderMaterial({ uniforms, ...options });
    resources.materials.add(surface);
    const node = mesh(geometry(shape), surface, scene, [0, y, 0], false);
    node.castShadow = node.receiveShadow = false;
    return node;
  }
  const dome = layer(new THREE.SphereGeometry(136, 32, 20), {
    side: THREE.BackSide, depthWrite: false, fragmentShader: sky,
    vertexShader: 'varying vec3 world; void main(){world = (modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);}',
  }, 0);
  const count = high ? 180 : 108;
  const ocean = new THREE.PlaneGeometry(260, 260, count, count);
  // Denser geometry near the station, spreading out smoothly toward the horizon.
  const grid = ocean.attributes.position;
  const spread = v => v * (.35 + .65 * Math.abs(v) / 130);
  for (let i = 0; i < grid.count; i++) grid.setXY(i, spread(grid.getX(i)), spread(grid.getY(i)));
  layer(ocean, { vertexShader: swell, fragmentShader: water }, -2.8).rotation.x = -Math.PI / 2;
  // The crossing hazard shares the same moving noise as the breakers.
  const sprayMaterial = new THREE.ShaderMaterial({
    uniforms: { ...uniforms, strength: { value:0 } },
    side: THREE.DoubleSide, transparent:true, depthWrite:false,
    vertexShader: 'varying vec2 v; varying float seed; void main(){ v=uv; seed=modelMatrix[1].y*37.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: noise + `
      uniform float strength;
      varying float seed;
      varying vec2 v;
      void main() {
        vec2 uv = v*vec2(4.,6.)-vec2(seed,3.*time);
        float foam = cloud(uv);
        float edges = smoothstep(0.,.27,min(v.x,1.-v.x));
        float alpha = smoothstep(.05,.37,v.y) * smoothstep(.14,.42,foam-v.y+.51);
        gl_FragColor = vec4(mix(vec3(.16,.44,.51), vec3(.89,.98,1.),foam), alpha*edges*strength);
      }
    `,
  });
  resources.materials.add(sprayMaterial);
  function update(time, flash, camera) {
    uniforms.time.value = time;
    uniforms.flash.value = flash;
    dome.position.copy(camera.position);
  }
  return { update, sprayMaterial };
}

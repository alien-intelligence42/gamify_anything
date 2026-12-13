// Three broad washes of colour on the animated surface, with a narrow edge of
// firelight. Keep the scene's real shadowing, material colour and moving lamps.
export function inkCharacter(material, kind) {
  const compile = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + '-ink-' + kind;
  material.onBeforeCompile = function (shader, renderer) {
    compile.call(this, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', /* glsl */`
{
  vec3 N = normalize(normal);
  vec3 V = normalize(vViewPosition);
  // A soft fill on the camera side keeps the face legible on reverse shots.
  float light = dot(N, vec3(0.61,0.66,0.44));
  float edge = clamp(fwidth(light), ${kind === 'skin' ? '0.09' : '0.025'}, 0.16);
  float halfTone = smoothstep(-0.12-edge, -0.12+edge, light);
  float lit = smoothstep(0.53-edge, 0.53+edge, light);
  vec3 shadow = ${kind === 'skin' ? 'vec3(0.44,0.27,0.32)' : 'vec3(0.21,0.34,0.50)'};
  vec3 wash = mix(shadow, vec3(0.88,0.78,0.69), halfTone);
  wash = mix(wash, vec3(1.42,1.17,0.85), lit);
  vec3 pigment = diffuseColor.rgb * wash;
  ${kind === 'eye' ? `
  outgoingLight = diffuseColor.rgb * 0.85 + min(vec3(0.14), totalSpecular);
  ` : `
  // Compress sharp highlights on skin and cloth. Leave small bright glints on lacquer.
  float gloss = ${['metal','armour'].includes(kind) ? '0.82' : '0.20'};
  vec3 localLight = min(outgoingLight, totalDiffuse + vec3(gloss));
  outgoingLight = pigment * ${kind === 'skin' ? '0.74' : '0.64'} + localLight * 0.52;
  float grazing = 1.0 - smoothstep(0.12, 0.36, abs(dot(N,V)));
  float warm = smoothstep(0.14, 0.82, dot(N, vec3(-0.83,0.55,0.0)));
  float cold = smoothstep(0.48, 0.90, dot(N, vec3(0.96,0.28,0.0)));
  outgoingLight += grazing * (warm * vec3(0.54,0.22,0.046) + cold * vec3(0.09,0.19,0.25));
  `}
}
#include <opaque_fragment>`);
  };
  return material;
}

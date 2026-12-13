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
  float edge = clamp(fwidth(light), ${kind === 'skin' ? '0.075' : '0.015'}, 0.13);
  float halfTone = smoothstep(-0.12-edge, -0.12+edge, light);
  float lit = smoothstep(0.53-edge, 0.53+edge, light);
  vec3 shadow = ${kind === 'skin' ? 'vec3(0.46,0.26,0.23)' : 'vec3(0.12,0.17,0.26)'};
  vec3 wash = mix(shadow, vec3(0.71,0.62,0.54), halfTone);
  wash = mix(wash, vec3(1.31,1.11,0.91), lit);
  vec3 pigment = diffuseColor.rgb * wash;
  ${kind === 'eye' ? `
  outgoingLight = diffuseColor.rgb * 0.85 + min(vec3(0.14), totalSpecular);
  ` : `
  // Compress sharp highlights on skin and cloth. Leave small bright glints on lacquer.
  float gloss = ${['metal','armour'].includes(kind) ? '0.29' : '0.11'};
  vec3 localLight = min(outgoingLight, totalDiffuse + vec3(gloss));
  // Dry strokes live in the undeformed cloth so they follow folds while walking.
  vec3 p = vCharacterPos;
  float stroke = chrNoise(vec3(p.xz * 95.0, p.y * 12.0 + p.x * 9.0));
  float tooth = chrNoise(p * 185.0);
  float grain = (stroke - 0.5) * 0.48 + (tooth - 0.5) * 0.37;
  outgoingLight = (pigment * ${kind === 'skin' ? '0.91' : '0.77'} + localLight * 0.31)
    * (1.0 + grain * ${kind === 'skin' ? '0.25' : '1.0'});
  float grazing = abs(dot(N,V));
  float brush = (1.0-smoothstep(0.08,0.21,grazing - 0.14*grain)) * smoothstep(0.28,0.59,tooth);
  float warm = smoothstep(0.45, 0.89, dot(N, vec3(-0.71,0.69,0.0)));
  float cold = smoothstep(0.56, 0.96, dot(N, vec3(0.89,0.46,0.0)));
  outgoingLight += brush * (warm * vec3(1.14,0.54,0.14) + cold * vec3(0.22,0.30,0.34));
  `}
}
#include <opaque_fragment>`);
  };
  return material;
}

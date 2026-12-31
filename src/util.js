// Small math helpers + a material shader-patching utility.

export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const easeOutCubic = (x) => 1 - Math.pow(1 - x, 3);
export const easeInOutCubic = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
export const easeOutBack = (x) => {
  const c1 = 1.70158, c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};

/**
 * Inject GLSL into a built-in three.js material.
 * `key` must be unique per patch so three's program cache never mixes shaders.
 */
export function patchMaterial(material, key, uniforms, o = {}) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    if (o.vertexHead) shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\n' + o.vertexHead);
    if (o.vertexBody) shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + o.vertexBody);
    if (o.fragmentHead) shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\n' + o.fragmentHead);
    for (const [anchor, code] of o.fragment || []) {
      shader.fragmentShader = shader.fragmentShader.replace(anchor, anchor + '\n' + code);
    }
  };
  material.customProgramCacheKey = () => key;
  return material;
}

// Per-instance "grow in" — each instance scales from 0 to 1 starting at aGrow.
export const GROW_HEAD = /* glsl */ `
attribute float aGrow;
uniform float uTime;
uniform float uGrowDur;
`;
export const GROW_BODY = /* glsl */ `
float gp_ = clamp((uTime - aGrow) / uGrowDur, 0.0, 1.0);
gp_ = gp_ * gp_ * (3.0 - 2.0 * gp_);
transformed *= gp_;
`;

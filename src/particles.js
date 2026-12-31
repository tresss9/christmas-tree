// GPU particle systems: falling snow, golden sparkles, glitter bursts, ground glints.
// All motion is computed in the vertex shader from time -> zero per-frame CPU cost.
import * as THREE from 'three';
import { TREE, STAR_Y } from './config.js';
import { profileR } from './tree.js';

const SOFT_DISC = /* glsl */ `
  float d = length(gl_PointCoord - 0.5) * 2.0;
  if (d > 1.0) discard;
`;
const STAR_SHAPE = /* glsl */ `
  vec2 p = gl_PointCoord - 0.5;
  float core = exp(-dot(p, p) * 90.0);
  float cross = exp(-abs(p.x) * 46.0) * exp(-abs(p.y) * 5.5) + exp(-abs(p.y) * 46.0) * exp(-abs(p.x) * 5.5);
  float shape = core + cross * 0.55 + exp(-dot(p, p) * 18.0) * 0.25;
`;

function points(geo, mat) {
  const p = new THREE.Points(geo, mat);
  p.frustumCulled = false;
  return p;
}

// ------------------------------------------------------------------ SNOW
export function createSnow(count, rnd, U) {
  const seed = new Float32Array(count * 4), params = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    seed.set([rnd() * 2 - 1, rnd(), rnd() * 2 - 1, 0.35 + rnd() * 0.6], i * 4);
    const big = rnd() < 0.05;
    params.set([big ? 0.08 + rnd() * 0.05 : 0.018 + rnd() * 0.035, rnd() * 100, 0.4 + rnd() * 1.2, rnd()], i * 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
  g.setAttribute('aParams', new THREE.BufferAttribute(params, 4));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: U.uTime, uScale: U.uScale, uAmount: U.uSnowFall },
    vertexShader: /* glsl */ `
      attribute vec4 aSeed; attribute vec4 aParams;
      uniform float uTime, uScale, uAmount;
      varying float vAlpha;
      const vec3 BOX = vec3(13.0, 16.0, 13.0);
      void main() {
        float t = uTime;
        float y = mod(aSeed.y * BOX.y - aSeed.w * t, BOX.y) - 1.0;
        float sway = aParams.z;
        float x = aSeed.x * BOX.x + sin(t * 0.55 * sway + aParams.y) * 0.35 * sway + t * 0.12;
        float z = aSeed.z * BOX.z + cos(t * 0.43 * sway + aParams.y * 1.3) * 0.3 * sway;
        x = mod(x + BOX.x, 2.0 * BOX.x) - BOX.x;
        vec4 mv = modelViewMatrix * vec4(x, y, z, 1.0);
        gl_PointSize = aParams.x * uScale / -mv.z;
        gl_Position = projectionMatrix * mv;
        float vis = smoothstep(aParams.w, aParams.w + 0.08, uAmount * 1.08);
        vAlpha = vis * smoothstep(-1.0, 0.2, y) * smoothstep(0.6, 3.0, -mv.z) * (1.0 - smoothstep(26.0, 40.0, -mv.z));
      }`,
    fragmentShader: /* glsl */ `
      varying float vAlpha;
      void main() {
        ${SOFT_DISC}
        float a = pow(1.0 - d, 1.6);
        gl_FragColor = vec4(vec3(0.78, 0.83, 0.92), a * vAlpha * 0.75);
      }`,
    transparent: true, depthWrite: false,
  });
  return points(g, mat);
}

// ------------------------------------------------------------------ GOLD SPARKLES
export function createSparkles(count, rnd, U) {
  const base = new Float32Array(count * 3), params = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    let r, y;
    if (i < count * 0.12) { // cluster around the star
      y = STAR_Y + (rnd() - 0.4) * 1.4;
      r = 0.25 + rnd() * 0.9;
    } else {
      y = 0.2 + rnd() * (TREE.H + 0.3);
      r = profileR(y) * (0.92 + rnd() * 0.45) + 0.15 + rnd() * 0.4;
    }
    base.set([r, y, rnd() * Math.PI * 2], i * 3);
    params.set([(0.04 + rnd() * 0.1) * (rnd() < 0.5 ? 1 : -1), rnd() * 100, 0.06 + rnd() * 0.1, 0.6 + rnd() * 2.2], i * 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  g.setAttribute('aBase', new THREE.BufferAttribute(base, 3));
  g.setAttribute('aParams', new THREE.BufferAttribute(params, 4));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: U.uTime, uScale: U.uScale, uAmount: U.uSparkle },
    vertexShader: /* glsl */ `
      attribute vec3 aBase; attribute vec4 aParams;
      uniform float uTime, uScale, uAmount;
      varying float vAlpha; varying float vHue;
      void main() {
        float th = aBase.z + uTime * aParams.x;
        float y = aBase.y + sin(uTime * 0.35 + aParams.y) * 0.18;
        vec3 p = vec3(cos(th) * aBase.x, y, sin(th) * aBase.x);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float tw = pow(max(0.0, sin(uTime * aParams.w + aParams.y)), 6.0);
        gl_PointSize = aParams.z * uScale / -mv.z * (0.55 + 0.9 * tw);
        gl_Position = projectionMatrix * mv;
        vAlpha = uAmount * (0.12 + 0.88 * tw);
        vHue = fract(aParams.y);
      }`,
    fragmentShader: /* glsl */ `
      varying float vAlpha; varying float vHue;
      void main() {
        ${STAR_SHAPE}
        vec3 col = mix(vec3(1.0, 0.72, 0.3), vec3(1.0, 0.92, 0.7), vHue) * 2.2;
        gl_FragColor = vec4(col, shape * vAlpha);
      }`,
    blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
  });
  return points(g, mat);
}

// ------------------------------------------------------------------ GLITTER BURSTS
export class GlitterBursts {
  constructor(rnd, U, slots = 10, per = 80) {
    this.slots = slots;
    this.next = 0;
    const n = slots * per;
    const dir = new Float32Array(n * 3), params = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const v = new THREE.Vector3(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1).normalize();
      dir.set([v.x, v.y * 0.8 + 0.25, v.z], i * 3);
      params.set([Math.floor(i / per), 0.4 + rnd() * 1.1, 1.0 + rnd() * 1.4, rnd() * 100], i * 4);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('aDir', new THREE.BufferAttribute(dir, 3));
    g.setAttribute('aParams', new THREE.BufferAttribute(params, 4));
    this.uniforms = {
      uTime: U.uTime, uScale: U.uScale,
      uOrigins: { value: Array.from({ length: slots }, () => new THREE.Vector3()) },
      uStarts: { value: new Array(slots).fill(-100) },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: /* glsl */ `
        attribute vec3 aDir; attribute vec4 aParams;
        uniform float uTime, uScale;
        uniform vec3 uOrigins[${slots}];
        uniform float uStarts[${slots}];
        varying float vAlpha; varying float vHue;
        void main() {
          int k = int(aParams.x);
          float age = uTime - uStarts[k];
          float life = aParams.z;
          if (age < 0.0 || age > life) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return; }
          float sp = aParams.y;
          vec3 p = uOrigins[k] + aDir * sp * (1.0 - exp(-age * 2.8)) / 2.8 * 1.6 + vec3(0.0, -0.18 * age * age, 0.0);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float tw = 0.5 + 0.5 * sin(age * 22.0 + aParams.w);
          gl_PointSize = 0.08 * uScale / -mv.z * (0.6 + 0.8 * tw);
          gl_Position = projectionMatrix * mv;
          vAlpha = (1.0 - age / life) * smoothstep(0.0, 0.08, age) * (0.4 + 0.6 * tw);
          vHue = fract(aParams.w * 3.7);
        }`,
      fragmentShader: /* glsl */ `
        varying float vAlpha; varying float vHue;
        void main() {
          ${STAR_SHAPE}
          vec3 col = vHue < 0.7 ? vec3(1.0, 0.78, 0.35) : vec3(0.95, 0.95, 1.0);
          gl_FragColor = vec4(col * 2.4, shape * vAlpha);
        }`,
      blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
    });
    this.points = points(g, mat);
  }
  trigger(origin, t) {
    this.uniforms.uOrigins.value[this.next].copy(origin);
    this.uniforms.uStarts.value[this.next] = t;
    this.next = (this.next + 1) % this.slots;
  }
  reset() { this.uniforms.uStarts.value.fill(-100); }
}

// ------------------------------------------------------------------ GROUND GLINTS
export function createGroundGlints(count, rnd, U) {
  const pos = new Float32Array(count * 3), params = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    const r = 0.6 + Math.pow(rnd(), 0.7) * 11, a = rnd() * Math.PI * 2;
    pos.set([Math.cos(a) * r, 0.015, Math.sin(a) * r], i * 3);
    params.set([0.5 + rnd() * 2.5, rnd() * 100], i * 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aParams', new THREE.BufferAttribute(params, 2));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: U.uTime, uScale: U.uScale, uAmount: U.uAmb },
    vertexShader: /* glsl */ `
      attribute vec2 aParams; uniform float uTime, uScale, uAmount; varying float vA;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float tw = pow(max(0.0, sin(uTime * aParams.x + aParams.y)), 30.0);
        gl_PointSize = 0.045 * uScale / -mv.z;
        gl_Position = projectionMatrix * mv;
        vA = tw * uAmount;
      }`,
    fragmentShader: /* glsl */ `
      varying float vA;
      void main() {
        ${STAR_SHAPE}
        gl_FragColor = vec4(vec3(0.85, 0.9, 1.0) * 1.6, shape * vA);
      }`,
    blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
  });
  return points(g, mat);
}

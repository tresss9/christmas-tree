// Night sky backdrop, distant bokeh, and a custom reflection environment.
import * as THREE from 'three';
import { LIGHT_COLORS } from './config.js';

export function createSky(U) {
  // the real night-sky photo is wrapped around the dome (mirrored sideways so there is no seam)
  const skyTex = new THREE.TextureLoader().load('sky.jpg');
  skyTex.colorSpace = THREE.SRGBColorSpace; skyTex.wrapS = THREE.MirroredRepeatWrapping; skyTex.anisotropy = 4;
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: U.uTime, uFade: U.uAmb, uMap: { value: skyTex } },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vDir;
      uniform float uTime, uFade; uniform sampler2D uMap;
      float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 top = vec3(0.008, 0.013, 0.034);
        vec3 mid = vec3(0.0030, 0.0040, 0.0080);
        vec3 bot = mid;
        vec3 c = mix(mid, top, smoothstep(0.0, 0.8, h));
        c = mix(c, bot, smoothstep(0.0, -0.25, h));
        // faint warm haze near the horizon
        c += vec3(0.004, 0.0025, 0.001) * exp(-abs(h) * 6.0);
        // stars
        vec3 p = d * 260.0;
        vec3 cell = floor(p);
        float r = hash(cell);
        if (r > 0.996 && h > 0.06) {
          float s = smoothstep(0.22, 0.0, length(fract(p) - 0.5));
          float tw = 0.6 + 0.4 * sin(uTime * (1.0 + r * 3.0) + r * 80.0);
          c += vec3(0.75, 0.82, 1.0) * s * tw * 0.55 * smoothstep(0.06, 0.3, h);
        }
        vec2 suv = vec2(atan(d.x, d.z) / 6.2831853 * 1.6, clamp(0.20 + max(h, 0.0) * 0.95, 0.0, 1.0));
        vec3 photo = texture2D(uMap, suv).rgb * 1.25;
        c = max(c * 0.3, photo) + c * 0.5;
        gl_FragColor = vec4(c * (0.35 + 0.65 * uFade), 1.0);
      }`,
    side: THREE.BackSide, depthWrite: false, fog: false,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(90, 48, 24), mat);
  m.renderOrder = -10;
  m.frustumCulled = false;
  return m;
}

export function createBokeh(glowTex, rnd) {
  const group = new THREE.Group();
  const cols = ['#ffb347', '#ff8a3d', '#ffd27a', '#ff4d5e', '#6f8cff', '#ffe0a8'];
  const items = [];
  for (let i = 0; i < 46; i++) {
    const a = rnd() * Math.PI * 2, r = 30 + rnd() * 18;
    const m = new THREE.SpriteMaterial({
      map: glowTex, color: cols[i % cols.length], blending: THREE.AdditiveBlending,
      transparent: true, depthWrite: false, fog: false, opacity: 0,
    });
    const s = new THREE.Sprite(m);
    s.position.set(Math.cos(a) * r, -1 + rnd() * 14, Math.sin(a) * r);
    s.scale.setScalar(2 + rnd() * 4);
    group.add(s);
    items.push({ m, base: 0.05 + rnd() * 0.12, ph: rnd() * 10 });
  }
  return {
    group,
    update(t, k) {
      for (const it of items) it.m.opacity = k * it.base * (0.7 + 0.3 * Math.sin(t * 0.4 + it.ph));
    },
  };
}

/** Dark studio with coloured light dots so metal ornaments reflect something festive. */
export function createEnvironment(renderer, rnd) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const s = new THREE.Scene();
  s.background = new THREE.Color(0x030409);
  const geos = [], mats = [];
  const add = (geo, color, k, pos) => {
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide });
    const m = new THREE.Mesh(geo, mat);
    m.position.copy(pos);
    m.lookAt(0, 0, 0);
    s.add(m); geos.push(geo); mats.push(mat);
  };
  add(new THREE.PlaneGeometry(6, 4), '#ffd3a0', 3.2, new THREE.Vector3(6, 8, 8));       // warm key
  add(new THREE.PlaneGeometry(5, 6), '#6f86ff', 1.0, new THREE.Vector3(-10, 5, -2));    // cool fill
  add(new THREE.PlaneGeometry(14, 3), '#ffa84a', 0.9, new THREE.Vector3(0, -6, 0));     // golden floor bounce
  add(new THREE.PlaneGeometry(3, 8), '#9fb4ff', 0.7, new THREE.Vector3(2, 6, -10));     // rim
  const dot = new THREE.SphereGeometry(0.28, 12, 8);
  for (let i = 0; i < 70; i++) {
    const v = new THREE.Vector3(rnd() * 2 - 1, rnd() * 1.6 - 0.5, rnd() * 2 - 1).normalize().multiplyScalar(6 + rnd() * 3);
    add(dot, LIGHT_COLORS[i % LIGHT_COLORS.length], 5 + rnd() * 5, v);
  }
  const rt = pmrem.fromScene(s, 0.035);
  new Set(geos).forEach((g) => g.dispose());
  mats.forEach((m) => m.dispose());
  pmrem.dispose();
  return rt;
}

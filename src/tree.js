// Procedural evergreen: trunk, whorls of drooping branches, side twigs,
// tertiary twigs and >100k individual instanced needles.
import * as THREE from 'three';
import { TREE, T } from './config.js';
import { mulberry32, clamp, lerp, smoothstep, patchMaterial, GROW_HEAD, GROW_BODY } from './util.js';

export function profileR(y) {
  const h = (y - TREE.BASE) / (TREE.H - TREE.BASE);
  if (h <= 0) return TREE.RMAX;
  if (h >= 1) return 0;
  return TREE.RMAX * Math.pow(1 - h, 0.93) * (1 + 0.2 * h * (1 - h));
}

export const trunkR = (y) => lerp(0.16, 0.025, clamp(y / TREE.H));
const GROW_TOP = TREE.H + 0.2;
export const growthStartAt = (y) => T.GROW0 + T.GROW_DUR * Math.pow(clamp(y / GROW_TOP), 1.05);
export const tipHeight = (t) => GROW_TOP * Math.pow(clamp((t - T.GROW0) / T.GROW_DUR), 1 / 1.05);

// ---------------------------------------------------------------- storage
function makeStore(cap) {
  return {
    cap, n: 0,
    mat: new Float32Array(cap * 16),
    col: new Float32Array(cap * 3),
    grow: new Float32Array(cap),
    snow: new Float32Array(cap),
    pos: new Float32Array(cap * 3),
  };
}
function ensure(s) {
  if (s.n < s.cap) return;
  const nc = s.cap * 2;
  for (const k of ['mat', 'col', 'grow', 'snow', 'pos']) {
    const per = s[k].length / s.cap;
    const a = new Float32Array(nc * per);
    a.set(s[k]);
    s[k] = a;
  }
  s.cap = nc;
}

// ---------------------------------------------------------------- generator
export function generateTree(seed = 1225, opts = {}) {
  const rnd = mulberry32(seed);
  const R = (a, b) => a + (b - a) * rnd();

  const needles = makeStore(170000);
  const wood = makeStore(16000);
  const snowSpots = [];

  const Y = new THREE.Vector3(0, 1, 0);
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
  const tu = new THREE.Vector3(), tv = new THREE.Vector3(), nd = new THREE.Vector3();
  const col = new THREE.Color();
  const NS = opts.spacing ?? 0.018; // needle spacing along a twig (lower = denser)
  const NW = Math.sqrt(NS / 0.0152);  // widen needles a little when sparser

  function pushWood(A, dir, len, rad, grow) {
    ensure(wood);
    const i = wood.n++;
    _q.setFromUnitVectors(Y, dir);
    _s.set(rad, len, rad);
    _m.compose(A, _q, _s).toArray(wood.mat, i * 16);
    col.setHSL(0.065 + R(-0.01, 0.01), 0.38, R(0.12, 0.2));
    wood.col[i * 3] = col.r; wood.col[i * 3 + 1] = col.g; wood.col[i * 3 + 2] = col.b;
    wood.grow[i] = grow;
  }

  function needleSpray(A, dir, len, t0, tDur, o) {
    const n = Math.max(2, Math.floor(len / NS));
    tu.copy(Y).addScaledVector(dir, -Y.dot(dir));
    if (tu.lengthSq() < 1e-4) tu.set(1, 0, 0).addScaledVector(dir, -dir.x);
    tu.normalize();
    tv.crossVectors(dir, tu).normalize();
    for (let i = 0; i < n; i++) {
      const q = (i + rnd()) / n;
      _p.copy(A).addScaledVector(dir, len * q);
      const phi = o.full ? rnd() * Math.PI * 2 : R(-2.05, 2.05);
      const alpha = R(0.68, 1.15);
      const cp = Math.cos(phi), sp = Math.sin(phi), sa = Math.sin(alpha);
      nd.copy(dir).multiplyScalar(Math.cos(alpha)).addScaledVector(tu, cp * sa).addScaledVector(tv, sp * sa).normalize();
      const tip = q > 0.78 ? 1 - (q - 0.78) * 1.6 : 1;
      const nl = o.nLen * tip * R(0.82, 1.15);
      const w = R(0.0105, 0.015) * NW;

      ensure(needles);
      const k = needles.n++;
      _q.setFromUnitVectors(Y, nd);
      _s.set(w, nl, w);
      _m.compose(_p, _q, _s).toArray(needles.mat, k * 16);
      needles.pos[k * 3] = _p.x; needles.pos[k * 3 + 1] = _p.y; needles.pos[k * 3 + 2] = _p.z;

      // colour: darker inside the crown (fake AO), paler fresh growth at tips
      const rr = Math.hypot(_p.x, _p.z) / Math.max(profileR(_p.y), 0.3);
      let ao = 0.2 + 0.8 * smoothstep(0.08, 0.98, rr);
      if (nd.y < -0.15) ao *= 0.72;
      const fresh = o.tipFresh && q > 0.7 ? (q - 0.7) / 0.3 : 0;
      col.setHSL(o.hue - fresh * 0.035 + R(-0.012, 0.012), o.sat + fresh * 0.1, o.light + fresh * 0.08 + R(-0.02, 0.02));
      needles.col[k * 3] = col.r * ao; needles.col[k * 3 + 1] = col.g * ao; needles.col[k * 3 + 2] = col.b * ao;

      needles.grow[k] = t0 + q * tDur + R(0, 0.12);
      needles.snow[k] = o.snowy && cp > 0.25 && nd.y > -0.05 && rr > 0.5 ? R(0.55, 1.0) * smoothstep(-0.05, 0.45, nd.y) : 0;
    }
  }

  function twig(P, d, len, t0, depth, base) {
    const dur = 0.35 + len * 1.2;
    pushWood(P, d, len, depth === 1 ? 0.0065 : 0.004, t0);
    needleSpray(P, d, len, t0, dur, base);
    if (depth === 1 && len > 0.26) {
      const m = 2 + (rnd() < 0.5 ? 1 : 0);
      for (let j = 0; j < m; j++) {
        const q = 0.22 + (0.55 * (j + rnd() * 0.6)) / m;
        const side = j % 2 ? 1 : -1;
        const sd = d.clone().applyAxisAngle(Y, side * R(0.7, 1.0));
        sd.y += R(0, 0.1);
        sd.normalize();
        const sp = P.clone().addScaledVector(d, len * q);
        twig(sp, sd, len * R(0.3, 0.42), t0 + q * dur, 2, base);
      }
    }
  }

  function branch(y0, theta, L, h, main) {
    const r0 = trunkR(y0) * 0.8;
    const P = new THREE.Vector3(Math.cos(theta) * r0, y0, Math.sin(theta) * r0);
    const pitch = lerp(-0.08, 0.62, Math.pow(h, 1.3)) + R(-0.1, 0.1);
    const dir = new THREE.Vector3(Math.cos(theta) * Math.cos(pitch), Math.sin(pitch), Math.sin(theta) * Math.cos(pitch));
    const lateral = new THREE.Vector3(-Math.sin(theta), 0, Math.cos(theta));
    const segs = L > 1.2 ? 6 : L > 0.5 ? 4 : 3;
    const segLen = L / segs;
    const tb = growthStartAt(y0) + R(0, 0.25);
    const bd = 0.9 + 1.5 * (L / TREE.RMAX);
    const base = {
      nLen: lerp(0.098, 0.076, h) * (main ? 1 : 0.92),
      hue: R(0.30, 0.36), sat: R(0.45, 0.65), light: R(0.095, 0.155),
      snowy: rnd() < 0.55, tipFresh: true,
    };
    const mainNeedles = { ...base, nLen: base.nLen * 1.05 };
    const droop = -0.11 * (1 - h) * Math.min(1, L / 1.6);
    let side = rnd() < 0.5 ? 1 : -1;

    for (let s = 0; s < segs; s++) {
      const f = s / segs;
      dir.y += droop * (f < 0.7 ? 1 : -0.6) + (f > 0.6 ? 0.09 : 0);
      dir.addScaledVector(lateral, R(-0.07, 0.07)).normalize();
      const tS = tb + f * bd;
      pushWood(P, dir, segLen * 1.02, (0.01 + 0.022 * Math.sqrt(L / TREE.RMAX)) * (1 - f * 0.7), tS);
      needleSpray(P, dir, segLen, tS, bd / segs, mainNeedles);

      const nt = Math.max(1, Math.round(segLen / 0.1));
      for (let j = 0; j < nt; j++) {
        const q = (j + R(0.2, 0.8)) / nt;
        const sB = f + q / segs;
        if (sB < 0.1) continue;
        side = -side;
        const td = dir.clone().applyAxisAngle(Y, side * R(0.75, 1.1));
        td.y += R(-0.02, 0.14);
        td.normalize();
        const tl = clamp(L * 0.33 * (1 - 0.8 * sB), 0.07, 0.62) * R(0.8, 1.15);
        const tp = P.clone().addScaledVector(dir, segLen * q);
        twig(tp, td, tl, tb + sB * bd, 1, base);
      }
      P.addScaledVector(dir, segLen);
      if (main && f > 0.4 && rnd() < 0.45) snowSpots.push({ p: P.clone(), d: dir.clone(), r: rnd() });
    }
  }

  // whorls + internodal branches, bottom to top
  let y = TREE.BASE + 0.06;
  let wi = 0;
  while (y < TREE.H - 0.42) {
    const h = (y - TREE.BASE) / (TREE.H - TREE.BASE);
    const Rp = profileR(y);
    const n = Math.round(5 + 7 * Math.pow(Rp / TREE.RMAX, 0.8) + rnd() * 2);
    const off = wi * 2.39996 + rnd();
    const step = R(0.19, 0.25) * (1 - 0.28 * h);
    for (let k = 0; k < n; k++) {
      const th = off + (k * Math.PI * 2) / n + R(-0.18, 0.18);
      const yy = y + R(-0.03, 0.03);
      branch(yy, th, (profileR(yy) - trunkR(yy)) * R(0.86, 1.06), h, true);
    }
    const yi = y + step * 0.5;
    const ni = Math.round(n * 0.6);
    for (let k = 0; k < ni; k++) {
      const th = off + 0.4 + (k * Math.PI * 2) / ni + R(-0.3, 0.3);
      branch(yi, th, (profileR(yi) - trunkR(yi)) * R(0.5, 0.78), (yi - TREE.BASE) / (TREE.H - TREE.BASE), false);
    }
    y += step;
    wi++;
  }

  // leader shoot + a few short top sprigs
  const leaderBase = new THREE.Vector3(0, TREE.H - 0.5, 0);
  const lt = growthStartAt(TREE.H - 0.5);
  pushWood(leaderBase, Y, 0.72, 0.02, lt);
  needleSpray(leaderBase, Y.clone(), 0.68, lt, 0.9, { nLen: 0.07, hue: 0.31, sat: 0.5, light: 0.17, full: true, tipFresh: true });
  for (let k = 0; k < 5; k++) {
    const th = (k / 5) * Math.PI * 2 + rnd();
    const d = new THREE.Vector3(Math.cos(th) * 0.55, 0.83, Math.sin(th) * 0.55).normalize();
    const p = new THREE.Vector3(0, TREE.H - 0.38 + R(0, 0.1), 0);
    twig(p, d, R(0.18, 0.26), growthStartAt(p.y), 1, { nLen: 0.068, hue: 0.31, sat: 0.5, light: 0.16, tipFresh: true });
  }

  // ------------------------------------------------ outer-surface lookup
  const NY = 60, NT = 72, YMAX = TREE.H + 0.4;
  const grid = new Float32Array(NY * NT);
  for (let k = 0; k < needles.n; k++) {
    const x = needles.pos[k * 3], yy = needles.pos[k * 3 + 1], z = needles.pos[k * 3 + 2];
    const iy = Math.floor((yy / YMAX) * NY);
    if (iy < 0 || iy >= NY) continue;
    let th = Math.atan2(z, x);
    if (th < 0) th += Math.PI * 2;
    const it = Math.floor((th / (Math.PI * 2)) * NT) % NT;
    const r = Math.hypot(x, z);
    if (r > grid[iy * NT + it]) grid[iy * NT + it] = r;
  }
  for (let iy = 0; iy < NY; iy++) for (let it = 0; it < NT; it++) {
    if (grid[iy * NT + it] === 0) grid[iy * NT + it] = profileR(((iy + 0.5) / NY) * YMAX) * 0.8;
  }
  for (let pass = 0; pass < 2; pass++) {
    const g2 = new Float32Array(grid.length);
    for (let iy = 0; iy < NY; iy++) for (let it = 0; it < NT; it++) {
      const at = (a, b) => grid[clamp(a, 0, NY - 1) * NT + ((b + NT) % NT)];
      g2[iy * NT + it] = 0.5 * at(iy, it) + 0.125 * (at(iy - 1, it) + at(iy + 1, it) + at(iy, it - 1) + at(iy, it + 1));
    }
    grid.set(g2);
  }
  function surfaceR(yy, th) {
    const fy = clamp((yy / YMAX) * NY - 0.5, 0, NY - 1.001);
    let ft = ((((th / (Math.PI * 2)) % 1) + 1) % 1) * NT - 0.5;
    if (ft < 0) ft += NT;
    const y0 = Math.floor(fy), t0 = Math.floor(ft) % NT, t1 = (t0 + 1) % NT;
    const ay = fy - y0, at = ft - Math.floor(ft);
    const y1 = Math.min(NY - 1, y0 + 1);
    const a = grid[y0 * NT + t0] * (1 - at) + grid[y0 * NT + t1] * at;
    const b = grid[y1 * NT + t0] * (1 - at) + grid[y1 * NT + t1] * at;
    return a * (1 - ay) + b * ay;
  }

  return { needles, wood, snowSpots, surfaceR };
}

// ---------------------------------------------------------------- meshes
function needleGeometry() {
  const base = [0, 1, 2].map((i) => {
    const a = (i * Math.PI * 2) / 3;
    return new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
  });
  const apex = new THREE.Vector3(0, 1, 0);
  const pos = [], nrm = [];
  const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), n = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < 3; i++) {
    let a = base[i], b = base[(i + 1) % 3];
    n.crossVectors(e1.subVectors(b, a), e2.subVectors(apex, a)).normalize();
    c.copy(a).add(b).multiplyScalar(0.5);
    if (n.dot(c) < 0) { [a, b] = [b, a]; n.negate(); }
    // soften: bend normals outward-ish so thin needles don't look faceted
    for (const v of [a, b, apex]) { pos.push(v.x, v.y, v.z); nrm.push(n.x, n.y + 0.25, n.z); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.normalizeNormals();
  return g;
}

function instanced(geo, mat, store, extra = {}) {
  const n = store.n;
  const mesh = new THREE.InstancedMesh(geo, mat, n);
  mesh.instanceMatrix.array.set(store.mat.subarray(0, n * 16));
  mesh.instanceColor = new THREE.InstancedBufferAttribute(store.col.slice(0, n * 3), 3);
  geo.setAttribute('aGrow', new THREE.InstancedBufferAttribute(store.grow.slice(0, n), 1));
  for (const [k, v] of Object.entries(extra)) geo.setAttribute(k, v);
  return mesh;
}

export function buildTreeMeshes(data, U, bulbTex, bulbLinks, barkTex) {
  const group = new THREE.Group();

  // needles
  const needleMat = new THREE.MeshStandardMaterial({ roughness: 0.62, metalness: 0, envMapIntensity: 0.35 });
  const needleU = { uTime: U.uTime, uGrowDur: { value: 0.8 }, uSnow: U.uSnow, uBulbTex: { value: bulbTex } };
  patchMaterial(needleMat, 'needles', needleU, {
    vertexHead: GROW_HEAD + /* glsl */ `
      attribute float aSnow; attribute vec4 aBulb;
      uniform float uSnow; uniform sampler2D uBulbTex;
      varying float vFresh; varying float vSnow; varying vec3 vBulb;`,
    vertexBody: GROW_BODY + /* glsl */ `
      float age_ = uTime - aGrow;
      vFresh = age_ > 0.0 ? exp(-age_ * 0.9) : 0.0;
      vSnow = aSnow * uSnow;
      vec3 bl_ = vec3(0.0);
      if (aBulb.y > 0.0) bl_ += texelFetch(uBulbTex, ivec2(int(aBulb.x), 0), 0).rgb * aBulb.y;
      if (aBulb.w > 0.0) bl_ += texelFetch(uBulbTex, ivec2(int(aBulb.z), 0), 0).rgb * aBulb.w;
      vBulb = bl_;`,
    fragmentHead: 'varying float vFresh; varying float vSnow; varying vec3 vBulb;',
    fragment: [
      ['#include <color_fragment>', 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.86, 0.94), vSnow);'],
      ['#include <emissivemap_fragment>', 'totalEmissiveRadiance += vFresh * vec3(0.30, 1.0, 0.38) * 0.6 + vBulb * (diffuseColor.rgb * 3.2 + 0.0025);'],
    ],
  });
  const ng = needleGeometry();
  const needles = instanced(ng, needleMat, data.needles, {
    aSnow: new THREE.InstancedBufferAttribute(data.needles.snow.slice(0, data.needles.n), 1),
    aBulb: new THREE.InstancedBufferAttribute(bulbLinks, 4),
  });
  needles.customDepthMaterial = patchMaterial(
    new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), 'needles-depth',
    { uTime: U.uTime, uGrowDur: needleU.uGrowDur }, { vertexHead: GROW_HEAD, vertexBody: GROW_BODY });
  needles.castShadow = true; // self-shadowing is baked into instance colours (AO)
  group.add(needles);

  // branch wood
  const woodGeo = new THREE.CylinderGeometry(0.7, 1, 1, 6, 1, true).translate(0, 0.5, 0);
  const woodMat = patchMaterial(new THREE.MeshStandardMaterial({ roughness: 0.9 }), 'wood',
    { uTime: U.uTime, uGrowDur: { value: 0.7 } }, { vertexHead: GROW_HEAD, vertexBody: GROW_BODY });
  const wood = instanced(woodGeo, woodMat, data.wood);
  wood.customDepthMaterial = patchMaterial(
    new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), 'wood-depth',
    { uTime: U.uTime, uGrowDur: { value: 0.7 } }, { vertexHead: GROW_HEAD, vertexBody: GROW_BODY });
  wood.castShadow = wood.receiveShadow = true;
  group.add(wood);

  // trunk (scaled in Y as the growth front rises)
  const th = TREE.H + 0.1;
  const trunkGeo = new THREE.CylinderGeometry(0.03, 0.17, th, 20, 24).translate(0, th / 2 - 0.05, 0);
  // root flare
  const p = trunkGeo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const yy = p.getY(i);
    const flare = 1 + 0.6 * Math.exp(-Math.max(0, yy + 0.05) * 9);
    p.setX(i, p.getX(i) * flare);
    p.setZ(i, p.getZ(i) * flare);
  }
  trunkGeo.computeVertexNormals();
  barkTex.repeat.set(2, 6);
  const trunk = new THREE.Mesh(trunkGeo, new THREE.MeshStandardMaterial({
    map: barkTex, bumpMap: barkTex, bumpScale: 2.5, color: '#9a7458', roughness: 0.95, envMapIntensity: 0.3,
  }));
  trunk.castShadow = trunk.receiveShadow = true;
  group.add(trunk);

  return {
    group, needles, wood, trunk, count: data.needles.n,
    update(t) {
      const s = clamp(tipHeight(t) / (TREE.H + 0.2));
      trunk.scale.set(lerp(0.3, 1, Math.sqrt(s)), Math.max(s, 0.0001), lerp(0.3, 1, Math.sqrt(s)));
      trunk.visible = s > 0;
    },
  };
}

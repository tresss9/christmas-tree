// Christmas lights, ornaments, bead garland, satin ribbon, bows, gifts, branch snow.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TREE, T, LIGHT_COLORS, ORNAMENT_COLORS } from './config.js';
import { clamp, lerp, smoothstep, easeOutBack, patchMaterial, GROW_HEAD, GROW_BODY } from './util.js';

const TAU = Math.PI * 2;

// ======================================================================= LIGHTS
export class ChristmasLights {
  constructor(surfaceR, rnd, U) {
    const R = (a, b) => a + (b - a) * rnd();
    this.items = [];
    const palette = LIGHT_COLORS.map((c) => new THREE.Color(c));
    this.strandCurves = [];

    // two interleaved spiral strands, evenly spaced along arc length
    const TURNS = 6.5, Y0 = TREE.BASE + 0.3, Y1 = TREE.H - 0.45;
    for (let s = 0; s < 2; s++) {
      const th0 = 0.6 + s * Math.PI;
      const M = 5000, pts = [], cum = [0];
      for (let i = 0; i <= M; i++) {
        const u = i / M;
        const y = lerp(Y0, Y1, u), th = th0 + u * TURNS * TAU;
        const r = surfaceR(y, th) * 0.95;
        pts.push(new THREE.Vector3(Math.cos(th) * r, y, Math.sin(th) * r));
        if (i) cum.push(cum[i - 1] + pts[i].distanceTo(pts[i - 1]));
      }
      const total = cum[M];
      const wirePts = [];
      let lastColor = -1, idx = 0;
      for (let d = 0.08; d < total; d += 0.21 * R(0.9, 1.1)) {
        while (idx < M && cum[idx + 1] < d) idx++;
        const u = idx / M;
        const p = pts[idx].clone();
        const th = Math.atan2(p.z, p.x);
        const jr = R(-0.04, 0.03);
        p.x += Math.cos(th) * jr; p.z += Math.sin(th) * jr; p.y += R(-0.03, 0.03);
        let ci;
        do { ci = Math.floor(rnd() * palette.length); } while (ci === lastColor);
        lastColor = ci;
        this.items.push({
          p, th, u, color: palette[ci], size: 1, strand: true,
          appear: T.LIGHTS + u * T.LIGHTS_DUR,
          ph: rnd() * TAU, f1: R(1.2, 3.2), f2: R(0.4, 1.1), weight: 1,
        });
        wirePts.push(p.clone().multiply(new THREE.Vector3(0.97, 1, 0.97)).add(new THREE.Vector3(0, -0.02, 0)));
      }
      this.strandCurves.push(new THREE.CatmullRomCurve3(wirePts));
    }
    // warm-white fairy lights nested deeper in the foliage for depth
    const warm = new THREE.Color('#ffc98a');
    for (let i = 0; i < 170; i++) {
      const u = Math.pow(rnd(), 0.8);
      const y = lerp(TREE.BASE + 0.25, TREE.H - 0.6, u);
      const th = rnd() * TAU;
      const r = surfaceR(y, th) * R(0.62, 0.9);
      this.items.push({
        p: new THREE.Vector3(Math.cos(th) * r, y, Math.sin(th) * r), th, u, color: warm, size: 0.65, strand: false,
        appear: T.LIGHTS + rnd() * (T.LIGHTS_DUR + 1.5), ph: rnd() * TAU, f1: R(2, 5), f2: R(0.5, 1.5), weight: 0.6,
      });
    }

    const N = (this.count = this.items.length);
    this.group = new THREE.Group();

    // glass bulbs
    const bulbGeo = new THREE.SphereGeometry(1, 12, 10);
    bulbGeo.setAttribute('aGrow', new THREE.InstancedBufferAttribute(new Float32Array(this.items.map((b) => b.appear - 0.15)), 1));
    const bulbMat = patchMaterial(new THREE.MeshBasicMaterial({ color: 0xffffff }), 'bulb',
      { uTime: U.uTime, uGrowDur: { value: 0.3 } }, { vertexHead: GROW_HEAD, vertexBody: GROW_BODY });
    this.bulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, N);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), out = new THREE.Vector3();
    this.items.forEach((b, i) => {
      out.set(Math.cos(b.th), 0.35, Math.sin(b.th)).normalize();
      q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), out);
      m.compose(b.p, q, new THREE.Vector3(0.028, 0.048, 0.028).multiplyScalar(b.size));
      this.bulbs.setMatrixAt(i, m);
    });
    this.bulbs.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3);
    this.bulbs.instanceColor.setUsage(THREE.DynamicDrawUsage);
    this.group.add(this.bulbs);

    // halo glow points
    const gpos = new Float32Array(N * 3), gsize = new Float32Array(N);
    this.items.forEach((b, i) => { b.p.toArray(gpos, i * 3); gsize[i] = 0.42 * b.size; });
    const gg = new THREE.BufferGeometry();
    gg.setAttribute('position', new THREE.BufferAttribute(gpos, 3));
    gg.setAttribute('aSize', new THREE.BufferAttribute(gsize, 1));
    this.glowCol = new THREE.BufferAttribute(new Float32Array(N * 3), 3).setUsage(THREE.DynamicDrawUsage);
    gg.setAttribute('aCol', this.glowCol);
    this.glow = new THREE.Points(gg, new THREE.ShaderMaterial({
      uniforms: { uScale: U.uScale },
      vertexShader: /* glsl */ `
        attribute vec3 aCol; attribute float aSize; uniform float uScale; varying vec3 vCol;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          mv.xyz *= 1.0 - 0.16 / length(mv.xyz);   // pull toward camera so halos aren't swallowed by needles
          gl_PointSize = aSize * uScale / -mv.z;
          gl_Position = projectionMatrix * mv;
          vCol = aCol;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vCol;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          if (d > 1.0) discard;
          float a = exp(-d * d * 6.0) * 0.75 + exp(-d * d * 45.0) * 0.8;
          gl_FragColor = vec4(vCol, a);
        }`,
      blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
    }));
    this.glow.frustumCulled = false;
    this.group.add(this.glow);

    // wires
    const wireMat = new THREE.MeshStandardMaterial({ color: '#0c1a0e', roughness: 0.6 });
    this.wires = this.strandCurves.map((c) => {
      const g = new THREE.TubeGeometry(c, c.points.length * 4, 0.0055, 4, false);
      const mesh = new THREE.Mesh(g, wireMat);
      mesh.userData.idx = g.index.count;
      g.setDrawRange(0, 0);
      this.group.add(mesh);
      return mesh;
    });

    // data texture read by the needle shader (light spill on branches)
    this.texData = new Float32Array(N * 4);
    this.tex = new THREE.DataTexture(this.texData, N, 1, THREE.RGBAFormat, THREE.FloatType);
    this.tex.minFilter = this.tex.magFilter = THREE.NearestFilter;
    this.tex.needsUpdate = true;

    this.on = 0;
  }

  /** For each needle find the two nearest bulbs (weights for light spill). */
  linkNeedles(pos, n, radius = 0.5) {
    const cell = radius, map = new Map();
    const key = (x, y, z) => (x + 64) * 1e6 + (y + 64) * 1e3 + (z + 64);
    this.items.forEach((b, i) => {
      const k = key(Math.floor(b.p.x / cell), Math.floor(b.p.y / cell), Math.floor(b.p.z / cell));
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(i);
    });
    const out = new Float32Array(n * 4);
    for (let j = 0; j < n; j++) {
      const x = pos[j * 3], y = pos[j * 3 + 1], z = pos[j * 3 + 2];
      const cx = Math.floor(x / cell), cy = Math.floor(y / cell), cz = Math.floor(z / cell);
      let b0 = -1, d0 = 1e9, b1 = -1, d1 = 1e9;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
        const list = map.get(key(cx + a, cy + b, cz + c));
        if (!list) continue;
        for (const i of list) {
          const p = this.items[i].p;
          const d = (p.x - x) ** 2 + (p.y - y) ** 2 + (p.z - z) ** 2;
          if (d < d0) { b1 = b0; d1 = d0; b0 = i; d0 = d; } else if (d < d1) { b1 = i; d1 = d; }
        }
      }
      const w = (i, d) => (i < 0 ? 0 : Math.pow(Math.max(0, 1 - Math.sqrt(d) / radius), 2) * this.items[i].weight);
      out[j * 4] = Math.max(b0, 0); out[j * 4 + 1] = w(b0, d0);
      out[j * 4 + 2] = Math.max(b1, 0); out[j * 4 + 3] = w(b1, d1);
    }
    return out;
  }

  update(t) {
    const bc = this.bulbs.instanceColor.array, gc = this.glowCol.array, td = this.texData;
    let on = 0;
    for (let i = 0; i < this.count; i++) {
      const b = this.items[i];
      const age = t - b.appear;
      let I = 0;
      if (age > 0) {
        const ramp = smoothstep(0, 0.35, age) * (1 + 1.6 * Math.exp(-age * 3.5));
        const flicker = 0.76 + 0.14 * Math.sin(t * b.f1 + b.ph) + 0.1 * Math.sin(t * b.f2 * 2.3 + b.ph * 1.7);
        const chase = b.strand ? 0.86 + 0.14 * Math.sin(b.u * 70 - t * 1.4) : 1;
        const tw = Math.sin(t * 0.9 * b.f2 + b.ph * 3) > 0.97 ? 0.35 : 1; // brief independent dips
        I = ramp * flicker * chase * tw;
        on++;
      }
      const c = b.color;
      const k = 0.12 + I * 2.3;
      bc[i * 3] = c.r * k; bc[i * 3 + 1] = c.g * k; bc[i * 3 + 2] = c.b * k;
      const g = I * 0.42 * b.size;
      gc[i * 3] = c.r * g; gc[i * 3 + 1] = c.g * g; gc[i * 3 + 2] = c.b * g;
      td[i * 4] = c.r * I; td[i * 4 + 1] = c.g * I; td[i * 4 + 2] = c.b * I;
    }
    this.on = on / this.count;
    this.bulbs.instanceColor.needsUpdate = true;
    this.glowCol.needsUpdate = true;
    this.tex.needsUpdate = true;
    const rev = clamp((t - T.LIGHTS + 0.3) / T.LIGHTS_DUR);
    for (const w of this.wires) w.geometry.setDrawRange(0, Math.floor((w.userData.idx * rev) / 6) * 6);
  }
}

// ======================================================================= ORNAMENTS
export class Ornaments {
  constructor(surfaceR, rnd, avoid) {
    const R = (a, b) => a + (b - a) * rnd();
    const palette = ORNAMENT_COLORS.map((c) => new THREE.Color(c));
    this.items = [];
    for (let tries = 0; tries < 6000 && this.items.length < 88; tries++) {
      const h = Math.pow(rnd(), 1.25);
      const y = lerp(TREE.BASE + 0.35, TREE.H - 1.0, h);
      const th = rnd() * TAU;
      const r = surfaceR(y, th) * R(0.86, 0.95);
      const p = new THREE.Vector3(Math.cos(th) * r, y, Math.sin(th) * r);
      const rad = lerp(0.18, 0.095, h) * R(0.85, 1.12);
      const minD = lerp(0.62, 0.36, h);
      if (this.items.some((o) => o.attach.distanceTo(p) < minD)) continue;
      if (avoid.some((a) => a.distanceToSquared(p) < 0.016)) continue;
      this.items.push({
        attach: p, rad, th, color: palette[this.items.length % palette.length].clone(),
        kind: rnd() < 0.68 ? 0 : 1,
        appear: T.ORNAMENTS + h * T.ORNAMENTS_DUR * 0.7 + rnd() * T.ORNAMENTS_DUR * 0.3,
        ph: rnd() * TAU, axis: new THREE.Vector3(-Math.sin(th), 0, Math.cos(th)),
      });
    }
    // shuffle colour assignment so neighbours differ
    for (let i = this.items.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [this.items[i].color, this.items[j].color] = [this.items[j].color, this.items[i].color];
    }

    this.group = new THREE.Group();
    const sphere = new THREE.SphereGeometry(1, 40, 28);
    const glossyMat = new THREE.MeshPhysicalMaterial({
      metalness: 1, roughness: 0.1, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 3.6,
    });
    const satinMat = new THREE.MeshPhysicalMaterial({
      metalness: 0.45, roughness: 0.38, sheen: 0.8, sheenRoughness: 0.45, sheenColor: '#ffffff',
      clearcoat: 0.35, envMapIntensity: 1.6,
    });
    this.sets = [0, 1].map((kind) => {
      const list = this.items.filter((o) => o.kind === kind);
      const mesh = new THREE.InstancedMesh(sphere, kind ? satinMat : glossyMat, list.length);
      list.forEach((o, i) => mesh.setColorAt(i, o.color));
      mesh.castShadow = true;
      this.group.add(mesh);
      return { mesh, list };
    });
    const capGeo = mergeGeometries([
      new THREE.CylinderGeometry(0.22, 0.26, 0.24, 16).translate(0, 0.02, 0),
      new THREE.TorusGeometry(0.09, 0.025, 6, 14).translate(0, 0.2, 0),
    ]);
    this.caps = new THREE.InstancedMesh(capGeo, new THREE.MeshStandardMaterial({ color: '#d9b25c', metalness: 1, roughness: 0.3, envMapIntensity: 1.8 }), this.items.length);
    this.group.add(this.caps);
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._v = new THREE.Vector3(); this._s = new THREE.Vector3();
    this.update(0);
  }

  update(t) {
    const { _m, _q, _v, _s } = this;
    let ci = 0;
    for (const { mesh, list } of this.sets) {
      list.forEach((o, i) => {
        const a = clamp((t - o.appear) / 0.75);
        const s = a > 0 ? Math.max(0, easeOutBack(a)) : 0;
        const swing = 0.06 * Math.sin(t * 1.1 + o.ph) + 0.25 * (1 - a) * Math.sin(a * 14) * (a > 0 ? 1 : 0);
        _q.setFromAxisAngle(o.axis, swing);
        const hang = o.rad + 0.04;
        _v.set(0, -hang, 0).applyQuaternion(_q).add(o.attach);
        _s.setScalar(o.rad * s + 1e-5);
        _m.compose(_v, _q, _s);
        mesh.setMatrixAt(i, _m);
        _v.set(0, -hang + o.rad * 0.97, 0).applyQuaternion(_q).add(o.attach);
        _m.compose(_v, _q, _s);
        this.caps.setMatrixAt(ci++, _m);
      });
      mesh.instanceMatrix.needsUpdate = true;
    }
    this.caps.instanceMatrix.needsUpdate = true;
  }

  worldCenters() {
    return this.items.map((o) => o.attach.clone().add(new THREE.Vector3(0, -o.rad, 0)));
  }
}

// ======================================================================= GARLAND
export function createGarland(surfaceR, rnd, U) {
  const TURNS = 5.0, Y0 = TREE.BASE + 0.6, Y1 = TREE.H - 0.85, SWAGS = 6;
  const M = 6000, pts = [], cum = [0];
  for (let i = 0; i <= M; i++) {
    const u = i / M;
    const th = 2.2 - u * TURNS * TAU;
    const ph = ((((-th) / (TAU / SWAGS)) % 1) + 1) % 1;
    const yb = lerp(Y0, Y1, u);
    const r0 = surfaceR(yb, th);
    const sag = Math.sin(Math.PI * ph);
    const y = yb - 0.16 * sag * clamp(r0 / 2);
    const r = r0 * 0.97 + 0.04 - 0.05 * sag;
    pts.push(new THREE.Vector3(Math.cos(th) * r, y, Math.sin(th) * r));
    if (i) cum.push(cum[i - 1] + pts[i].distanceTo(pts[i - 1]));
  }
  const total = cum[M];
  const beads = [];
  let idx = 0;
  for (let d = 0; d < total; d += 0.048) {
    while (idx < M && cum[idx + 1] < d) idx++;
    beads.push({ p: pts[idx], u: idx / M });
  }
  const geo = new THREE.SphereGeometry(1, 10, 8);
  geo.setAttribute('aGrow', new THREE.InstancedBufferAttribute(new Float32Array(beads.map((b) => T.GARLAND + b.u * T.GARLAND_DUR)), 1));
  const mat = patchMaterial(new THREE.MeshStandardMaterial({
    color: '#e6b85a', metalness: 1, roughness: 0.22, emissive: '#5a3405', emissiveIntensity: 0.6, envMapIntensity: 2.2,
  }), 'beads', { uTime: U.uTime, uGrowDur: { value: 0.35 } }, { vertexHead: GROW_HEAD, vertexBody: GROW_BODY });
  const mesh = new THREE.InstancedMesh(geo, mat, beads.length);
  const m = new THREE.Matrix4();
  beads.forEach((b, i) => {
    const s = 0.019 * (i % 9 === 0 ? 1.6 : 1) * (0.9 + 0.2 * rnd());
    mesh.setMatrixAt(i, m.makeScale(s, s, s).setPosition(b.p));
  });
  return mesh;
}

// ======================================================================= RIBBON
export function createRibbon(surfaceR, U) {
  const TURNS = 4.0, Y0 = TREE.BASE + 0.4, Y1 = TREE.H - 1.15, N = 1400;
  const cols = [-1, -0.8, 0, 0.8, 1];
  const center = [], ws = [], outs = [];
  for (let i = 0; i <= N; i++) {
    const u = i / N;
    const th = -u * TURNS * TAU + 0.9;
    const yb = lerp(Y0, Y1, u);
    const ph = (((u * TURNS * 7) % 1) + 1) % 1;
    const sag = Math.sin(Math.PI * ph) ** 2;
    const r = surfaceR(yb, th) * 0.98 + 0.05 - 0.05 * sag;
    center.push(new THREE.Vector3(Math.cos(th) * r, yb - 0.05 * sag, Math.sin(th) * r));
    outs.push(new THREE.Vector3(Math.cos(th), 0, Math.sin(th)));
  }
  const pos = [], aU = [], aSide = [], index = [];
  const T_ = new THREE.Vector3(), W = new THREE.Vector3();
  for (let i = 0; i <= N; i++) {
    const a = center[Math.max(0, i - 1)], b = center[Math.min(N, i + 1)];
    T_.subVectors(b, a).normalize();
    W.crossVectors(T_, outs[i]).normalize();
    if (W.y < 0) W.negate();
    W.applyAxisAngle(T_, 0.45 * Math.sin(i * 0.11) + 0.25 * Math.sin(i * 0.037)); // satin twist
    const half = 0.058 * lerp(1, 0.7, i / N);
    for (const c of cols) {
      const p = center[i].clone().addScaledVector(W, c * half);
      pos.push(p.x, p.y, p.z);
      aU.push(i / N);
      aSide.push(c);
    }
  }
  const C = cols.length;
  for (let i = 0; i < N; i++) for (let j = 0; j < C - 1; j++) {
    const a = i * C + j, b = a + 1, c = a + C, d = c + 1;
    index.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aU', new THREE.Float32BufferAttribute(aU, 1));
  g.setAttribute('aSide', new THREE.Float32BufferAttribute(aSide, 1));
  g.setIndex(index);
  g.computeVertexNormals();
  const mat = patchMaterial(new THREE.MeshPhysicalMaterial({
    color: '#7a0614', roughness: 0.36, metalness: 0.1, sheen: 1, sheenColor: '#ff7a86', sheenRoughness: 0.3,
    clearcoat: 0.4, clearcoatRoughness: 0.25, side: THREE.DoubleSide, envMapIntensity: 1.4,
  }), 'ribbon', { uReveal: U.uRibbon }, {
    vertexHead: 'attribute float aU; attribute float aSide; varying float vU; varying float vSide;',
    vertexBody: 'vU = aU; vSide = aSide;',
    fragmentHead: 'uniform float uReveal; varying float vU; varying float vSide;',
    fragment: [
      ['#include <clipping_planes_fragment>', 'if (vU < 1.0 - uReveal) discard;'],
      ['#include <color_fragment>', 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.52, 0.16), smoothstep(0.84, 0.9, abs(vSide)));'],
    ],
  });
  const mesh = new THREE.Mesh(g, mat);
  mesh.castShadow = true;
  return mesh;
}

// ======================================================================= BOWS
export function bowGeometry() {
  const loop = new THREE.TorusGeometry(0.42, 0.11, 10, 28);
  loop.scale(1, 0.6, 0.45);
  const l1 = loop.clone().translate(0.4, 0.04, 0).rotateZ(0.22);
  const l2 = loop.clone().translate(-0.4, 0.04, 0).rotateZ(-0.22);
  const knot = new THREE.SphereGeometry(0.16, 14, 10).scale(1, 0.9, 0.75);
  const t1 = new THREE.BoxGeometry(0.17, 0.8, 0.04, 1, 4, 1).translate(0, -0.4, 0).rotateZ(0.38);
  const t2 = new THREE.BoxGeometry(0.17, 0.8, 0.04, 1, 4, 1).translate(0, -0.4, 0).rotateZ(-0.38);
  const g = mergeGeometries([l1, l2, knot, t1, t2].map((x) => x.toNonIndexed()));
  g.computeVertexNormals();
  return g;
}

export class Bows {
  constructor(surfaceR, rnd, geo) {
    this.items = [];
    for (let i = 0; i < 9; i++) {
      const h = 0.2 + 0.65 * ((i + rnd() * 0.6) / 9);
      const y = lerp(TREE.BASE + 0.4, TREE.H - 1.1, h);
      const th = i * 2.4 + rnd();
      const r = surfaceR(y, th) * 0.97;
      this.items.push({ p: new THREE.Vector3(Math.cos(th) * r, y, Math.sin(th) * r), th, s: lerp(0.2, 0.13, h), appear: T.BOWS + i * 0.25 });
    }
    const mat = new THREE.MeshPhysicalMaterial({ color: '#8c0b1a', roughness: 0.5, sheen: 1, sheenColor: '#ff6a78', sheenRoughness: 0.35, envMapIntensity: 1.2 });
    this.mesh = new THREE.InstancedMesh(geo, mat, this.items.length);
    this.mesh.castShadow = true;
    this.dummy = new THREE.Object3D();
    this.update(0);
  }
  update(t) {
    const d = this.dummy;
    this.items.forEach((b, i) => {
      const a = clamp((t - b.appear) / 0.6);
      d.position.copy(b.p);
      d.lookAt(b.p.x * 2, b.p.y + 0.3, b.p.z * 2);
      d.scale.setScalar(b.s * Math.max(0, a > 0 ? easeOutBack(a) : 0) + 1e-5);
      d.updateMatrix();
      this.mesh.setMatrixAt(i, d.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

// ======================================================================= GIFTS
export function createGifts(bowGeo, rnd) {
  const specs = [
    [0.72, 0.5, 0.62, '#8a0c19', '#e0b75a', 2.35, 0.25],
    [0.48, 0.36, 0.48, '#e8e2d4', '#a3101e', 2.75, 0.95],
    [0.6, 0.62, 0.6, '#123f8c', '#d9d9e0', 2.45, 2.05],
    [0.55, 0.34, 0.75, '#0f4d33', '#e0b75a', 2.6, 3.0],
    [0.44, 0.44, 0.44, '#5a1c8e', '#e0b75a', 2.85, 4.0],
    [0.66, 0.42, 0.52, '#b78a2e', '#7a0614', 2.4, 5.0],
    [0.38, 0.3, 0.38, '#a30b18', '#f1ede4', 3.0, 5.65],
  ];
  const group = new THREE.Group();
  const items = [];
  specs.forEach(([w, h, d, color, rib, r, a], i) => {
    const g = new THREE.Group();
    const boxMat = new THREE.MeshPhysicalMaterial({ color, roughness: 0.5, clearcoat: 0.6, clearcoatRoughness: 0.35, envMapIntensity: 0.8 });
    const ribMat = new THREE.MeshPhysicalMaterial({ color: rib, metalness: 0.55, roughness: 0.32, sheen: 0.6, envMapIntensity: 1.5 });
    const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), boxMat);
    box.position.y = h / 2;
    const r1 = new THREE.Mesh(new THREE.BoxGeometry(w * 0.15, h + 0.008, d + 0.008), ribMat);
    const r2 = new THREE.Mesh(new THREE.BoxGeometry(w + 0.008, h + 0.008, d * 0.15), ribMat);
    r1.position.y = r2.position.y = h / 2;
    const bow = new THREE.Mesh(bowGeo, ribMat);
    bow.scale.setScalar(0.28 * Math.min(w, d));
    bow.position.y = h + 0.03;
    bow.rotation.x = -1.2;
    for (const m of [box, r1, r2, bow]) { m.castShadow = m.receiveShadow = true; g.add(m); }
    g.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
    g.rotation.y = rnd() * Math.PI;
    g.scale.setScalar(1e-5);
    group.add(g);
    items.push({ g, appear: T.GIFTS + i * 0.35 });
  });
  return {
    group, items,
    update(t) {
      for (const it of items) {
        const a = clamp((t - it.appear) / 0.7);
        it.g.scale.setScalar(a > 0 ? Math.max(1e-5, easeOutBack(a)) : 1e-5);
      }
    },
  };
}

// ======================================================================= BRANCH SNOW
export function createSnowClumps(spots, rnd, U) {
  const geo = new THREE.IcosahedronGeometry(1, 2);
  // lumpy
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const k = 1 + 0.18 * Math.sin(p.getX(i) * 7 + p.getZ(i) * 5) * Math.cos(p.getY(i) * 6);
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k);
  }
  geo.computeVertexNormals();
  geo.setAttribute('aGrow', new THREE.InstancedBufferAttribute(new Float32Array(spots.map((s) => T.BRANCH_SNOW + s.r * 10)), 1));
  const mat = patchMaterial(new THREE.MeshStandardMaterial({ color: '#eef3ff', roughness: 0.85, emissive: '#1b2233', envMapIntensity: 0.6 }),
    'snowclump', { uTime: U.uTime, uGrowDur: { value: 3.0 } }, { vertexHead: GROW_HEAD, vertexBody: GROW_BODY });
  const mesh = new THREE.InstancedMesh(geo, mat, spots.length);
  const d = new THREE.Object3D();
  spots.forEach((s, i) => {
    d.position.copy(s.p).add(new THREE.Vector3(0, 0.035, 0));
    d.rotation.set(0, -Math.atan2(s.d.z, s.d.x), 0);
    d.scale.set(0.045 + rnd() * 0.045, 0.016 + rnd() * 0.012, 0.035 + rnd() * 0.03);
    d.updateMatrix();
    mesh.setMatrixAt(i, d.matrix);
  });
  mesh.receiveShadow = true;
  return mesh;
}

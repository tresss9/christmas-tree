// Faceted golden star with layered glow, rotating light rays and sparkle cross.
import * as THREE from 'three';
import { STAR_Y, T } from './config.js';
import { clamp, smoothstep, easeOutBack, easeOutCubic } from './util.js';

function starGeometry(outer = 0.5, inner = 0.21, depth = 0.17) {
  const rim = [];
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 ? inner : outer;
    rim.push([Math.cos(a) * r, Math.sin(a) * r, 0]);
  }
  const F = [0, 0, depth], B = [0, 0, -depth], pos = [];
  for (let i = 0; i < 10; i++) {
    const a = rim[i], b = rim[(i + 1) % 10];
    pos.push(...F, ...a, ...b, ...B, ...b, ...a);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

function sprite(map, color, k, opacity = 1) {
  const m = new THREE.SpriteMaterial({
    map, color: new THREE.Color(color).multiplyScalar(k), blending: THREE.AdditiveBlending,
    transparent: true, depthWrite: false, opacity,
  });
  return new THREE.Sprite(m);
}

export class Star {
  constructor(tex) {
    this.group = new THREE.Group();
    this.group.position.set(0, STAR_Y, 0);
    this.mat = new THREE.MeshPhysicalMaterial({
      color: '#ffcf63', metalness: 1, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.08,
      emissive: '#ffae2b', emissiveIntensity: 0, flatShading: true, envMapIntensity: 2.5,
    });
    this.mesh = new THREE.Mesh(starGeometry(), this.mat);
    this.group.add(this.mesh);

    this.halo = sprite(tex.glow, '#ffb84d', 0.9);
    this.core = sprite(tex.glow, '#fff1c8', 3.0);
    this.rays = sprite(tex.rays, '#ffd58a', 1.6);
    this.cross = sprite(tex.sparkle, '#fff3d6', 2.2);
    this.cross2 = sprite(tex.sparkle, '#ffe2a8', 1.4);
    for (const s of [this.halo, this.rays, this.core, this.cross, this.cross2]) { s.renderOrder = 5; this.group.add(s); }

    // sits inside the treetop (not next to the metal star, which would blow out the bloom)
    this.light = new THREE.PointLight('#ffc46a', 0, 6, 2);
    this.light.position.set(0, -1.25, 0);
    this.group.add(this.light);
    this.group.visible = false;
  }

  update(t, camAz) {
    const a = clamp((t - T.STAR) / T.STAR_DUR);
    this.group.visible = a > 0;
    if (!this.group.visible) return;
    const s = Math.max(0, easeOutBack(Math.min(1, a * 1.25)));
    this.mesh.scale.setScalar(s);
    this.mesh.rotation.y = camAz + (1 - easeOutCubic(a)) * Math.PI * 4 + Math.sin(t * 0.8) * 0.2;
    this.mesh.rotation.z = Math.sin(t * 0.5) * 0.03;

    const glow = smoothstep(0.1, 1, a);
    const pulse = 1 + 0.07 * Math.sin(t * 2.1) + 0.04 * Math.sin(t * 5.3 + 1);
    const flash = Math.exp(-Math.pow((a - 0.45) * 5, 2)) * 1.4; // arrival flare
    this.mat.emissiveIntensity = glow * 1.6 * pulse;
    this.halo.scale.setScalar(3.0 * pulse + flash * 2.5);
    this.halo.material.opacity = glow * 0.45;
    this.core.scale.setScalar(0.85 * pulse + flash);
    this.core.material.opacity = glow * 0.55;
    this.rays.scale.setScalar(4.6 + flash * 2);
    this.rays.material.rotation = t * 0.04;
    this.rays.material.opacity = glow * (0.3 + 0.08 * Math.sin(t * 1.3)) + flash * 0.3;
    const tw = 0.75 + 0.25 * Math.sin(t * 3.1);
    this.cross.scale.setScalar((2.4 + flash * 2.5) * tw);
    this.cross.material.rotation = Math.sin(t * 0.3) * 0.15;
    this.cross.material.opacity = glow * 0.75;
    this.cross2.scale.setScalar(1.5 * (0.7 + 0.3 * Math.sin(t * 2.3 + 2)));
    this.cross2.material.rotation = Math.PI / 4 + t * 0.1;
    this.cross2.material.opacity = glow * 0.5;
    this.light.intensity = glow * 5 * pulse;
  }
}

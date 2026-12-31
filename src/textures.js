// Procedurally drawn canvas textures (no external image assets needed).
import * as THREE from 'three';
import { mulberry32 } from './util.js';

function canvas(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}

function toTexture(c, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

export function makeGlowTexture(size = 256) {
  // smooth exponential falloff that reaches exactly zero at the edge (no visible sprite square)
  const [c, g] = canvas(size);
  const img = g.createImageData(size, size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (x + 0.5) / size * 2 - 1, dy = (y + 0.5) / size * 2 - 1;
    const r = Math.min(1, Math.sqrt(dx * dx + dy * dy));
    const edge = 1 - r * r;
    const a = (Math.exp(-r * r * 9) * 0.75 + Math.exp(-r * 3.2) * 0.25) * edge * edge;
    const i = (y * size + x) * 4;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
    img.data[i + 3] = Math.round(a * 255);
  }
  g.putImageData(img, 0, 0);
  return toTexture(c);
}

export function makeRaysTexture(size = 512, seed = 3) {
  const rnd = mulberry32(seed);
  const [c, g] = canvas(size);
  g.translate(size / 2, size / 2);
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 110; i++) {
    const a = rnd() * Math.PI * 2;
    const len = size * (0.18 + 0.32 * Math.pow(rnd(), 1.6));
    const w = 0.6 + rnd() * 2.6;
    const alpha = 0.08 + rnd() * 0.25;
    g.save();
    g.rotate(a);
    const grd = g.createLinearGradient(0, 0, len, 0);
    grd.addColorStop(0, `rgba(255,236,190,${alpha})`);
    grd.addColorStop(1, 'rgba(255,236,190,0)');
    g.fillStyle = grd;
    g.beginPath();
    g.moveTo(0, -w);
    g.lineTo(len, 0);
    g.lineTo(0, w);
    g.fill();
    g.restore();
  }
  return toTexture(c);
}

export function makeSparkleTexture(size = 256) {
  const [c, g] = canvas(size);
  const h = size / 2;
  g.globalCompositeOperation = 'lighter';
  const spike = (angle, len, width, alpha) => {
    g.save();
    g.translate(h, h);
    g.rotate(angle);
    const grd = g.createLinearGradient(-len, 0, len, 0);
    grd.addColorStop(0, 'rgba(255,255,255,0)');
    grd.addColorStop(0.5, `rgba(255,250,235,${alpha})`);
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.beginPath();
    g.moveTo(-len, 0);
    g.quadraticCurveTo(0, -width, len, 0);
    g.quadraticCurveTo(0, width, -len, 0);
    g.fill();
    g.restore();
  };
  spike(0, h, 7, 1);
  spike(Math.PI / 2, h, 7, 1);
  spike(Math.PI / 4, h * 0.45, 4, 0.55);
  spike(-Math.PI / 4, h * 0.45, 4, 0.55);
  const grd = g.createRadialGradient(h, h, 0, h, h, h * 0.35);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.3, 'rgba(255,240,200,0.35)');
  grd.addColorStop(1, 'rgba(255,240,200,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, size, size);
  return toTexture(c);
}

export function makeBarkTexture(seed = 11) {
  const rnd = mulberry32(seed);
  const W = 256, H = 1024;
  const [c, g] = canvas(W, H);
  g.fillStyle = '#5a3a24';
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < 900; i++) {
    const x = rnd() * W;
    const y = rnd() * H;
    const len = 20 + rnd() * 140;
    const w = 1 + rnd() * 5;
    const l = 15 + rnd() * 30;
    g.fillStyle = `hsla(${22 + rnd() * 12}, ${30 + rnd() * 25}%, ${l}%, ${0.25 + rnd() * 0.5})`;
    g.fillRect(x, y, w, len);
    if (x + w > W) g.fillRect(x - W, y, w, len);
  }
  // deep furrows
  for (let i = 0; i < 40; i++) {
    const x = rnd() * W;
    g.strokeStyle = `rgba(20,10,5,${0.35 + rnd() * 0.4})`;
    g.lineWidth = 1 + rnd() * 3;
    g.beginPath();
    let px = x;
    g.moveTo(px, 0);
    for (let y = 0; y < H; y += 24) {
      px += (rnd() - 0.5) * 6;
      g.lineTo(px, y);
    }
    g.stroke();
  }
  const t = toTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export function makeSnowBumpTexture(seed = 5) {
  const rnd = mulberry32(seed);
  const S = 512;
  const [c, g] = canvas(S);
  g.fillStyle = '#808080';
  g.fillRect(0, 0, S, S);
  for (let i = 0; i < 2600; i++) {
    const x = rnd() * S, y = rnd() * S, r = 2 + rnd() * 18;
    const v = Math.floor(100 + rnd() * 110);
    const grd = g.createRadialGradient(x, y, 0, x, y, r);
    grd.addColorStop(0, `rgba(${v},${v},${v},0.35)`);
    grd.addColorStop(1, `rgba(${v},${v},${v},0)`);
    g.fillStyle = grd;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const t = toTexture(c, false);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(10, 10);
  return t;
}

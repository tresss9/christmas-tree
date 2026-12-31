// A glowing Ulaanbaatar-style night skyline painted onto a 360° backdrop: mountains, apartment blocks with lit windows,
// the curved Blue Sky tower, ger-district roofs with chimney glow and snow-dusted hills.
import * as THREE from 'three';
import { mulberry32, smoothstep } from './util.js';

export function createCity(U) {
  const W = 6144, H = 640, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const x = c.getContext('2d'), rnd = mulberry32(1206), R = (a, b) => a + (b - a) * rnd();
  const base = H - 40;
  // night haze behind the skyline so every silhouette reads
  const haze = x.createLinearGradient(0, 0, 0, base); haze.addColorStop(0, 'rgba(40,60,130,0)'); haze.addColorStop(.55, 'rgba(60,85,170,.28)'); haze.addColorStop(1, 'rgba(255,160,100,.40)');
  x.fillStyle = haze; x.fillRect(0, 0, W, base);
  // mountains (two far layers) — wrap seamlessly by using periodic sines
  for (const [col, amp, y0, f] of [['#16213f', 130, base - 220, 5], ['#1d2b52', 85, base - 150, 9]]) {
    x.fillStyle = col; x.beginPath(); x.moveTo(0, H);
    for (let i = 0; i <= W; i += 8) {
      const a = (i / W) * Math.PI * 2;
      x.lineTo(i, y0 - amp * (0.5 + 0.28 * Math.sin(a * f + 1) + 0.17 * Math.sin(a * f * 2.3 + 2) + 0.1 * Math.sin(a * f * 5.1)));
    }
    x.lineTo(W, H); x.fill();
    // snow caps
    x.fillStyle = 'rgba(190,205,255,.10)'; x.fillRect(0, y0 - amp, W, 4);
  }
  // buildings
  const win = (bx, by, bw, bh, density) => {
    for (let wy = by + 10; wy < by + bh - 8; wy += 13) for (let wx = bx + 7; wx < bx + bw - 9; wx += 11) {
      if (rnd() < density) {
        const w = rnd(); x.fillStyle = w < .72 ? `rgba(255,${200 + rnd() * 40 | 0},${120 + rnd() * 50 | 0},${.55 + rnd() * .45})` : w < .9 ? 'rgba(255,240,205,.9)' : 'rgba(140,190,255,.8)';
        x.fillRect(wx, wy, 5, 7);
      }
    }
  };
  let px = 0;
  while (px < W) {
    const bw = R(40, 110), bh = R(70, 230), tall = rnd() < .12;
    const h = tall ? bh * 1.5 : bh, by = base - h;
    const g = x.createLinearGradient(0, by, 0, base); g.addColorStop(0, '#1d2a4d'); g.addColorStop(1, '#0c1226');
    x.fillStyle = g; x.fillRect(px, by, bw, h);
    x.fillStyle = 'rgba(190,210,255,.28)'; x.fillRect(px, by, bw, 2); x.fillRect(px, by, 2, h);                     // rim light
    win(px, by, bw, h, R(.5, .9));
    if (rnd() < .25) { x.fillStyle = '#0a0f1d'; x.fillRect(px + bw * .4, by - 14, 3, 14); x.fillStyle = '#ff4b4b'; x.fillRect(px + bw * .4 - 1, by - 16, 5, 3); }  // roof beacon
    px += bw + R(2, 14);
  }
  // Blue Sky Hotel: a curved glass sail
  const sx = W * 0.31, sh = 330;
  const sg = x.createLinearGradient(sx, base - sh, sx + 110, base); sg.addColorStop(0, '#4f82c9'); sg.addColorStop(1, '#1b3566');
  x.fillStyle = sg; x.beginPath(); x.moveTo(sx, base); x.bezierCurveTo(sx + 10, base - sh * .6, sx + 40, base - sh * .95, sx + 120, base - sh); x.lineTo(sx + 120, base); x.fill();
  x.strokeStyle = 'rgba(190,225,255,.5)'; x.lineWidth = 2;
  for (let i = 1; i < 14; i++) { const yy = base - i * (sh / 14); x.beginPath(); x.moveTo(sx + 4, yy); x.lineTo(sx + 120, yy - 6); x.stroke(); }
  // a tall TV tower with a glowing tip
  const tx = W * 0.72; x.fillStyle = '#0d1426'; x.fillRect(tx - 3, base - 360, 6, 360); x.fillRect(tx - 12, base - 250, 24, 10);
  const tg = x.createRadialGradient(tx, base - 362, 0, tx, base - 362, 22); tg.addColorStop(0, 'rgba(255,90,90,1)'); tg.addColorStop(1, 'rgba(255,90,90,0)');
  x.fillStyle = tg; x.fillRect(tx - 24, base - 390, 48, 48);
  // ger district: low warm domes with chimney glow & little smoke
  x.fillStyle = '#080c18'; x.fillRect(0, base - 6, W, 60);
  for (let i = 0; i < 360; i++) {
    const gx = rnd() * W, gw = R(16, 30), gh = gw * R(.38, .5), gy = base + R(-4, 28);
    x.fillStyle = '#10172a'; x.beginPath(); x.ellipse(gx, gy, gw / 2, gh, 0, Math.PI, 0); x.fill();
    x.fillRect(gx - gw / 2, gy, gw, 5);
    x.fillStyle = 'rgba(255,255,255,.12)'; x.fillRect(gx - gw / 2, gy - gh, gw, 1.2);   // snow on the roof
    if (rnd() < .55) { x.fillStyle = `rgba(255,${170 + rnd() * 50 | 0},90,${.7 + rnd() * .3})`; x.fillRect(gx - 2, gy + 1, 4, 4); }
    if (rnd() < .5) { const sg2 = x.createRadialGradient(gx + gw * .25, gy - gh - 8, 0, gx + gw * .25, gy - gh - 8, 14); sg2.addColorStop(0, 'rgba(255,190,120,.5)'); sg2.addColorStop(1, 'rgba(255,190,120,0)'); x.fillStyle = sg2; x.fillRect(gx - 14, gy - gh - 24, 40, 32); }
  }
  // streets: warm lamp dots along the foot of the city
  for (let i = 0; i < 700; i++) { x.fillStyle = `rgba(255,${190 + rnd() * 50 | 0},${110 + rnd() * 60 | 0},${.5 + rnd() * .5})`; x.fillRect(rnd() * W, base + R(12, 40), 2, 2); }
  // soft glow over the skyline & fade into the ground
  const hg = x.createLinearGradient(0, base - 200, 0, base + 20); hg.addColorStop(0, 'rgba(255,170,90,0)'); hg.addColorStop(1, 'rgba(255,150,80,.16)');
  x.fillStyle = hg; x.fillRect(0, base - 200, W, 220);
  const fade = x.createLinearGradient(0, base + 10, 0, H); fade.addColorStop(0, 'rgba(0,0,0,0)'); fade.addColorStop(1, 'rgba(0,0,0,1)');
  x.fillStyle = fade; x.fillRect(0, base + 10, W, H);

  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; tex.wrapS = THREE.RepeatWrapping;
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.BackSide, depthWrite: false, fog: false, opacity: 0 });
  const RAD = 46, HT = RAD * 2 * Math.PI * (H / W);
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(RAD, RAD, HT, 96, 1, true), mat);
  mesh.position.y = HT / 2 - 7.5;   // skyline sits just above the horizon
  mesh.renderOrder = -5; mesh.frustumCulled = false;
  mesh.onBeforeRender = () => { mat.opacity = smoothstep(9, 17, U.uTime.value); };
  return mesh;
}

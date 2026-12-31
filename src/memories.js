// Photos, a video and the letter live IN the scene: polaroids and an envelope hang on the tree,
// faint photos drift in the night behind it. Click one and it flies to the camera.
import * as THREE from 'three';
import { T } from './config.js';
import { clamp, lerp, smoothstep, easeInOutCubic, easeOutBack } from './util.js';

const ease = easeInOutCubic;
const FONT = '"Noto Serif", Georgia, serif';

function canvasTex(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return { c, ctx: c.getContext('2d'), t };
}
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

function makePolaroid(src, badge) {
  const { c, ctx, t } = canvasTex(640, 740);
  const frame = () => { ctx.fillStyle = '#f2ead8'; roundRect(ctx, 0, 0, 640, 740, 14); ctx.fill(); };
  frame(); ctx.fillStyle = '#15161c'; ctx.fillRect(32, 32, 576, 560);
  const img = new Image();
  img.onload = () => {
    const s = Math.max(576 / img.width, 560 / img.height), w = img.width * s, h = img.height * s;
    ctx.save(); ctx.beginPath(); ctx.rect(32, 32, 576, 560); ctx.clip();
    ctx.drawImage(img, 32 + (576 - w) / 2, 32 + (560 - h) / 2, w, h); ctx.restore();
    if (badge) {
      ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.beginPath(); ctx.arc(320, 312, 92, 0, 6.3); ctx.fill();
      ctx.fillStyle = '#f2d28b';
      if (badge === 'song') { ctx.font = `300 120px ${FONT}`; ctx.textAlign = 'center'; ctx.fillText('♪', 320, 352); }
      else { ctx.beginPath(); ctx.moveTo(292, 262); ctx.lineTo(292, 362); ctx.lineTo(376, 312); ctx.closePath(); ctx.fill(); }
    }
    ctx.fillStyle = '#c99a3e'; ctx.font = `italic 300 38px ${FONT}`; ctx.textAlign = 'center';
    ctx.fillText('✦  2026  ✦', 320, 672);
    t.needsUpdate = true;
  };
  img.src = src;
  return { tex: t, aspect: 640 / 740 };
}

function makeEnvelope() {
  const { ctx, t } = canvasTex(512, 384);
  ctx.shadowColor = 'rgba(242,210,139,.9)'; ctx.shadowBlur = 40;
  ctx.fillStyle = '#ecd9ab'; roundRect(ctx, 56, 70, 400, 250, 12); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#b98f45'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(60, 78); ctx.lineTo(256, 215); ctx.lineTo(452, 78); ctx.moveTo(60, 314); ctx.lineTo(200, 190); ctx.moveTo(452, 314); ctx.lineTo(312, 190); ctx.stroke();
  const g = ctx.createRadialGradient(256, 215, 4, 256, 215, 34); g.addColorStop(0, '#e0434f'); g.addColorStop(1, '#8e1020');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(256, 215, 32, 0, 6.3); ctx.fill();
  ctx.fillStyle = '#ffd9a0'; ctx.font = `italic 34px ${FONT}`; ctx.textAlign = 'center'; ctx.fillText('✦', 256, 228);
  t.needsUpdate = true;
  return { tex: t, aspect: 512 / 384 };
}

function makeLetter(letter, countdown) {
  const W = 1100, H = 1500, { c, ctx, t } = canvasTex(W, H);
  const draw = () => {
    ctx.clearRect(0, 0, W, H);
    const g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#1b1d28'); g.addColorStop(1, '#0d0f16');
    ctx.fillStyle = g; roundRect(ctx, 0, 0, W, H, 34); ctx.fill();
    ctx.strokeStyle = 'rgba(217,173,92,.55)'; ctx.lineWidth = 3; roundRect(ctx, 14, 14, W - 28, H - 28, 26); ctx.stroke();
    const X = 90, MW = W - 180, wrap = (txt, size) => {
      ctx.font = `300 ${size}px ${FONT}`; const out = []; let line = '';
      for (const w of txt.split(' ')) { const test = line ? line + ' ' + w : w; if (ctx.measureText(test).width > MW && line) { out.push(line); line = w; } else line = test; }
      out.push(line); return out;
    };
    let size = 36, blocks, total;
    do {
      blocks = letter.paras.map((p) => wrap(p, size)); const lh = size * 1.6;
      total = 130 + blocks.reduce((a, b) => a + b.length * lh + lh * .45, 0) + 200; size -= 1;
    } while (total > H - 150 && size > 20);
    size += 1; const lh = size * 1.6;
    ctx.textAlign = 'left'; ctx.fillStyle = '#d9ad5c'; ctx.font = `italic 300 54px ${FONT}`; ctx.fillText(letter.title, X, 130);
    let y = 215; ctx.fillStyle = '#f3e7cf'; ctx.font = `300 ${size}px ${FONT}`;
    for (const b of blocks) { for (const l of b) { ctx.fillText(l, X, y); y += lh; } y += lh * .45; }
    ctx.textAlign = 'right'; ctx.fillStyle = '#d9ad5c'; ctx.font = `italic 300 42px ${FONT}`; ctx.fillText(letter.sign, W - X, y + 20);
    ctx.textAlign = 'center'; ctx.strokeStyle = 'rgba(217,173,92,.3)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(X, H - 175); ctx.lineTo(W - X, H - 175); ctx.stroke();
    ctx.fillStyle = '#b9a98c'; ctx.font = `400 22px "Noto Sans", sans-serif`; ctx.fillText(countdown.label.toUpperCase().split('').join(' '), W / 2, H - 120);
    ctx.fillStyle = '#d9ad5c'; ctx.font = `300 64px ${FONT}`; ctx.fillText(countdown.value(), W / 2, H - 50);
    t.needsUpdate = true;
  };
  draw(); document.fonts?.ready.then(draw);
  return { tex: t, aspect: W / H, redraw: draw };
}

export class Memories {
  constructor(app, items, letter, countdown) {
    this.app = app; this.items = items;
    this.group = new THREE.Group(); app.scene.add(this.group);
    this.ray = new THREE.Raycaster(); this.ndc = new THREE.Vector2();
    this.hits = []; this.focus = null; this.dim = 0; this.hintShown = false;
    this.cap = document.getElementById('mcap'); this.hint = document.getElementById('mhint');
    const mk = (tex, opacity = 1) => new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, opacity, depthWrite: false }));

    // ---- hung on the tree
    const surfaceR = app.surfaceR, spots = [];
    const N = items.length;
    items.forEach((it, i) => {
      const poly = makePolaroid(it.src || it.poster, it.type === 'video' || it.type === 'song' ? it.type : null);
      const s = mk(poly.tex); s.material.color.setScalar(.82);
      const y = lerp(1.5, 5.9, ((i * 0.618) % 1));
      const th = Math.PI / 2 + 0.55 + i * 2.399;           // golden angle: spread all round, first ones face the camera
      const r = surfaceR(y, th) + 0.28;
      const o = { type: it.type || 'photo', it, sprite: s, aspect: poly.aspect, home: new THREE.Vector3(Math.cos(th) * r, y, Math.sin(th) * r), hs: 0.64, k: 0, delay: 0.25 * i };
      s.position.copy(o.home); s.visible = false; s.renderOrder = 10; this.group.add(s); this.hits.push(o);
      // faint copy drifting in the night behind the tree
      const b = mk(poly.tex, 0); b.material.color.setScalar(.45);
      b.userData = { off: (i / (N - 1) - .5) * 2.5, y: 1.6 + ((i * 0.37) % 1) * 6, ph: i * 1.3 };
      b.visible = false; this.group.add(b); (this.back ||= []).push(b);
    });
    // ---- the letter: a glowing envelope on the tree
    const env = makeEnvelope(), ls = mk(env.tex);
    const lt = makeLetter(letter, countdown);
    const paper = mk(lt.tex); paper.visible = false; paper.renderOrder = 60; this.group.add(paper);
    const ey = 3.1, er = surfaceR(ey, Math.PI / 2) + 0.35;
    const lo = { type: 'letter', sprite: ls, paper, redraw: lt.redraw, aspect: env.aspect, paperAspect: lt.aspect, home: new THREE.Vector3(0, ey, er), hs: 1.05, k: 0, delay: 0 };
    ls.position.copy(lo.home); ls.visible = false; ls.renderOrder = 11; this.group.add(ls); this.hits.push(lo); this.letter = lo;

    app.on(window, 'pointermove', (e) => this.hover(e));
    app.on(window, 'pointerdown', (e) => this.click(e));
    app.on(window, 'keydown', (e) => { if (e.key === 'Escape') this.blur(); });
    app.on(window, 'resize', () => {});
  }

  pick(e) {
    this.ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.app.camera);
    const live = this.hits.filter((o) => o.sprite.visible && o.k < 0.5 && o.sprite.material.opacity > 0.5);
    const r = this.ray.intersectObjects(live.map((o) => o.sprite), false)[0];
    return r && live.find((o) => o.sprite === r.object);
  }
  hover(e) {
    if (e.target.closest?.('#controls') || this.focus) return;
    this.app.renderer.domElement.style.cursor = this.pick(e) ? 'pointer' : 'default';
  }
  click(e) {
    if (e.target.closest?.('#controls') || (this.focus?.type === 'video' && e.target.closest?.('video'))) return;
    if (this.focus) return this.blur();
    const o = this.app.started && this.pick(e);
    if (!o) return;
    this.focus = o; document.body.classList.add('focused'); this.hintShown = true; document.body.classList.remove('hintOn');
    o.sprite.material.depthTest = false; o.sprite.renderOrder = 50;
    if (o.type === 'letter') { o.redraw(); o.paper.visible = true; o.paper.material.depthTest = false; }
    this.cap.textContent = o.it?.cap || '';
    this.cap.classList.toggle('on', !!o.it?.cap);
    if (o.type === 'video' || o.type === 'song') window.dispatchEvent(new CustomEvent('mem:video', { detail: o.type }));
    this.app.renderer.domElement.style.cursor = 'default';
  }
  blur() {
    if (!this.focus) return;
    if (this.focus.type === 'video' || this.focus.type === 'song') window.dispatchEvent(new CustomEvent('mem:video', { detail: 'close' }));
    this.cap.classList.remove('on'); this.focus = null; document.body.classList.remove('focused');
  }

  update(t) {
    const app = this.app, cam = app.camera;
    const now = performance.now(), dt = Math.min((now - (this._n || now)) / 1000, 0.05); this._n = now;   // real time: UI stays live when the show is paused
    const vis = (t - T.ORNAMENTS - 1.2);
    // front-of-camera anchor for the focused item
    const dir = new THREE.Vector3(); cam.getWorldDirection(dir);
    const D = 6, front = cam.position.clone().addScaledVector(dir, D);
    const visH = 2 * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * D, visW = visH * cam.aspect;
    this.dim = lerp(this.dim, this.focus ? 1 : 0, 1 - Math.exp(-dt * 6));

    for (const o of this.hits) {
      const s = o.sprite, a = clamp((vis - o.delay) / 1.2);
      const pop = a > 0 ? easeOutBack(a) : 0;
      const f = o === this.focus;
      o.k = lerp(o.k, f ? 1 : 0, 1 - Math.exp(-dt * 5));
      if (!f && o.k < 0.01) { o.k = 0; s.material.depthTest = true; s.renderOrder = o.type === 'letter' ? 11 : 10; if (o.paper) o.paper.visible = false; }
      s.visible = a > 0 || o.k > 0;
      const pulse = o.type === 'letter' ? 1 + 0.06 * Math.sin(t * 2.2) : 1 + 0.015 * Math.sin(t * 1.3 + o.delay);
      const hs = o.hs * pop * pulse, hh = hs / o.aspect;
      const k = ease(o.k);
      if (o.type === 'letter') {
        // the envelope opens: paper replaces it in front of the camera
        const ph = Math.min(visH * 0.9, visW * 0.94 / o.paperAspect), pw = ph * o.paperAspect;
        s.position.lerpVectors(o.home, front, k); s.scale.set(lerp(hs, 1.4, k), lerp(hh, 1.4 / o.aspect, k), 1);
        s.material.opacity = (a > 0 ? 1 : 0) * (1 - smoothstep(.45, .8, o.k)) * (1 - this.dim * 0 );
        o.paper.position.copy(front); o.paper.scale.set(lerp(.2, pw, k), lerp(.2 / o.paperAspect, ph, k), 1);
        o.paper.material.opacity = smoothstep(.45, .95, o.k);
        o.paper.visible = o.k > 0.02;
        if (f && Math.floor(t) !== o._ls) { o._ls = Math.floor(t); o.redraw(); }
      } else {
        const fh = Math.min(visH * 0.76, visW * 0.9 / o.aspect), fw = fh * o.aspect;
        s.position.lerpVectors(o.home, front, k); s.scale.set(lerp(hs, fw, k), lerp(hh, fh, k), 1);
        s.material.opacity = a > 0 ? (f ? ((o.type === 'video' || o.type === 'song') ? 1 - smoothstep(.75, 1, o.k) : 1) : 1 - this.dim * 0.8) : 0;   // video/song: the real player takes over
      }
    }
    // background drift: a loose arc of faint photos behind the tree, whichever way the camera looks
    const bf = smoothstep(T.SNOW, T.SNOW + 4, t);
    for (const b of this.back) {
      b.visible = bf > 0.01;
      const u = b.userData, ang = app.az + Math.PI + u.off * 0.75 + Math.sin(t * 0.07 + u.ph) * 0.05;
      b.position.set(Math.sin(ang) * 9.5, u.y + Math.sin(t * 0.35 + u.ph) * 0.25, Math.cos(ang) * 9.5);
      b.scale.set(2.1, 2.1 / (640 / 740), 1);
      b.material.opacity = bf * 0.34 * (1 - this.dim * 0.7);
      b.material.rotation = Math.sin(t * 0.2 + u.ph) * 0.06;
    }
    if (!this.hintShown && t > T.ORNAMENTS + 7) { this.hintShown = true; document.body.classList.add('hintOn'); setTimeout(() => document.body.classList.remove('hintOn'), 9000); }
  }
}

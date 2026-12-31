// Photos, a video and the letter live IN the scene: polaroids and an envelope hang on the tree,
// faint photos drift in the night behind it. Click one and it flies to the camera.
import * as THREE from 'three';
import { T } from './config.js';
import { clamp, lerp, smoothstep, easeInOutCubic, easeOutBack, mulberry32 } from './util.js';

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
    const cover = Math.max(576 / img.width, 560 / img.height), fit = Math.min(576 / img.width, 560 / img.height);
    const wide = img.width / img.height > 1.25;                 // wide photos are shown whole (nobody gets cropped out)
    const s = wide ? fit : cover, w = img.width * s, h = img.height * s;
    ctx.save(); ctx.beginPath(); ctx.rect(32, 32, 576, 560); ctx.clip();
    if (wide) {
      const bw = img.width * cover, bh = img.height * cover;
      ctx.drawImage(img, 32 + (576 - bw) / 2, 32 + (560 - bh) / 2, bw, bh);
      ctx.fillStyle = 'rgba(8,9,14,.72)'; ctx.fillRect(32, 32, 576, 560);
    }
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
    this.app = app;
    this.group = new THREE.Group(); app.scene.add(this.group);
    this.ray = new THREE.Raycaster(); this.ndc = new THREE.Vector2();
    this.hits = []; this.focus = null; this.hover = null; this.dim = 0; this.hintShown = false;
    this.cap = document.getElementById('mcap');
    const rnd = mulberry32(77), surfaceR = app.surfaceR;
    const mk = (tex, opacity = 1) => new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, opacity, depthWrite: false }));
    const card = (o) => {
      o.sprite = mk(o.tex, 0); o.sprite.material.color.setScalar(o.tint); o.sprite.visible = false;
      o.kt = 0; o.hv = 0; o.start = new THREE.Vector3();
      o.sprite.renderOrder = o.letterLike ? 11 : 10; this.group.add(o.sprite); this.hits.push(o); return o;
    };

    // shared textures
    const polys = items.map((it) => makePolaroid(it.src || it.poster, it.type === 'video' || it.type === 'song' ? it.type : null));
    const env = makeEnvelope();
    const lt = makeLetter(letter, countdown);
    this.paper = mk(lt.tex, 0); this.paper.visible = false; this.paper.renderOrder = 60; this.group.add(this.paper);
    this.redraw = lt.redraw; this.paperAspect = lt.aspect;

    // ---- hung on the tree: every photo + the envelope
    const N = items.length;
    items.forEach((it, i) => {
      const y = lerp(1.5, 5.9, ((i * 0.618) % 1));
      const th = Math.PI / 2 + 0.55 + i * 2.399;
      const r = surfaceR(y, th) + 0.28;
      card({ type: it.type || 'photo', it, tex: polys[i].tex, aspect: polys[i].aspect, tint: .82, base: 1, hs: .64, delay: .25 * i,
        dyn(o) { o.home.set(Math.cos(th) * r, y, Math.sin(th) * r); }, home: new THREE.Vector3() });
    });
    const ey = 3.1, er = surfaceR(ey, Math.PI / 2) + 0.35;
    this.letter = card({ type: 'letter', letterLike: true, tex: env.tex, aspect: env.aspect, tint: 1, base: 1, hs: 1.05, delay: 0, pulse: true,
      dyn(o) { o.home.set(0, ey, er); }, home: new THREE.Vector3() });

    // ---- the night behind the tree is full of drifting photos and letters
    const BG = 34;
    for (let i = 0; i < BG; i++) {
      const isLetter = i % 7 === 3, idx = i % N, p = polys[idx];
      const side = rnd() < .5 ? -1 : 1, wide = rnd() < .45;
      const off = wide ? side * (1.0 + rnd() * .75) : (rnd() * 2 - 1) * 1.0;
      const rad = wide ? 7 + rnd() * 3 : 9 + rnd() * 6, y = 1 + rnd() * 9.5, ph = rnd() * 9, sz = 0.95 + rnd() * 1.1;
      card({ type: isLetter ? 'letter' : (items[idx].type || 'photo'), letterLike: isLetter, it: items[idx], tex: isLetter ? env.tex : p.tex,
        aspect: isLetter ? env.aspect : p.aspect, tint: .5, base: .42, bg: true, hs: isLetter ? sz * .7 : sz, delay: i * .12, rot: (rnd() - .5) * .22,
        home: new THREE.Vector3(),
        dyn(o, t, az) { const a = az + Math.PI + off + Math.sin(t * .06 + ph) * .04; o.home.set(Math.sin(a) * rad, y + Math.sin(t * .33 + ph) * .22, Math.cos(a) * rad); } });
    }

    // ---- the first gift opens and his face rises into the background
    const gi = app.gifts.items[0].g;
    this.gift = { g: gi, open: false, t0: 0, bow: gi.children[3] };
    this.hero = card({ type: 'photo', it: items[0], tex: polys[0].tex, aspect: polys[0].aspect, tint: .95, base: .96, hero: true, hs: 2.7, delay: 0, home: new THREE.Vector3(),
      dyn(o, t, az) {
        const a = az + Math.PI + .3, tgt = new THREE.Vector3(Math.sin(a) * 7.2, 6.3 + Math.sin(t * .4) * .18, Math.cos(a) * 7.2);
        const k = ease(clamp((t - this.t0) / 2.6)), from = this.g.getWorldPosition(new THREE.Vector3()).setY(.9);
        o.home.lerpVectors(from, tgt, k); o.gk = k;
      } });
    this.hero.dyn = this.hero.dyn.bind(this.gift);
    this.glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: app.tex.glow, color: new THREE.Color('#ffc766').multiplyScalar(1.6), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0 }));
    this.heroGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: app.tex.glow, color: new THREE.Color('#ffcf88').multiplyScalar(1.1), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0 }));
    this.group.add(this.glow, this.heroGlow);

    app.on(window, 'pointermove', (e) => this.onMove(e));
    app.on(window, 'pointerdown', (e) => this.click(e));
    app.on(window, 'keydown', (e) => { if (e.key === 'Escape') this.blur(); });
  }

  ray_(e) {
    this.ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.app.camera);
  }
  pick(e) {
    this.ray_(e);
    const live = this.hits.filter((o) => o.sprite.visible && o.kt < 0.5 && o.sprite.material.opacity > 0.15);
    const r = this.ray.intersectObjects(live.map((o) => o.sprite), false)[0];
    return r && live.find((o) => o.sprite === r.object);
  }
  pickGift(e) {
    if (this.gift.open || this.app.time < T.GIFTS + 3) return false;
    this.ray_(e);
    return this.ray.intersectObject(this.gift.g, true).length > 0;
  }
  onMove(e) {
    if (e.target.closest?.('#controls') || this.focus) return;
    const o = this.pick(e), g = !o && this.pickGift(e);
    this.hover = o || null;
    this.app.renderer.domElement.style.cursor = o || g ? 'pointer' : 'default';
  }
  click(e) {
    if (e.target.closest?.('#controls,#mclose') && !this.focus) return;
    if (e.target.closest?.('video') && this.focus?.type === 'video') return;
    if (this.focus) return this.blur();
    if (!this.app.started) return;
    const o = this.pick(e);
    if (!o) { if (this.pickGift(e)) this.openGift(); return; }
    this.focus = o; this.hover = null; document.body.classList.add('focused'); this.hintShown = true; document.body.classList.remove('hintOn');
    o.sprite.material.depthTest = false; o.sprite.renderOrder = 50;
    if (o.type === 'letter') { window.dispatchEvent(new CustomEvent('mem:letter', { detail: 'open' })); this.paperOwner = o; this.redraw(); this.paper.visible = true; this.paper.material.depthTest = false; }
    this.cap.textContent = o.type === 'letter' ? '' : (o.it?.cap || '');
    this.cap.classList.toggle('on', !!this.cap.textContent);
    if (o.type === 'video') window.dispatchEvent(new CustomEvent('mem:video', { detail: 'video' }));
    this.app.renderer.domElement.style.cursor = 'default';
  }
  blur() {
    if (!this.focus) return;
    if (this.focus.type === 'video') window.dispatchEvent(new CustomEvent('mem:video', { detail: 'close' }));
    if (this.focus.type === 'letter') window.dispatchEvent(new CustomEvent('mem:letter', { detail: 'close' }));
    this.cap.classList.remove('on'); this.focus = null; document.body.classList.remove('focused');
  }
  openGift() {
    const a = this.app, gi = this.gift;
    gi.open = true; gi.t0 = a.time; this.hintShown = true; document.body.classList.remove('hintOn');
    const o = gi.g.getWorldPosition(new THREE.Vector3()); o.y += 0.5;
    for (let i = 0; i < 5; i++) setTimeout(() => a.bursts.trigger(o.clone().add(new THREE.Vector3((Math.random() - .5) * .5, i * .35, (Math.random() - .5) * .5)), a.time), i * 140);
  }

  update(t) {
    const app = this.app, cam = app.camera, az = app.az;
    const now = performance.now(), dt = Math.min((now - (this._n || now)) / 1000, 0.05); this._n = now;   // real time: UI stays live when the show is paused
    const dir = new THREE.Vector3(); cam.getWorldDirection(dir);
    const D = 6, front = cam.position.clone().addScaledVector(dir, D);
    const visH = 2 * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * D, visW = visH * cam.aspect;
    this.dim += ((this.focus ? 1 : 0) - this.dim) * (1 - Math.exp(-dt * 5));
    const treeVis = t - T.ORNAMENTS - 1.2, bgVis = t - T.SNOW - 0.5;
    const gi = this.gift, heroT = gi.open ? t - gi.t0 : -1;

    for (const o of this.hits) {
      if (o.hero) { if (!gi.open) { o.sprite.visible = false; continue; } }
      o.dyn(o, t, az);
      const s = o.sprite, f = o === this.focus;
      const a = o.hero ? clamp(heroT / 1.2) : clamp(((o.bg ? bgVis : treeVis) - o.delay) / 1.4);
      const pop = a > 0 ? easeOutBack(a) : 0;
      o.kt = clamp(o.kt + (f ? 1 : -1) * dt / 0.85);            // time-based => the flight eases in AND out
      const k = ease(o.kt);
      o.hv += ((o === this.hover ? 1 : 0) - o.hv) * (1 - Math.exp(-dt * 9));
      if (!f && o.kt === 0) { s.material.depthTest = true; s.renderOrder = o.letterLike ? 11 : 10; }
      s.visible = a > 0 || o.kt > 0;
      const pulse = o.pulse ? 1 + 0.06 * Math.sin(t * 2.2) : 1 + 0.012 * Math.sin(t * 1.3 + o.delay);
      const hs = o.hs * pop * pulse * (1 + 0.14 * o.hv), hh = hs / o.aspect;
      s.material.rotation = (o.rot || 0) * (1 - k) + (o.bg ? Math.sin(t * .2 + o.delay) * .05 * (1 - k) : 0);
      const dimmed = 1 - this.dim * 0.8;
      const rest = a > 0 ? Math.min(1, (o.base * dimmed + .5 * o.hv) * Math.min(a * 2, 1)) : 0;
      if (o.type === 'letter') {
        s.position.lerpVectors(o.home, front, k); s.scale.set(lerp(hs, 1.4, k), lerp(hh, 1.4 / o.aspect, k), 1);
        s.material.opacity = rest * (1 - smoothstep(.45, .8, o.kt));
      } else {
        const fh = Math.min(visH * 0.76, visW * 0.9 / o.aspect), fw = fh * o.aspect;
        s.position.lerpVectors(o.home, front, k); s.scale.set(lerp(hs, fw, k), lerp(hh, fh, k), 1);
        const player = o.type === 'video' || o.type === 'song';
        s.material.opacity = f || o.kt > 0 ? lerp(rest, player ? 0 : 1, k) : rest;
        if (player && f) s.material.opacity = 1 - smoothstep(.75, 1, k);
      }
    }
    // paper unfolds in front of the camera for whichever envelope was opened
    const po = this.paperOwner;
    if (po) {
      const k = ease(po.kt), ph = Math.min(visH * 0.9, visW * 0.94 / this.paperAspect), pw = ph * this.paperAspect;
      this.paper.position.copy(front); this.paper.scale.set(lerp(.2, pw, k), lerp(.2 / this.paperAspect, ph, k), 1);
      this.paper.material.opacity = smoothstep(.4, .95, po.kt);
      this.paper.visible = po.kt > 0.02;
      if (po === this.focus && Math.floor(t) !== this._ls) { this._ls = Math.floor(t); this.redraw(); }
      if (po.kt === 0) this.paperOwner = null;
    }
    // the first gift glows until it is opened; his portrait gets a soft halo
    const gp = gi.g.getWorldPosition(new THREE.Vector3());
    const gl = !gi.open ? smoothstep(T.GIFTS + 2.5, T.GIFTS + 5, t) : 0;
    this.glow.visible = gl > 0; this.glow.position.set(gp.x, gp.y + 0.55, gp.z); this.glow.scale.setScalar(1.9 + 0.35 * Math.sin(t * 3));
    this.glow.material.opacity = gl * (0.55 + 0.25 * Math.sin(t * 3));
    if (gi.bow) { const b = clamp(heroT / 0.9); gi.bow.position.y = 0.53 + b * 1.4; gi.bow.scale.setScalar(Math.max(1e-4, 0.28 * 0.52 * (1 - b * b))); }
    const h = this.hero; this.heroGlow.visible = gi.open && h.sprite.visible;
    if (this.heroGlow.visible) { this.heroGlow.position.copy(h.sprite.position); this.heroGlow.scale.set(h.sprite.scale.x * 2, h.sprite.scale.x * 2, 1); this.heroGlow.material.opacity = 0.28 * Math.min(1, h.sprite.material.opacity) * (1 - ease(h.kt)); }
    if (!this.hintShown && t > T.ORNAMENTS + 7) { this.hintShown = true; document.body.classList.add('hintOn'); setTimeout(() => document.body.classList.remove('hintOn'), 9000); }
  }
}

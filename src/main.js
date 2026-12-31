import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

import { TREE, T, STAR_Y } from './config.js';
import { mulberry32, clamp, lerp, smoothstep, easeInOutCubic, patchMaterial } from './util.js';
import { makeGlowTexture, makeRaysTexture, makeSparkleTexture, makeBarkTexture, makeSnowBumpTexture } from './textures.js';
import { generateTree, buildTreeMeshes, tipHeight } from './tree.js';
import { ChristmasLights, Ornaments, Bows, bowGeometry, createGarland, createRibbon, createGifts, createSnowClumps } from './decor.js';
import { Star } from './star.js';
import { createSnow, createSparkles, GlitterBursts, createGroundGlints } from './particles.js';
import { createSky, createBokeh, createEnvironment } from './env.js';

const GradeShader = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uTime; uniform vec2 uRes; varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      vec2 q = vUv - 0.5; q.x *= uRes.x / uRes.y;
      float v = smoothstep(1.1, 0.25, length(q));
      c.rgb *= mix(0.5, 1.0, v);
      // gentle warm highlights / cool shadows
      float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
      c.rgb *= mix(vec3(0.96, 0.98, 1.05), vec3(1.04, 1.0, 0.95), smoothstep(0.0, 0.6, l));
      float n = fract(sin(dot(vUv * uRes + fract(uTime) * 91.7, vec2(12.9898, 78.233))) * 43758.5453);
      c.rgb *= 1.0 + (n - 0.5) * 0.05;
      gl_FragColor = c;
    }`,
};

class App {
  constructor(container) {
    this.container = container;
    const qs = new URLSearchParams(location.search);
    this.time = parseFloat(qs.get('t') || '0');
    this.speed = parseFloat(qs.get('speed') || '1');
    this.paused = false;
    this.started = !!qs.get('t') || qs.has('capture');
    // quality preset: phones/tablets get a lighter tree, everyone gets adaptive resolution
    const mobile = matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 600;
    const high = qs.get('q') === 'high';
    this.Q = mobile
      ? { spacing: 0.026, pr: 1, samples: 2, snow: 2000, sparkles: 260, shadow: 1024 }
      : { spacing: high ? 0.0152 : 0.018, pr: high ? 2 : 1.25, samples: (window.devicePixelRatio || 1) > 1 && !high ? 2 : 4, snow: 3200, sparkles: 400, shadow: 1024 };
    this.rnd = mulberry32(2024);
    this.disposables = [];
    this.listeners = [];

    // ---------------------------------------------------------- renderer
    const r = (this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: qs.has('capture') }));
    this.maxPR = Math.min(window.devicePixelRatio || 1, this.Q.pr);
    this.pr = this.maxPR;
    r.setPixelRatio(this.pr);
    r.setSize(innerWidth, innerHeight);
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.05;
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    container.appendChild(r.domElement);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x0a0d16, 0.024);
    this.camera = new THREE.PerspectiveCamera(35, innerWidth / innerHeight, 0.1, 200);
    this.az = 0;
    this.pointer = new THREE.Vector2();
    this.pointerS = new THREE.Vector2();

    this.U = {
      uTime: { value: 0 }, uScale: { value: 1 }, uSnow: { value: 0 }, uAmb: { value: 0 },
      uSnowFall: { value: 0 }, uSparkle: { value: 0 }, uRibbon: { value: 0 },
    };

    this.tex = { glow: makeGlowTexture(), rays: makeRaysTexture(), sparkle: makeSparkleTexture() };
    const envRT = createEnvironment(r, this.rnd);
    this.scene.environment = envRT.texture;
    this.disposables.push(envRT, ...Object.values(this.tex));

    this.buildWorld();
    this.buildLights();
    this.buildComposer();
    this.bindEvents();
    this.onResize();
    this.precompile();

    this.clock = new THREE.Clock();
    this.frameTimes = [];
    this.loop = this.loop.bind(this);
    this.raf = requestAnimationFrame(this.loop);
  }

  // ============================================================ world
  buildWorld() {
    const { scene, U, rnd } = this;
    scene.add(createSky(U));
    this.bokeh = createBokeh(this.tex.glow, rnd);
    scene.add(this.bokeh.group);

    // snowy ground
    const bump = makeSnowBumpTexture();
    this.disposables.push(bump);
    const ground = new THREE.Mesh(new THREE.CircleGeometry(45, 128).rotateX(-Math.PI / 2),
      patchMaterial(new THREE.MeshStandardMaterial({ color: '#5d6679', roughness: 0.93, bumpMap: bump, bumpScale: 1.2, envMapIntensity: 0.15 }), 'ground', {}, {
        vertexHead: 'varying vec3 vWP;',
        vertexBody: 'vWP = (modelMatrix * vec4(transformed, 1.0)).xyz;',
        fragmentHead: 'varying vec3 vWP;',
        fragment: [['#include <opaque_fragment>', 'gl_FragColor.rgb = mix(vec3(0.0030, 0.0040, 0.0080), gl_FragColor.rgb, smoothstep(16.0, 3.0, length(vWP.xz)));']],
      }));
    ground.receiveShadow = true;
    scene.add(ground);
    this.floorGlow = new THREE.Mesh(new THREE.PlaneGeometry(10, 10).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({
      map: this.tex.glow, color: new THREE.Color('#ffa640').multiplyScalar(0.9), blending: THREE.AdditiveBlending,
      transparent: true, depthWrite: false, opacity: 0,
    }));
    this.floorGlow.position.y = 0.02;
    scene.add(this.floorGlow);
    this.glints = createGroundGlints(1800, rnd, U);
    scene.add(this.glints);

    // tree
    const t0 = performance.now();
    const data = generateTree(1225, { spacing: this.Q.spacing });
    this.surfaceR = data.surfaceR;
    this.lights = new ChristmasLights(data.surfaceR, rnd, U);
    const links = this.lights.linkNeedles(data.needles.pos, data.needles.n);
    const bark = makeBarkTexture();
    this.disposables.push(bark, this.lights.tex);
    this.tree = buildTreeMeshes(data, U, this.lights.tex, links, bark);
    scene.add(this.tree.group, this.lights.group);
    console.info(`[tree] ${this.tree.count.toLocaleString()} needles, ${data.wood.n} branch segments, ${this.lights.count} lights — ${(performance.now() - t0).toFixed(0)} ms`);

    // decorations
    this.ornaments = new Ornaments(data.surfaceR, rnd, this.lights.items.map((b) => b.p));
    scene.add(this.ornaments.group);
    this.garland = createGarland(data.surfaceR, rnd, U);
    scene.add(this.garland);
    this.ribbon = createRibbon(data.surfaceR, U);
    scene.add(this.ribbon);
    const bg = bowGeometry();
    this.bows = new Bows(data.surfaceR, rnd, bg);
    scene.add(this.bows.mesh);
    this.gifts = createGifts(bg, rnd);
    scene.add(this.gifts.group);
    scene.add(createSnowClumps(data.snowSpots, rnd, U));

    this.star = new Star(this.tex);
    scene.add(this.star.group);

    // particles
    scene.add(createSnow(this.Q.snow, rnd, U));
    scene.add(createSparkles(this.Q.sparkles, rnd, U));
    this.bursts = new GlitterBursts(rnd, U);
    scene.add(this.bursts.points);
    this.nextBurst = T.SPARKLE + 2;
    this.burstOrigins = this.ornaments.worldCenters();

    // the glowing seed of life
    const mk = (color, k) => new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.tex.glow, color: new THREE.Color(color).multiplyScalar(k), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
    }));
    this.seed = new THREE.Group();
    this.seedHalo = mk('#b8ff9a', 1.2);
    this.seedCore = mk('#fff6d8', 4);
    this.seedRays = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex.sparkle, color: new THREE.Color('#e8ffd0').multiplyScalar(2), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
    this.seed.add(this.seedHalo, this.seedCore, this.seedRays);
    this.seed.renderOrder = 6;
    scene.add(this.seed);
  }

  buildLights() {
    const s = this.scene;
    this.hemi = new THREE.HemisphereLight('#3a4f7a', '#1c130a', 0);
    s.add(this.hemi);

    const moon = (this.moon = new THREE.DirectionalLight('#a9bfff', 0));
    moon.position.set(-7, 13, 7);
    moon.target.position.set(0, 3, 0);
    moon.castShadow = true;
    moon.shadow.mapSize.set(this.Q.shadow, this.Q.shadow);
    Object.assign(moon.shadow.camera, { left: -6, right: 6, top: 9, bottom: -2, near: 2, far: 40 });
    moon.shadow.bias = -0.0004;
    moon.shadow.normalBias = 0.02;
        s.add(moon, moon.target);

    const key = (this.key = new THREE.SpotLight('#ffd7a8', 0, 45, 0.55, 0.85, 2));
    key.position.set(7, 9, 11);
    key.target.position.set(0, 3.4, 0);
    s.add(key, key.target);

    this.rim = new THREE.DirectionalLight('#7f9cff', 0);
    this.rim.position.set(2, 7, -11);
    s.add(this.rim);

    this.under = new THREE.PointLight('#ffa640', 0, 9, 2);
    this.under.position.set(0, 0.5, 0);
    s.add(this.under);

    // a handful of real coloured lights inside the crown for true bounce on ornaments
    const cols = ['#ff3030', '#3a6bff', '#b54bff', '#ffc53a'];
    this.colorLights = cols.map((c, i) => {
      const y = lerp(1.2, TREE.H - 1.6, i / (cols.length - 1));
      const th = i * 2.3;
      const rr = this.surfaceR(y, th) * 0.75;
      const l = new THREE.PointLight(c, 0, 3.2, 2);
      l.position.set(Math.cos(th) * rr, y, Math.sin(th) * rr);
      l.userData.ph = i * 1.7;
      s.add(l);
      return l;
    });

    this.seedLight = new THREE.PointLight('#c8ff9a', 0, 4, 2);
    s.add(this.seedLight);
  }

  buildComposer() {
    const r = this.renderer;
    const rt = new THREE.WebGLRenderTarget(innerWidth * this.pr, innerHeight * this.pr, { type: THREE.HalfFloatType, samples: this.Q.samples });
    this.composer = new EffectComposer(r, rt);
    // The RenderPass draws into renderTarget2 (the initial read buffer); only it needs MSAA.
    this.composer.renderTarget1.samples = 0;
    this.sceneRT = this.composer.renderTarget2;
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.7, 0.5, 0.86);
    this.composer.addPass(this.bloom);
    this.grade = new ShaderPass(GradeShader);
    this.composer.addPass(this.grade);
    this.composer.addPass(new OutputPass());
  }

  /** Compile every shader up front so nothing hitches when a phase first appears. */
  precompile() {
    const hidden = [];
    this.scene.traverse((o) => { if (!o.visible) { hidden.push(o); o.visible = true; } });
    this.updateCamera(0, 0);
    this.renderer.compile(this.scene, this.camera);
    this.composer.render();
    for (const o of hidden) o.visible = false;
  }

  /** Called from the intro card: begin the show. */
  start() {
    this.started = true;
    this.restart();
    this.clock.getDelta();
  }

  // ============================================================ events
  on(target, type, fn, opts) {
    target.addEventListener(type, fn, opts);
    this.listeners.push([target, type, fn, opts]);
  }

  bindEvents() {
    this.on(window, 'resize', () => this.onResize());
    this.on(window, 'pointermove', (e) => this.pointer.set((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1));
    this.on(window, 'keydown', (e) => {
      if (e.code === 'Space' && this.started) { this.paused = !this.paused; this.onPause?.(this.paused); e.preventDefault(); }
      if (e.key === 'r' || e.key === 'R') { this.restart(); this.onRestart?.(); }
      if (e.key === 'ArrowRight') this.time += 5;
    });
    this.on(document, 'visibilitychange', () => { if (!document.hidden) this.clock.getDelta(); });
  }

  restart() {
    this.time = 0;
    this.az = 0;
    this.nextBurst = T.SPARKLE + 2;
    this.bursts.reset();
  }

  onResize() {
    const w = innerWidth, h = innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(this.pr);
    this.renderer.setSize(w, h);
    this.composer.setPixelRatio(this.pr);
    this.composer.setSize(w, h);
    this.bloom.resolution.set(w, h);
    this.grade.uniforms.uRes.value.set(w * this.pr, h * this.pr);
    const fovR = THREE.MathUtils.degToRad(this.camera.fov);
    this.U.uScale.value = (h * this.pr) / (2 * Math.tan(fovR / 2));
    // fit the whole tree (gifts -> star glow) into view
    const tanV = Math.tan(fovR / 2), tanH = tanV * this.camera.aspect;
    this.dist = Math.max(4.9 / tanV, 3.9 / tanH) * 1.05;
  }

  // ============================================================ frame
  loop() {
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(this.clock.getDelta(), 0.05);
    if (!this.paused && this.started) this.time += dt * this.speed;
    this.update(this.time, this.paused ? 0 : dt * this.speed);
    this.composer.render();
    this.adaptQuality(dt);
  }

  update(t, dt) {
    const U = this.U;
    U.uTime.value = t;
    // the tree is static once fully grown & decorated -> stop re-rendering the shadow map
    this.renderer.shadowMap.autoUpdate = t < T.GIFTS + 4;
    this.grade.uniforms.uTime.value = t;
    const amb = smoothstep(1.8, 11, t);
    U.uAmb.value = amb;
    this.scene.environmentIntensity = 0.15 + 0.85 * amb;

    // lighting ramps
    this.hemi.intensity = 0.4 * amb;
    this.moon.intensity = 0.8 * amb;
    this.key.intensity = 85 * amb;
    this.rim.intensity = 1.1 * amb;
    const underK = smoothstep(4, 13, t);
    this.under.intensity = 7 * underK * (1 + 0.05 * Math.sin(t * 1.7));
    this.floorGlow.material.opacity = 0.55 * underK;

    // tree + seed
    this.tree.update(t);
    this.updateSeed(t);

    // decorations
    this.lights.update(t);
    const lOn = this.lights.on;
    for (const l of this.colorLights) l.intensity = lOn * 2.8 * (0.85 + 0.15 * Math.sin(t * 2 + l.userData.ph));
    this.bokeh.update(t, smoothstep(T.LIGHTS, T.LIGHTS + 6, t));
    this.ornaments.update(t);
    this.bows.update(t);
    this.gifts.update(t);
    U.uRibbon.value = easeInOutCubic(clamp((t - T.RIBBON) / T.RIBBON_DUR));
    this.ribbon.visible = U.uRibbon.value > 0;

    // camera before star (star faces camera)
    this.updateCamera(t, dt);
    this.star.update(t, this.az);

    // atmosphere
    U.uSnowFall.value = smoothstep(T.SNOW, T.SNOW + 6, t);
    U.uSparkle.value = smoothstep(T.SPARKLE, T.SPARKLE + 3, t);
    U.uSnow.value = smoothstep(T.BRANCH_SNOW, T.BRANCH_SNOW + 12, t) * 0.4;
    if (t > this.nextBurst) {
      const useStar = this.rnd() < 0.2;
      const o = useStar
        ? new THREE.Vector3(0, STAR_Y, 0)
        : this.burstOrigins[Math.floor(this.rnd() * this.burstOrigins.length)];
      this.bursts.trigger(o, t);
      this.nextBurst = t + 0.9 + this.rnd() * 2.2;
    }
  }

  updateSeed(t) {
    const fadeIn = smoothstep(T.SEED_IN, T.SEED_IN + 1.0, t);
    const growEnd = T.GROW0 + T.GROW_DUR;
    const fadeOut = 1 - smoothstep(growEnd - 0.6, growEnd + 0.8, t);
    const k = fadeIn * fadeOut;
    this.seed.visible = k > 0.001;
    this.seedLight.intensity = k * 3;
    if (!this.seed.visible) return;
    let y;
    if (t < T.SEED_DOWN) y = 3.6;
    else if (t < T.GROW0) y = lerp(3.6, 0.15, easeInOutCubic((t - T.SEED_DOWN) / (T.GROW0 - T.SEED_DOWN)));
    else y = Math.max(0.15, tipHeight(t) + 0.05);
    const pulse = 1 + 0.15 * Math.sin(t * 6) + 0.08 * Math.sin(t * 13.7);
    this.seed.position.set(0, y, 0);
    this.seedLight.position.set(0, y, 0.2);
    const grow = t > T.GROW0 ? 1.3 : 1;
    this.seedHalo.scale.setScalar(1.6 * pulse * grow);
    this.seedHalo.material.opacity = k * 0.8;
    this.seedCore.scale.setScalar(0.35 * pulse);
    this.seedCore.material.opacity = k;
    this.seedRays.scale.setScalar(1.3 * pulse * grow);
    this.seedRays.material.rotation = t * 0.6;
    this.seedRays.material.opacity = k * 0.8;
  }

  updateCamera(t, dt) {
    this.az += 0.075 * smoothstep(T.ORBIT, T.ORBIT + 8, t) * dt;
    this.pointerS.lerp(this.pointer, 0.03);
    const intro = 1 + 0.16 * (1 - easeInOutCubic(clamp(t / 14)));
    const d = this.dist * intro * (1 + 0.008 * Math.sin(t * 0.27));
    const elev = 0.15 + 0.015 * Math.sin(t * 0.19) - this.pointerS.y * 0.04;
    const az = this.az + 0.02 * Math.sin(t * 0.13) - this.pointerS.x * 0.08;
    const target = new THREE.Vector3(0, 3.75 + 0.04 * Math.sin(t * 0.23), 0);
    this.camera.position.set(
      Math.sin(az) * Math.cos(elev) * d,
      target.y + Math.sin(elev) * d,
      Math.cos(az) * Math.cos(elev) * d,
    );
    this.camera.lookAt(target);
  }

  /** Lower the pixel ratio if the GPU can't keep up. */
  adaptQuality(dt) {
    if (!this.started || this.time < 1.5 || document.hidden || dt > 0.2) return;
    this.frameTimes.push(dt);
    if (this.frameTimes.length < 50) return;
    const avg = this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length;
    this.frameTimes.length = 0;
    if (avg > 0.0195) {
      if (this.sceneRT.samples > 2) {
        this.sceneRT.samples = 2;
        this.sceneRT.dispose();
      } else if (this.pr > 1) {
        this.pr = Math.max(1, this.pr - 0.25);
        this.onResize();
      } else return;
      console.info(`[quality] pixel ratio ${this.pr}, MSAA x${this.sceneRT.samples}`);
    }
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    for (const [t, type, fn, o] of this.listeners) t.removeEventListener(type, fn, o);
    this.scene.traverse((o) => {
      o.geometry?.dispose();
      const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      for (const m of mats) {
        for (const v of Object.values(m)) if (v && v.isTexture) v.dispose();
        m.dispose();
      }
      if (o.isInstancedMesh) o.dispose();
    });
    for (const d of this.disposables) d.dispose();
    this.composer.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}

// ---------------------------------------------------------------- page shell: intro card, music, controls
const $ = (id) => document.getElementById(id);
// Mongolian playlist: plays in order, then loops the list
const TRACKS = ['tsasan-ayalguu.mp3', 'shine-jil-hurd.mp3', 'shinejil-irlee.mp3'];
let trackIdx = 0;
const song = new Audio(TRACKS[0]);
song.preload = 'auto';
song.addEventListener('ended', () => { trackIdx = (trackIdx + 1) % TRACKS.length; song.src = TRACKS[trackIdx]; song.play().catch(() => {}); });
let muted = false;

function fadeIn(a, to = 0.85, ms = 2500) {
  a.volume = 0;
  const t0 = performance.now();
  const step = () => {
    const k = Math.min(1, (performance.now() - t0) / ms);
    if (!muted) a.volume = to * k;
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
function playSong(fromStart) {
  if (fromStart) { if (trackIdx !== 0) { trackIdx = 0; song.src = TRACKS[0]; } song.currentTime = 0; }
  song.play().then(() => fadeIn(song)).catch(() => {});
}
function setMuted(m) {
  muted = m;
  song.muted = m;
  $('mute').setAttribute('aria-pressed', String(m));
  $('mute').setAttribute('aria-label', m ? 'Дууг асаах' : 'Дууг хаах');
}

// let the intro card paint before the (heavy) tree generation runs
requestAnimationFrame(() => setTimeout(() => {
  const app = new App($('app'));
  window.__app = app;
  app.onRestart = () => playSong(true);
  app.onPause = (p) => (p ? song.pause() : song.play().catch(() => {}));
  document.body.classList.add('ready');
  if (app.started) { document.body.classList.add('playing'); return; }
  $('begin').disabled = false;
  $('begin').addEventListener('click', () => {
    document.body.classList.add('playing');
    app.start();
    playSong(true);
  });
  $('mute').addEventListener('click', () => setMuted(!muted));
  setupLetter();
  $('replay').addEventListener('click', () => { app.restart(); playSong(true); });
  window.addEventListener('pagehide', () => { song.pause(); app.dispose(); }, { once: true });
  if (import.meta.hot) import.meta.hot.dispose(() => { song.pause(); app.dispose(); });
}, 30));

// ---------------------------------------------------------------- Mongolian greeting + letter
// Өөрийн үгээ эндээс засна. Нэр: ?name=Номин&from=Бат
function setupLetter() {
  const q = new URLSearchParams(location.search);
  const name = q.get('name') || 'Чингүүн', from = q.get('from') || 'Мөнх-Оргил';
  $('greet').textContent = `${name}-д зориулав, 2027 оны босгон дээр`;
  $('lh').textContent = `Хайрт ${name} минь,`;
  $('lb').innerHTML = [
    '2026 онд чамтай танилцаж, хамтдаа хөгжилтэй цагийг өнгөрүүлсэн минь миний хувьд үнэхээр азтай хэрэг байлаа. Чи миний хамгийн сайн найзуудын нэг шүү.',
    'Чи найзын хувьд ч, ах дүү шиг минь ч үнэхээр хамгийн сайн нь. Чамайг ухаалаг, шударга, ер нь үнэхээр сайн залуу гэдгийг би мэднэ.',
    'Цаашдаа ч бид үргэлж хамт гадуур гарч, сургуулиа төгссөний дараа ч холбоогоо таслалгүй, хамгийн сайн найзууд хэвээрээ байна гэж найдаж байна.',
    'Чамд хамгийн сайн сайхан бүхнийг хүсье: эрүүл энх, эд баялаг, мэдээж хайр дурлал. Бас хааяа миний үгийг сонсож байгаарай шүү, хаха!',
    '<strong>Шинэ оны мэнд хүргэе! 🎉🥂 Ирж буй шинэ он чамд аз жаргал, амжилт бүтээл, инээд хөөрөөр дүүрэн байх болтугай!</strong>'
  ].map((p) => `<p>${p}</p>`).join('');
  $('ls').textContent = `— ${from}`;
  let timer;
  const tick = () => {
    const s = Math.floor((new Date(2027, 0, 1) - new Date()) / 1000);
    if (s <= 0) { $('count').innerHTML = 'Шинэ жилийн мэнд!<b>2027</b>'; return; }
    const p = (v) => String(v).padStart(2, '0'), d = Math.floor(s / 86400);
    $('count').innerHTML = `2027 он гарахад үлдсэн хугацаа<b>${d ? d + ' өдөр ' : ''}${p(Math.floor(s % 86400 / 3600))}:${p(Math.floor(s % 3600 / 60))}:${p(s % 60)}</b>`;
  };
  const close = () => { $('letter').classList.remove('on'); clearInterval(timer); };
  $('letterBtn').addEventListener('click', () => { $('letter').classList.add('on'); tick(); timer = setInterval(tick, 1000); });
  $('closeLetter').addEventListener('click', close);
  $('letter').addEventListener('pointerdown', (e) => { if (e.target === $('letter')) close(); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') { close(); closeMemory(); } });
  setupMemory();
}

// ---------------------------------------------------------------- memories: photo slideshow + video
const MEMORIES = [
  { src: 'photos/01.jpg', cap: 'Чингүүн — миний хамгийн сайн найз' },
  { src: 'photos/02.jpg', cap: 'Хоёулаа, бүх зүйл сайхан байсан шөнө' },
  { src: 'photos/03.jpg', cap: 'Манай хөвгүүд' },
  { src: 'photos/04.jpg', cap: 'Бүгдээрээ хамт — мартагдашгүй орой' },
  { src: 'photos/05.jpg', cap: 'Инээд, тэврэлт, дурсамж' },
  { src: 'photos/06.jpg', cap: 'Бид бүгд нэг дор' },
  { src: 'photos/07.jpg', cap: 'Харанхуйд ч гэсэн хамт' },
  { src: 'photos/08.jpg', cap: 'Хамгийн сайхан өдрүүдийн нэг' },
  { src: 'photos/09.jpg', cap: 'Найзуудтайгаа хамт' },
  { src: 'photos/10.jpg', cap: 'Хамгийн сайхан шөнө' },
  { video: 'memory.mp4', poster: 'photos/01.jpg', cap: 'Бидний 2026 он' }
];
let memIdx = 0, memTimer, memOpen = false;
function showMem(i) {
  memIdx = (i + MEMORIES.length) % MEMORIES.length;
  const slides = $('stage').children;
  [...slides].forEach((s, k) => { s.classList.toggle('on', k === memIdx); const v = s.querySelector('video'); if (v && k !== memIdx) v.pause(); });
  [...$('dots').children].forEach((d, k) => d.classList.toggle('d', k === memIdx));
  $('cap').textContent = MEMORIES[memIdx].cap;
  clearTimeout(memTimer);
  const cur = MEMORIES[memIdx];
  if (!cur.video) memTimer = setTimeout(() => showMem(memIdx + 1), 5200);
}
function closeMemory() {
  if (!memOpen) return;
  memOpen = false; $('memory').classList.remove('on'); clearTimeout(memTimer);
  $('stage').querySelectorAll('video').forEach((v) => v.pause());
  if (!muted) song.play().catch(() => {});
}
function setupMemory() {
  $('stage').innerHTML = MEMORIES.map((m) => m.video
    ? `<div class="sl"><div class="bg" style="background-image:url(${m.poster})"></div><video src="${m.video}" poster="${m.poster}" controls playsinline preload="none"></video></div>`
    : `<div class="sl"><div class="bg" style="background-image:url(${m.src})"></div><img src="${m.src}" alt="" loading="lazy"></div>`).join('');
  $('dots').innerHTML = MEMORIES.map(() => '<i></i>').join('');
  const v = $('stage').querySelector('video');
  v.addEventListener('play', () => song.pause());               // his voice > the music
  v.addEventListener('pause', () => { if (memOpen && !muted) song.play().catch(() => {}); });
  v.addEventListener('ended', () => showMem(0));
  $('memBtn').addEventListener('click', () => { memOpen = true; $('memory').classList.add('on'); showMem(0); });
  $('closeMem').addEventListener('click', closeMemory);
  $('prevM').addEventListener('click', () => showMem(memIdx - 1));
  $('nextM').addEventListener('click', () => showMem(memIdx + 1));
}

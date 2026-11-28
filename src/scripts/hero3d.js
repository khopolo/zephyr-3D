// Zephyr 3D hero: chrome Z on a lit pedestal, holo panels, skyline, particles, bloom.
// Lazy-loaded by HeroScene.astro, so none of this ships until the hero has painted.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const BG = 0x04102b;
const CYAN = 0x2fc9ff;
const BLUE = 0x1e7bff;

/** The Z outline from the v0 SVG logo (viewBox units), so 2D and 3D marks match. */
const Z_PATH = [[205, 120], [415, 120], [409, 154], [287, 304], [407, 304], [399, 344], [190, 344], [196, 308], [316, 160], [200, 160]];

function makeZ() {
  const k = 1 / 68;
  const shape = new THREE.Shape();
  Z_PATH.forEach(([x, y], i) => {
    const px = (x - 302) * k, py = -(y - 232) * k;
    i ? shape.lineTo(px, py) : shape.moveTo(px, py);
  });
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.62, bevelEnabled: true, bevelThickness: 0.09, bevelSize: 0.06, bevelSegments: 5, curveSegments: 4,
  });
  geo.center();
  const mat = new THREE.MeshPhysicalMaterial({
    color: 0x1e6dff, metalness: 0.85, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.1, envMapIntensity: 0.9,
  });
  const z = new THREE.Mesh(geo, mat);
  // Thin glowing outline on the edges; bloom picks it up.
  const edges = new THREE.LineSegments(
    new THREE.EdgesGeometry(geo, 30),
    new THREE.LineBasicMaterial({ color: 0x9fe4ff, transparent: true, opacity: 0.35 }),
  );
  z.add(edges);
  return z;
}

function neonRing(radius, tube, color, intensity = 3) {
  const m = new THREE.Mesh(
    new THREE.TorusGeometry(radius, tube, 12, 160),
    new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: intensity, toneMapped: false }),
  );
  m.rotation.x = Math.PI / 2;
  return m;
}

function makePedestal() {
  const g = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: 0x0c2560, metalness: 0.9, roughness: 0.35 });
  const tiers = [[2.5, 0.22, -0.02], [2.0, 0.2, 0.2], [1.5, 0.18, 0.4]];
  tiers.forEach(([r, h, y]) => {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.02, h, 96), metal);
    c.position.y = y;
    g.add(c);
    const ring = neonRing(r, 0.018, 0x7fdcff, 2.4);
    ring.position.y = y + h / 2;
    g.add(ring);
  });
  const floorRing = neonRing(3.35, 0.03, CYAN, 4);
  floorRing.position.y = -0.12;
  g.add(floorRing);
  g.userData.rings = g.children.filter((c) => c.geometry.type === 'TorusGeometry');

  // Soft glow pool on the floor and on the top tier.
  const glowTex = radialTexture('rgba(47,201,255,0.9)', 'rgba(30,123,255,0)');
  const pool = new THREE.Mesh(
    new THREE.PlaneGeometry(9, 9),
    new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, opacity: 0.25, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  pool.rotation.x = -Math.PI / 2;
  pool.position.y = -0.13;
  g.add(pool);
  const top = pool.clone();
  top.material = pool.material.clone();
  top.material.opacity = 0.35;
  top.scale.setScalar(0.32);
  top.position.y = 0.5;
  g.add(top);
  return g;
}

function radialTexture(inner, outer) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d');
  const gr = x.createRadialGradient(128, 128, 0, 128, 128, 128);
  gr.addColorStop(0, inner);
  gr.addColorStop(1, outer);
  x.fillStyle = gr;
  x.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Holo panel: glassy rounded card with a glyph drawn in 2D canvas (cloud-lock, code, chart, shield). */
function holoPanel(kind) {
  const W = 256, H = 300;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const x = c.getContext('2d');
  const r = 22;
  x.beginPath();
  x.roundRect(6, 6, W - 12, H - 12, r);
  const fill = x.createLinearGradient(0, 0, W, H);
  fill.addColorStop(0, 'rgba(42,111,255,0.22)');
  fill.addColorStop(1, 'rgba(10,42,122,0.12)');
  x.fillStyle = fill;
  x.fill();
  x.lineWidth = 5;
  x.strokeStyle = 'rgba(95,196,255,0.95)';
  x.stroke();
  x.strokeStyle = '#d4f4ff';
  x.fillStyle = '#d4f4ff';
  x.lineWidth = 10;
  x.lineCap = 'round';
  x.lineJoin = 'round';
  x.save();
  x.translate(W / 2, H / 2);
  x.beginPath();
  if (kind === 'cloud') {
    x.moveTo(-60, 30); x.bezierCurveTo(-100, 30, -100, -30, -55, -28);
    x.bezierCurveTo(-45, -80, 40, -80, 48, -25); x.bezierCurveTo(95, -25, 95, 30, 55, 30); x.closePath();
    x.stroke();
    x.lineWidth = 7; x.strokeRect(-16, 0, 32, 26); x.beginPath(); x.arc(0, 0, 11, Math.PI, 0); x.stroke();
  } else if (kind === 'code') {
    x.moveTo(-30, -40); x.lineTo(-70, 0); x.lineTo(-30, 40);
    x.moveTo(30, -40); x.lineTo(70, 0); x.lineTo(30, 40);
    x.moveTo(14, -55); x.lineTo(-14, 55);
    x.stroke();
  } else if (kind === 'chart') {
    [[-60, 20], [-25, -10], [10, -40], [45, -70]].forEach(([bx, by]) => x.fillRect(bx, by, 26, 80 - by - 20));
  } else {
    x.moveTo(0, -75); x.lineTo(60, -50); x.lineTo(60, 0); x.bezierCurveTo(60, 45, 30, 70, 0, 82);
    x.bezierCurveTo(-30, 70, -60, 45, -60, 0); x.lineTo(-60, -50); x.closePath(); x.stroke();
    x.lineWidth = 8; x.strokeRect(-18, -2, 36, 30); x.beginPath(); x.arc(0, -2, 12, Math.PI, 0); x.stroke();
  }
  x.restore();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return new THREE.Mesh(
    new THREE.PlaneGeometry(1.15, 1.35),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }),
  );
}

/** Night skyline: towers plus lit windows drawn as ONE instanced mesh (a single draw call). */
function makeSkyline() {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0x0a2257, roughness: 0.8, metalness: 0.2 });
  const capMat = new THREE.MeshBasicMaterial({ color: 0x3a8dff, transparent: true, opacity: 0.55 });
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const windows = [];
  for (let i = 0; i < 30; i++) {
    const side = i % 2 ? 1 : -1;
    const w = 0.5 + rnd() * 0.7, h = 1.5 + rnd() * 4.8, d = 0.5 + rnd() * 0.6;
    const x = side * (3.2 + rnd() * 6.5), z = -5 - rnd() * 6;
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    b.position.set(x, h / 2 - 0.4, z);
    g.add(b);
    // Thin glowing roof edge, as in the mockup.
    const cap = new THREE.Mesh(new THREE.BoxGeometry(w * 1.01, 0.025, d * 1.01), capMat);
    cap.position.set(x, h - 0.4, z);
    g.add(cap);
    const cols = Math.max(2, Math.floor(w / 0.16)), rows = Math.floor(h / 0.26);
    for (let r = 1; r < rows; r++) for (let c = 0; c < cols; c++) {
      if (rnd() > 0.24) continue;
      windows.push([x - w / 2 + (c + 0.5) * (w / cols), r * 0.26 - 0.4, z + d / 2 + 0.005]);
    }
  }
  const win = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.055, 0.075),
    new THREE.MeshBasicMaterial({ color: 0x6fc0ff, transparent: true, opacity: 0.75 }),
    windows.length,
  );
  const m = new THREE.Matrix4();
  windows.forEach(([x, y, z], i) => win.setMatrixAt(i, m.makeTranslation(x, y, z)));
  g.add(win);
  return g;
}

/** Vertical gradient texture (bright at the bottom, transparent at the top). */
function verticalFade(rgb, alpha) {
  const c = document.createElement('canvas');
  c.width = 4; c.height = 256;
  const x = c.getContext('2d');
  const gr = x.createLinearGradient(0, 256, 0, 0);
  gr.addColorStop(0, `rgba(${rgb},${alpha})`);
  gr.addColorStop(0.5, `rgba(${rgb},${alpha * 0.35})`);
  gr.addColorStop(1, `rgba(${rgb},0)`);
  x.fillStyle = gr;
  x.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Column of light rising from the pedestal around the Z. */
function makeLightColumn() {
  const mat = new THREE.MeshBasicMaterial({
    map: verticalFade('127,220,255', 0.22), transparent: true, depthWrite: false,
    side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  });
  const g = new THREE.Group();
  [[1.25, 1.45, 3.4, 1], [0.9, 1.05, 2.6, 0.7]].forEach(([rt, rb, h, o]) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, 64, 1, true), mat.clone());
    m.material.opacity = o;
    m.position.y = 0.5 + h / 2;
    g.add(m);
  });
  return g;
}

/** Reflective-looking tech floor: a perspective grid that fades out radially. */
function makeFloorGrid() {
  const S = 512, c = document.createElement('canvas');
  c.width = c.height = S;
  const x = c.getContext('2d');
  x.strokeStyle = 'rgba(47,160,255,0.55)';
  x.lineWidth = 1.5;
  for (let i = 0; i <= S; i += 32) {
    x.beginPath(); x.moveTo(i, 0); x.lineTo(i, S); x.stroke();
    x.beginPath(); x.moveTo(0, i); x.lineTo(S, i); x.stroke();
  }
  x.globalCompositeOperation = 'destination-in';
  const gr = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  gr.addColorStop(0, 'rgba(0,0,0,1)');
  gr.addColorStop(0.55, 'rgba(0,0,0,0.5)');
  gr.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = gr;
  x.fillRect(0, 0, S, S);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 18),
    new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  m.rotation.x = -Math.PI / 2;
  m.position.y = -0.15;
  return m;
}

function makeParticles(count) {
  const pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 12;
    pos[i * 3 + 1] = Math.random() * 6 - 0.5;
    pos[i * 3 + 2] = (Math.random() - 0.5) * 8 - 1;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  return new THREE.Points(geo, new THREE.PointsMaterial({
    color: 0x8fdcff, size: 0.035, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
}

/**
 * Mount the hero scene on `canvas`. Returns a dispose() function.
 * @param {HTMLCanvasElement} canvas
 * @param {{ reducedMotion?: boolean, onReady?: () => void }} [opts]
 */
export function initHero(canvas, { reducedMotion = false, onReady } = {}) {
  // Quality tier: start lower on weak devices, then adapt to measured frame times.
  const nav = /** @type {any} */ (navigator);
  const lowEnd = (nav.hardwareConcurrency || 8) <= 4 || (nav.deviceMemory || 8) <= 4;
  const quality = { bloom: !lowEnd, dprCap: lowEnd ? 1.25 : 2 };

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality.dprCap));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.9;
  renderer.setClearColor(0x000000, 0); // transparent: the CSS hero gradient shows through

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(BG, 9, 20);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 60);
  const lookAt = new THREE.Vector3(0, 1.75, 0);

  // Lights: cool key from upper left, cyan uplight from the pedestal, blue rim from behind.
  scene.add(new THREE.AmbientLight(0x3355aa, 0.4));
  const key = new THREE.DirectionalLight(0xcfe6ff, 1.6);
  key.position.set(-4, 6, 5);
  scene.add(key);
  const up = new THREE.PointLight(CYAN, 7, 7, 1.8);
  up.position.set(0, 0.7, 1.2);
  scene.add(up);
  const rim = new THREE.PointLight(BLUE, 14, 12, 1.6);
  rim.position.set(0, 3, -3);
  scene.add(rim);

  const pedestal = makePedestal();
  scene.add(pedestal);
  scene.add(makeFloorGrid());
  const column = makeLightColumn();
  scene.add(column);

  const zGroup = new THREE.Group();
  const z = makeZ();
  zGroup.add(z);
  zGroup.position.y = 2.4;
  scene.add(zGroup);

  const orbit = neonRing(3.4, 0.012, CYAN, 2);
  orbit.material.transparent = true;
  orbit.material.opacity = 0.6;
  orbit.rotation.set(Math.PI / 2 - 0.32, 0.22, 0);
  orbit.position.y = 2.3;
  scene.add(orbit);

  const panels = [
    ['cloud', -3.1, 3.3, -0.6, 0.45],
    ['code', -2.6, 1.6, 0.6, 0.35],
    ['chart', 3.1, 3.4, -0.6, -0.45],
    ['shield', 2.7, 1.55, 0.5, -0.35],
  ].map(([kind, px, py, pz, ry], i) => {
    const m = holoPanel(kind);
    m.position.set(px, py, pz);
    m.rotation.y = ry;
    m.userData = { baseX: px, baseY: py, phase: i * 1.7 };
    scene.add(m);
    return m;
  });

  scene.add(makeSkyline());
  const particles = makeParticles(window.innerWidth < 700 ? 140 : 320);
  scene.add(particles);

  // Post-processing: bloom for the neon look.
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.45, 0.5, 0.86);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  const render = () => (quality.bloom ? composer.render() : renderer.render(scene, camera));
  const reportQuality = () => { canvas.dataset.quality = `${quality.bloom ? 'bloom' : 'nobloom'}@${renderer.getPixelRatio()}`; };

  // Sizing
  let baseZ = 12.5;
  const resize = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(w, h);
    camera.aspect = w / h;
    baseZ = w / h < 1 ? 14.5 : 12.5;
    camera.updateProjectionMatrix();
    pose(0);
  };

  // Pointer parallax
  const target = { x: 0, y: 0 }, cur = { x: 0, y: 0 };
  const onPointer = (e) => {
    target.x = (e.clientX / window.innerWidth) * 2 - 1;
    target.y = (e.clientY / window.innerHeight) * 2 - 1;
  };
  if (!reducedMotion) window.addEventListener('pointermove', onPointer, { passive: true });

  // Scroll choreography: as the hero scrolls away, the Z turns, the panels spread out,
  // and the camera rises and pulls back toward the products.
  const hero = canvas.closest('section') || canvas.parentElement;
  let scrollT = 0, scrollCur = 0;
  const readScroll = () => {
    const r = hero.getBoundingClientRect();
    scrollT = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height)));
  };
  if (!reducedMotion) window.addEventListener('scroll', readScroll, { passive: true });
  readScroll();

  // Scene pose for time t (seconds). Pure function of state, so a static frame and a live frame match.
  function pose(t) {
    const s = scrollCur;
    zGroup.position.y = 2.4 + Math.sin(t * 1.05) * 0.12 + s * 0.3;
    zGroup.rotation.y = Math.sin(t * 0.35) * 0.32 + cur.x * 0.35 + s * Math.PI * 0.85 - 0.12;
    zGroup.rotation.x = cur.y * 0.08;
    orbit.rotation.z = t * 0.15;
    orbit.rotation.x = Math.PI / 2 - 0.32 + s * 0.25;
    panels.forEach((p) => {
      const u = p.userData;
      p.position.x = u.baseX * (1 + s * 0.45);
      p.position.y = u.baseY + Math.sin(t * 0.9 + u.phase) * 0.08 + s * 0.4;
    });
    const pulse = 1.6 + Math.sin(t * 2) * 0.4;
    pedestal.userData.rings.forEach((r) => { r.material.emissiveIntensity = pulse; });
    column.children.forEach((c, i) => { c.material.opacity = (i ? 0.7 : 1) * (0.8 + Math.sin(t * 1.3 + i) * 0.2); });
    particles.rotation.y = t * 0.02;
    camera.position.set(cur.x * 0.5, 2.4 + s * 1.8, baseZ + s * 3);
    lookAt.y = 1.75 + s * 0.5;
    camera.lookAt(lookAt);
  }

  // Adaptive quality: sample frame times; if the average is below ~40 fps, drop bloom, then resolution.
  let sampleN = 0, sampleSum = 0, downgrades = 0;
  const adapt = (dt) => {
    if (downgrades >= 2) return;
    sampleN++;
    if (sampleN <= 20) return; // skip warm-up (shader compile, texture upload)
    sampleSum += dt;
    if (sampleN < 110) return;
    const avg = sampleSum / (sampleN - 20);
    sampleN = 0; sampleSum = 0;
    if (avg <= 1 / 40) { downgrades = 2; return; } // fast enough: stop measuring
    downgrades++;
    if (quality.bloom) quality.bloom = false;
    else { renderer.setPixelRatio(1); resize(); }
    reportQuality();
  };

  // Loop: runs only while the hero is on screen and the tab is visible.
  // Time accumulates only while running, so the animation resumes where it paused.
  let raf = 0, running = false, onScreen = true, elapsed = 0, lastNow = 0;
  const frame = (now) => {
    const dt = Math.min((now - lastNow) / 1000, 0.1);
    lastNow = now;
    elapsed += dt;
    cur.x += (target.x - cur.x) * 0.05;
    cur.y += (target.y - cur.y) * 0.05;
    scrollCur += (scrollT - scrollCur) * 0.08;
    pose(elapsed);
    render();
    adapt(dt);
    raf = requestAnimationFrame(frame);
  };
  const start = () => {
    if (running || !onScreen || document.hidden || reducedMotion) return;
    running = true;
    lastNow = performance.now(); // resets the delta only; `elapsed` carries on
    raf = requestAnimationFrame(frame);
  };
  const stop = () => { running = false; cancelAnimationFrame(raf); };

  const ro = new ResizeObserver(() => { resize(); if (!running) render(); });
  ro.observe(canvas);
  resize();
  reportQuality();

  const io = new IntersectionObserver(([en]) => { onScreen = en.isIntersecting; onScreen ? start() : stop(); });
  io.observe(canvas);
  const onVis = () => (document.hidden ? stop() : start());
  document.addEventListener('visibilitychange', onVis);

  // First frame, then reveal.
  pose(0);
  render();
  onReady?.();
  start();

  return function dispose() {
    stop();
    io.disconnect();
    ro.disconnect();
    document.removeEventListener('visibilitychange', onVis);
    window.removeEventListener('pointermove', onPointer);
    window.removeEventListener('scroll', readScroll);
    scene.traverse((o) => {
      o.geometry?.dispose();
      const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      mats.forEach((m) => { m.map?.dispose(); m.dispose(); });
    });
    composer.dispose();
    renderer.dispose();
  };
}

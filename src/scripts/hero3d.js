// Zephyr 3D hero: the golden wasp from the Zephyr logo hovering over a lit pedestal, with ants walking
// the orbit ring (as in the logo), holo service panels, a night skyline, gold dust and bloom.
// Lazy-loaded by HeroScene.astro, so none of this ships until the hero has painted.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const BG = 0x0b0906;
const GOLD = 0xf5c84c;
const AMBER = 0xe0a91b;

const canvasTex = (c, srgb = true) => {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
};

/** Gold body texture with wavy black bands. `bands` are [vStart, vEnd] along the lathe profile (0 = top). */
function stripeTexture(bands) {
  const W = 256, H = 512, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const x = c.getContext('2d');
  const base = x.createLinearGradient(0, 0, W, 0);
  base.addColorStop(0, '#c98d0a'); base.addColorStop(0.25, '#ffd24a'); base.addColorStop(0.5, '#e8a90c');
  base.addColorStop(0.75, '#ffd24a'); base.addColorStop(1, '#c98d0a');
  x.fillStyle = base;
  x.fillRect(0, 0, W, H);
  x.fillStyle = '#120c04';
  // Lathe uv.v runs top->tip; canvas textures are flipped, so canvas y = v * H.
  bands.forEach(([a, b], i) => {
    x.beginPath();
    for (let u = 0; u <= W; u += 8) x.lineTo(u, a * H + Math.sin(u / W * Math.PI * 4 + i) * 6);
    for (let u = W; u >= 0; u -= 8) x.lineTo(u, b * H + Math.sin(u / W * Math.PI * 6 + i * 2) * 7);
    x.closePath();
    x.fill();
  });
  return canvasTex(c);
}

/** Wing outline as points (root at origin, extends along +x). Shared by the mesh and its vein texture. */
function wingOutline(len, w) {
  const pts = [];
  for (let i = 0; i <= 24; i++) { const s = i / 24; pts.push([s * len, w * Math.sin(Math.PI * Math.pow(s, 0.75)) * (1 - 0.2 * s)]); }
  for (let i = 23; i >= 1; i--) { const s = i / 24; pts.push([s * len, -w * 0.5 * Math.sin(Math.PI * Math.pow(s, 0.55))]); }
  return pts;
}

function makeWing(len, w, mat) {
  const pts = wingOutline(len, w);
  const shape = new THREE.Shape(pts.map(([px, py]) => new THREE.Vector2(px, py)));
  const geo = new THREE.ShapeGeometry(shape, 1);
  // ShapeGeometry UVs are raw coordinates: normalise to 0..1 so the vein texture lines up.
  const uv = geo.attributes.uv, pos = geo.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / len, (pos.getY(i) + w * 0.5) / (w * 1.5));
  const m = new THREE.Mesh(geo, mat.clone());
  // Vein texture drawn from the same outline.
  const W = 512, H = 256, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const x = c.getContext('2d');
  const map = ([px, py]) => [px / len * W, (1 - (py + w * 0.5) / (w * 1.5)) * H];
  x.beginPath();
  pts.forEach((p, i) => { const [cx, cy] = map(p); i ? x.lineTo(cx, cy) : x.moveTo(cx, cy); });
  x.closePath();
  const fill = x.createLinearGradient(0, 0, W, 0);
  fill.addColorStop(0, 'rgba(240,200,140,0.55)'); fill.addColorStop(1, 'rgba(250,230,200,0.28)');
  x.fillStyle = fill;
  x.fill();
  x.save(); x.clip();
  x.strokeStyle = 'rgba(70,40,12,0.8)'; x.lineWidth = 2.2;
  const root = map([0, 0]);
  [0.18, 0.32, 0.45, 0.6, 0.75, 0.9].forEach((s, i) => {          // fan veins
    const top = map(pts[Math.round(s * 24)]), bot = map([s * len * 0.9, -w * 0.35 * Math.sin(Math.PI * s)]);
    const end = i % 2 ? bot : top;
    x.beginPath(); x.moveTo(root[0], root[1]); x.quadraticCurveTo((root[0] + end[0]) / 2, root[1] - 10, end[0], end[1]); x.stroke();
  });
  x.lineWidth = 1.6;
  [0.35, 0.55, 0.72].forEach((s) => {                                 // cross veins
    const a = map([s * len, w * 0.55 * Math.sin(Math.PI * s)]), b = map([s * len * 1.04, -w * 0.25]);
    x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); x.stroke();
  });
  x.restore();
  x.strokeStyle = 'rgba(50,28,8,0.95)'; x.lineWidth = 5; x.stroke(); // outline
  m.material.map = canvasTex(c);
  return m;
}

const tube = (points, r, mat, seg = 24) =>
  new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), seg, r, 8), mat);

/** The Zephyr wasp, upright like the logo emblem, dorsal side (+z) toward the camera. Origin = thorax. */
function makeWasp() {
  const wasp = new THREE.Group();
  const gloss = { roughness: 0.28, metalness: 0.25, clearcoat: 1, clearcoatRoughness: 0.08 };
  const black = new THREE.MeshPhysicalMaterial({ color: 0x0f0b06, ...gloss, roughness: 0.22 });
  const legGold = new THREE.MeshStandardMaterial({ color: 0xb87a1c, roughness: 0.35, metalness: 0.6 });

  // Abdomen: lathe profile, pointed tip, gold with black bands (tip black).
  const prof = [[0.02, 0], [0.3, -0.06], [0.55, -0.3], [0.68, -0.7], [0.66, -1.1], [0.52, -1.5], [0.28, -1.85], [0.06, -2.05], [0.0, -2.1]]
    .map(([r, y]) => new THREE.Vector2(r, y));
  const abdGeo = new THREE.LatheGeometry(new THREE.SplineCurve(prof).getPoints(40), 48);
  const abd = new THREE.Mesh(abdGeo, new THREE.MeshPhysicalMaterial({
    map: stripeTexture([[0, 0.05], [0.2, 0.3], [0.4, 0.5], [0.6, 0.7], [0.8, 1]]), ...gloss,
  }));
  abd.position.y = -0.6;
  abd.scale.z = 0.85;
  wasp.add(abd);
  const petiole = new THREE.Mesh(new THREE.SphereGeometry(0.15, 20, 14), black);
  petiole.position.y = -0.52;
  wasp.add(petiole);

  // Thorax: gold with a black central marking (sphere u=0.25 faces +z).
  const tc = document.createElement('canvas'); tc.width = 256; tc.height = 128;
  const tx = tc.getContext('2d');
  tx.fillStyle = '#f2b705'; tx.fillRect(0, 0, 256, 128);
  tx.fillStyle = '#120c04';
  tx.beginPath(); tx.moveTo(44, 20); tx.lineTo(84, 20); tx.lineTo(74, 90); tx.lineTo(54, 90); tx.closePath(); tx.fill();
  tx.fillRect(0, 0, 256, 14); tx.fillRect(0, 112, 256, 16);
  tx.beginPath(); tx.ellipse(192, 64, 40, 30, 0, 0, Math.PI * 2); tx.fill();
  const thorax = new THREE.Mesh(new THREE.SphereGeometry(0.5, 40, 28), new THREE.MeshPhysicalMaterial({ map: canvasTex(tc), ...gloss }));
  thorax.scale.set(1, 1.08, 0.85);
  wasp.add(thorax);

  // Head + compound eyes + mandibles.
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.36, 32, 24), black);
  head.scale.set(1.15, 0.8, 0.85);
  head.position.y = 0.72;
  wasp.add(head);
  const eyeMat = new THREE.MeshPhysicalMaterial({ color: 0x1a1208, roughness: 0.1, metalness: 0.4, clearcoat: 1 });
  [-1, 1].forEach((sx) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.17, 24, 16), eyeMat);
    eye.position.set(sx * 0.28, 0.8, 0.1);
    eye.scale.set(0.9, 1.15, 0.9);
    wasp.add(eye);
    const face = new THREE.Mesh(new THREE.SphereGeometry(0.08, 16, 12), new THREE.MeshPhysicalMaterial({ color: 0xf2b705, ...gloss }));
    face.position.set(sx * 0.12, 0.62, 0.24);
    face.scale.set(1, 0.7, 0.6);
    wasp.add(face);
  });

  // Antennae (elbowed), legs (black femur, gold tibia) — mirrored pairs.
  [-1, 1].forEach((sx) => {
    wasp.add(tube([[0.1, 0.95, 0.15], [0.3, 1.3, 0.25], [0.48, 1.75, 0.2], [0.95, 2.1, 0.05], [1.45, 2.2, -0.1]].map(([x, y, z]) => [sx * x, y, z]), 0.032, black, 40));
    [
      [[0.3, 0.25, 0], [0.55, 0.5, 0.06], [0.6, 1.0, 0.02]],
      [[0.34, 0.0, 0], [0.8, -0.22, 0.06], [0.92, -1.05, 0]],
      [[0.28, -0.3, 0], [0.72, -0.85, 0.06], [1.05, -2.25, 0]],
    ].forEach(([root, knee, foot]) => {
      const m = (p) => [sx * p[0], p[1], p[2]];
      wasp.add(tube([m(root), m([(root[0] + knee[0]) / 2, (root[1] + knee[1]) / 2 + 0.05, 0.05]), m(knee)], 0.05, black, 12));
      wasp.add(tube([m(knee), m([(knee[0] + foot[0]) / 2 + 0.05, (knee[1] + foot[1]) / 2, 0.04]), m(foot)], 0.035, legGold, 16));
    });
  });

  // Wings: forewing up-and-out, hindwing down-and-out, as in the logo. Translucent, veined, iridescent.
  const wingMat = new THREE.MeshPhysicalMaterial({
    transparent: true, side: THREE.DoubleSide, depthWrite: false, roughness: 0.2, metalness: 0,
    iridescence: 0.7, iridescenceIOR: 1.3, clearcoat: 0.6,
  });
  const flappers = [];
  [-1, 1].forEach((sx) => {
    const side = new THREE.Group();
    side.scale.x = sx; // mirror the left side
    side.position.set(sx * 0.3, 0.12, 0.08);
    [[2.7, 0.62, 0.4, 0], [2.1, 0.5, -0.3, -0.12]].forEach(([len, w, rz, y], i) => {
      const flap = new THREE.Group();
      flap.position.y = y;
      flap.rotation.z = rz;
      flap.userData = { phase: i * 0.6 };
      flap.add(makeWing(len, w, wingMat));
      side.add(flap);
      flappers.push(flap);
    });
    wasp.add(side);
  });
  wasp.userData.flappers = flappers;
  wasp.scale.setScalar(0.74);
  return wasp;
}

/** Small striped ant built facing +y with legs reaching +z (so it can walk the underside-up ring plane). */
function makeAnt(mats) {
  const g = new THREE.Group();
  const body = (r, y, sy, mat) => {
    const m = new THREE.Mesh(mats.sphere, mat);
    m.scale.set(r, r * sy, r);
    m.position.set(0, y, -0.07);
    g.add(m);
  };
  body(0.045, 0.13, 1.1, mats.black);   // head
  body(0.04, 0.05, 1.6, mats.black);    // thorax
  body(0.07, -0.08, 1.35, mats.gaster); // gaster
  const v = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  [-1, 1].forEach((sx) => [0.09, 0.05, 0.01].forEach((y, i) => {
    const from = new THREE.Vector3(0, y, -0.07), to = new THREE.Vector3(sx * 0.12, y + (i - 1) * 0.06, 0);
    v.subVectors(to, from);
    const leg = new THREE.Mesh(mats.leg, mats.black);
    leg.scale.y = v.length();
    leg.position.copy(from).addScaledVector(v, 0.5);
    leg.quaternion.setFromUnitVectors(up, v.normalize());
    g.add(leg);
  }));
  return g;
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
  const metal = new THREE.MeshStandardMaterial({ color: 0x2a1f10, metalness: 0.9, roughness: 0.32 });
  const tiers = [[2.5, 0.22, -0.02], [2.0, 0.2, 0.2], [1.5, 0.18, 0.4]];
  tiers.forEach(([r, h, y]) => {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.02, h, 96), metal);
    c.position.y = y;
    g.add(c);
    const ring = neonRing(r, 0.018, 0xffd27a, 2.4);
    ring.position.y = y + h / 2;
    g.add(ring);
  });
  const floorRing = neonRing(3.35, 0.03, GOLD, 4);
  floorRing.position.y = -0.12;
  g.add(floorRing);
  g.userData.rings = g.children.filter((c) => c.geometry.type === 'TorusGeometry');

  // Soft glow pool on the floor and on the top tier.
  const glowTex = radialTexture('rgba(245,200,76,0.9)', 'rgba(224,169,27,0)');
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
  fill.addColorStop(0, 'rgba(224,169,27,0.2)');
  fill.addColorStop(1, 'rgba(120,80,20,0.1)');
  x.fillStyle = fill;
  x.fill();
  x.lineWidth = 5;
  x.strokeStyle = 'rgba(245,200,76,0.95)';
  x.stroke();
  x.strokeStyle = '#fff1c9';
  x.fillStyle = '#fff1c9';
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
  const mat = new THREE.MeshStandardMaterial({ color: 0x17110a, roughness: 0.8, metalness: 0.2 });
  const capMat = new THREE.MeshBasicMaterial({ color: 0xe0a91b, transparent: true, opacity: 0.5 });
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
    new THREE.MeshBasicMaterial({ color: 0xffc861, transparent: true, opacity: 0.7 }),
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
    map: verticalFade('255,205,110', 0.09), transparent: true, depthWrite: false,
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
  x.strokeStyle = 'rgba(224,169,27,0.5)';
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
    color: 0xffd98a, size: 0.035, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
}

/**
 * Mount the hero scene on `canvas`. Returns a dispose() function.
 * @param {HTMLCanvasElement} canvas
 * @param {{ reducedMotion?: boolean, onReady?: () => void, onTooSlow?: () => void }} [opts]
 */
export function initHero(canvas, { reducedMotion = false, onReady, onTooSlow } = {}) {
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

  // Lights: warm key from upper left, gold uplight from the pedestal, amber rim from behind.
  scene.add(new THREE.AmbientLight(0x6b5230, 0.45));
  const key = new THREE.DirectionalLight(0xfff1dc, 1.8);
  key.position.set(-4, 6, 5);
  scene.add(key);
  const up = new THREE.PointLight(GOLD, 7, 7, 1.8);
  up.position.set(0, 0.7, 1.2);
  scene.add(up);
  const rim = new THREE.PointLight(AMBER, 12, 12, 1.6);
  rim.position.set(0, 3, -3);
  scene.add(rim);

  const pedestal = makePedestal();
  scene.add(pedestal);
  scene.add(makeFloorGrid());
  const column = makeLightColumn();
  scene.add(column);

  const emblem = new THREE.Group();
  const wasp = makeWasp();
  emblem.add(wasp);
  emblem.position.y = 2.55;
  scene.add(emblem);

  const orbit = neonRing(3.4, 0.012, GOLD, 2);
  orbit.material.transparent = true;
  orbit.material.opacity = 0.6;
  orbit.rotation.set(Math.PI / 2 - 0.32, 0.22, 0);
  orbit.position.y = 2.3;
  scene.add(orbit);

  // Ants walking the orbit ring, as they circle the wasp in the logo. Children of the ring so they follow its tilt.
  const antMats = {
    sphere: new THREE.SphereGeometry(1, 14, 10),
    leg: new THREE.CylinderGeometry(0.008, 0.006, 1, 5),
    black: new THREE.MeshPhysicalMaterial({ color: 0x120c05, roughness: 0.3, metalness: 0.3, clearcoat: 1 }),
    gaster: new THREE.MeshPhysicalMaterial({ map: stripeTexture([[0, 0.25], [0.45, 0.55], [0.75, 1]]), roughness: 0.3, clearcoat: 1 }),
  };
  const ants = Array.from({ length: 7 }, (_, i) => {
    const a = makeAnt(antMats);
    a.scale.setScalar(1.15);
    a.userData.offset = (i / 7) * Math.PI * 2 + (i % 2) * 0.25;
    orbit.add(a);
    return a;
  });
  const placeAnts = (t) => ants.forEach((a, i) => {
    const th = a.userData.offset + t * 0.12;
    a.position.set(Math.cos(th) * 3.4, Math.sin(th) * 3.4, -0.012);
    a.rotation.z = th;                                   // face along the ring's tangent
    a.children[2].rotation.z = Math.sin(t * 9 + i) * 0.08; // gaster sway
  });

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
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.38, 0.5, 0.88);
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
    // Wasp hovers: gentle bob and sway, wings beat (fore and hind slightly out of phase).
    emblem.position.y = 2.55 + Math.sin(t * 1.6) * 0.1 + s * 0.3;
    emblem.rotation.y = Math.sin(t * 0.35) * 0.28 + cur.x * 0.35 + s * Math.PI * 0.6;
    emblem.rotation.x = cur.y * 0.08 - 0.08;
    emblem.rotation.z = Math.sin(t * 0.8) * 0.03;
    wasp.userData.flappers.forEach((f) => { f.rotation.y = Math.sin(t * 26 + f.userData.phase) * 0.32; });
    orbit.rotation.z = t * 0.15;
    placeAnts(t);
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
  // A device that still can't keep up (below ~20 fps), or is hopeless from the start (below ~10 fps), gets the still
  // picture back, so the page stays quick to respond.
  let sampleN = 0, sampleSum = 0, warmSum = 0, warmN = 0, downgrades = 0, tooSlow = false;
  const adapt = (dt) => {
    if (downgrades >= 3) return;
    // Skip warm-up (shader compile, texture upload): 20 frames, or 1.5 seconds on a slow device.
    if (sampleN === 0 && (warmSum += dt) < 1.5 && ++warmN <= 20) return;
    sampleN++;
    sampleSum += dt;
    if (sampleN < 90 && (sampleSum < 2 || sampleN < 8)) return;
    const avg = sampleSum / sampleN;
    sampleN = 0; sampleSum = 0; warmSum = 0; warmN = 0;
    if (avg > 1 / 10 || (downgrades === 2 && avg > 1 / 20)) { downgrades = 3; tooSlow = true; stop(); onTooSlow?.(); return; }
    if (avg <= 1 / 40 || downgrades === 2) { downgrades = 3; return; } // fast enough, or as light as it gets: stop measuring
    downgrades++;
    if (quality.bloom) quality.bloom = false;
    else { renderer.setPixelRatio(1); resize(); }
    reportQuality();
  };

  // Loop: runs only while the hero is on screen and the tab is visible.
  // Time accumulates only while running, so the animation resumes where it paused.
  let raf = 0, running = false, onScreen = true, elapsed = 0, lastNow = 0;
  const frame = (now) => {
    const real = (now - lastNow) / 1000, dt = Math.min(real, 0.1);
    lastNow = now;
    elapsed += dt;
    cur.x += (target.x - cur.x) * 0.05;
    cur.y += (target.y - cur.y) * 0.05;
    scrollCur += (scrollT - scrollCur) * 0.08;
    pose(elapsed);
    render();
    adapt(real);
    if (running) raf = requestAnimationFrame(frame);
  };
  const start = () => {
    if (running || tooSlow || !onScreen || document.hidden || reducedMotion) return;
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

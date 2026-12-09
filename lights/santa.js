// Santa's sleigh. Every so often Santa and his reindeer fly across the night sky,
// right over the great tree, and drop a present into the plaza for Steph to open.
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { getGlowTexture } from './world.js';

const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...extra });

const V2 = (x, y) => new THREE.Vector2(x, y);
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const tube = (pts, r, mat, seg = 48) => new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg, r, 10, false), mat);
const ball = (r, mat, x = 0, y = 0, z = 0, w = 16, h = 12) => {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, w, h), mat);
  m.position.set(x, y, z);
  return m;
};
// a tapering horn/limb: lathe a profile that narrows from r0 to r1 over length len (along +y)
const taper = (r0, r1, len, mat, seg = 12) => {
  const pts = [];
  for (let i = 0; i <= 8; i++) {
    const k = i / 8;
    pts.push(V2(r0 + (r1 - r0) * k, k * len));
  }
  pts.push(V2(0.001, len));
  pts.unshift(V2(0.001, 0));
  return new THREE.Mesh(new THREE.LatheGeometry(pts, seg), mat);
};

// a tube that narrows from r0 to r1 along a curve (for a slouched hat)
const taperSweep = (pts, r0, r1, mat, seg = 32, radial = 20) => {
  const curve = new THREE.CatmullRomCurve3(pts);
  const frames = curve.computeFrenetFrames(seg, false);
  const pos = [];
  const idx = [];
  for (let i = 0; i <= seg; i++) {
    const k = i / seg;
    const c = curve.getPointAt(k);
    const r = r0 + (r1 - r0) * Math.pow(k, 0.8);
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      const n = frames.normals[i].clone().multiplyScalar(Math.cos(a)).add(frames.binormals[i].clone().multiplyScalar(Math.sin(a)));
      pos.push(c.x + n.x * r, c.y + n.y * r, c.z + n.z * r);
    }
  }
  for (let i = 0; i < seg; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * (radial + 1) + j;
      const b = a + radial + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat);
};

// ---- look: match Steph's matte, softly self-lit, hand-painted shading ----
// matte material that glows a little in its own colour, so it never goes muddy at night
function soft(color, { map = null, rough = 0.92, glow = 0.32, metal = 0 } = {}) {
  const m = new THREE.MeshStandardMaterial({ color, map, roughness: rough, metalness: metal });
  m.emissive = new THREE.Color(color).multiplyScalar(glow);
  if (map) m.emissiveMap = map;
  return m;
}
// small value noise for lumpy fur and fluff
const hash = (x, y, z) => {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
};
function noise3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const f = (t) => t * t * (3 - 2 * t);
  const u = f(x - xi), v = f(y - yi), w = f(z - zi);
  const L = (a, b, t) => a + (b - a) * t;
  const c = (dx, dy, dz) => hash(xi + dx, yi + dy, zi + dz);
  return L(
    L(L(c(0, 0, 0), c(1, 0, 0), u), L(c(0, 1, 0), c(1, 1, 0), u), v),
    L(L(c(0, 0, 1), c(1, 0, 1), u), L(c(0, 1, 1), c(1, 1, 1), u), v),
    w,
  );
}
// push a shape's surface in and out so it reads as soft, clumpy fur instead of plastic
function fluff(mesh, amp = 0.03, freq = 12) {
  let g = mesh.geometry;
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  g = mergeVertices(g, 1e-4);
  g.computeVertexNormals();
  const p = g.attributes.position;
  const n = g.attributes.normal;
  const wp = new THREE.Vector3();
  mesh.updateMatrix();
  for (let i = 0; i < p.count; i++) {
    // sample the noise in (roughly) world-sized units so scaled shapes still look even
    wp.set(p.getX(i), p.getY(i), p.getZ(i)).applyMatrix4(mesh.matrix);
    const k = noise3(wp.x * freq, wp.y * freq, wp.z * freq) * 0.7 + noise3(wp.x * freq * 2.3, wp.y * freq * 2.3, wp.z * freq * 2.3) * 0.3;
    const d = (k - 0.45) * amp;
    p.setXYZ(i, p.getX(i) + n.getX(i) * d, p.getY(i) + n.getY(i) * d, p.getZ(i) + n.getZ(i) * d);
  }
  g.computeVertexNormals();
  mesh.geometry = g;
  return mesh;
}
// painted textures, made once
function canvasTex(size, draw, repeat = 1) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
let texCache = null;
function textures() {
  if (texCache) return texCache;
  // wool felt: fine speckle and a faint weave
  const felt = canvasTex(256, (g, s) => {
    g.fillStyle = '#f2f2f2';
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 9000; i++) {
      const v = 205 + Math.random() * 50;
      g.fillStyle = `rgba(${v},${v},${v},0.55)`;
      g.fillRect(Math.random() * s, Math.random() * s, 1 + Math.random() * 2, 1 + Math.random() * 2);
    }
    g.globalAlpha = 0.08;
    g.strokeStyle = '#000';
    for (let y = 0; y < s; y += 4) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(s, y);
      g.stroke();
    }
  }, 3);
  // short brushed fur strokes, running down the body
  const fur = canvasTex(256, (g, s) => {
    g.fillStyle = '#ededed';
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 2600; i++) {
      const x = Math.random() * s, y = Math.random() * s;
      const v = Math.random() < 0.5 ? 175 + Math.random() * 40 : 245 + Math.random() * 10;
      g.strokeStyle = `rgba(${v},${v},${v},0.6)`;
      g.lineWidth = 1 + Math.random() * 1.5;
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + (Math.random() - 0.5) * 4, y + 5, x + (Math.random() - 0.5) * 6, y + 9 + Math.random() * 6);
      g.stroke();
    }
  }, 2);
  texCache = { felt, fur };
  return texCache;
}


// ---- painted faces, drawn like Steph's: big brown eyes with highlights, thick brows, blush ----
// a patch of sphere just above the face; its uv runs 0..1 across the patch
function faceDecal(r, scale, phiHalf, th0, th1, draw, w = 512, h = 320) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  mat.emissive = new THREE.Color(0.3, 0.3, 0.3);
  mat.emissiveMap = tex;
  const geo = new THREE.SphereGeometry(r * 1.004, 48, 32, Math.PI / 2 - phiHalf, phiHalf * 2, th0, th1 - th0);
  const m = new THREE.Mesh(geo, mat);
  m.scale.copy(scale);
  m.renderOrder = 2;
  return m;
}
// one of Steph's eyes: dark brown oval, darker rim, big and small highlight
function paintEye(g, x, y, rx, ry, lashes = false) {
  g.save();
  g.fillStyle = '#2a170e';
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  g.fill();
  const grad = g.createRadialGradient(x, y + ry * 0.25, 1, x, y + ry * 0.2, ry);
  grad.addColorStop(0, '#7a4a2a');
  grad.addColorStop(1, '#4a2a18');
  g.fillStyle = grad;
  g.beginPath();
  g.ellipse(x, y + ry * 0.08, rx * 0.8, ry * 0.82, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#fffaf2';
  g.beginPath();
  g.ellipse(x + rx * 0.3, y - ry * 0.35, rx * 0.32, ry * 0.26, -0.4, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.arc(x - rx * 0.3, y + ry * 0.45, rx * 0.13, 0, Math.PI * 2);
  g.fill();
  if (lashes) {
    g.strokeStyle = '#1a0f0a';
    g.lineWidth = rx * 0.18;
    g.lineCap = 'round';
    g.beginPath();
    g.ellipse(x, y, rx * 1.02, ry * 1.02, 0, Math.PI * 1.1, Math.PI * 1.9);
    g.stroke();
  }
  g.restore();
}
function paintBlush(g, x, y, r) {
  const grad = g.createRadialGradient(x, y, 0, x, y, r);
  grad.addColorStop(0, 'rgba(240,120,110,0.55)');
  grad.addColorStop(1, 'rgba(240,120,110,0)');
  g.fillStyle = grad;
  g.fillRect(x - r, y - r, r * 2, r * 2);
}
function paintBrow(g, x0, y0, x1, y1, lift, width, color) {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(x0, y0);
  g.quadraticCurveTo((x0 + x1) / 2, Math.min(y0, y1) - lift, x1, y1);
  g.stroke();
}

function makeReindeer(red) {
  const g = new THREE.Group();
  const { fur: furTex } = textures();
  const fur = soft(0xa8703f, { map: furTex });
  const pale = soft(0xf3e6cf, { glow: 0.22 });
  const tan = soft(0xd8b088, { map: furTex });
  const dark = soft(0x3a271a, { rough: 0.6, glow: 0.15 });
  const horn = soft(0xe6d2a8, { rough: 0.75 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x140c08, roughness: 0.15 });
  const white = new THREE.MeshBasicMaterial({ color: 0xbdbdbd });
  // a short, round body like the villagers': big head, small body
  // a sculpted body: deep chest, round barrel, plump rump (not a tube)
  const chestBall = ball(0.44, fur, 0, 1.34, 0.3, 32, 24);
  chestBall.scale.set(0.92, 1.0, 1.0);
  const barrel = ball(0.4, fur, 0, 1.3, -0.08, 32, 24);
  barrel.scale.set(0.95, 0.95, 1.05);
  const rumpBall = ball(0.38, fur, 0, 1.38, -0.45, 32, 24);
  rumpBall.scale.set(1.02, 0.95, 0.9);
  const chest = fluff(ball(0.3, pale, 0, 1.24, 0.6, 24, 18), 0.08, 9);
  chest.scale.set(0.95, 1.1, 0.7);
  const belly = ball(0.3, pale, 0, 1.02, 0.05, 20, 14);
  belly.scale.set(0.9, 0.45, 1.5);
  // a thick neck that tapers up into the head
  const neck = taperSweep([V3(0, 1.45, 0.45), V3(0, 1.72, 0.6), V3(0, 1.98, 0.76)], 0.27, 0.2, fur, 16, 24);
  g.add(chestBall, barrel, rumpBall, chest, belly, neck);
  // the head
  const head = new THREE.Group();
  head.position.set(0, 2.15, 0.85);
  const skull = ball(0.32, fur, 0, 0, 0, 28, 20);
  skull.scale.set(0.95, 0.92, 1.0);
  const muzzle = ball(0.2, tan, 0, -0.13, 0.26, 24, 18);
  muzzle.scale.set(1, 0.78, 1.1);
  const nose = red
    ? ball(0.1, new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 0.3, 0.22) }), 0, -0.08, 0.47, 18, 14)
    : ball(0.075, new THREE.MeshStandardMaterial({ color: 0x1c120c, roughness: 0.25 }), 0, -0.08, 0.46, 16, 12);
  nose.scale.set(1.2, 0.85, 0.9);
  const smile = tube([V3(-0.07, -0.2, 0.43), V3(0, -0.23, 0.45), V3(0.07, -0.2, 0.43)], 0.012, dark, 8);
  // eyes, brows and blush painted on, the way Steph's are
  const paint = faceDecal(0.32, skull.scale, 0.8, 0.85, 1.85, (g, w, h) => {
    for (const s of [-1, 1]) {
      const x = w * (0.5 + s * 0.3);
      paintBlush(g, w * (0.5 + s * 0.4), h * 0.84, 40);
      paintEye(g, x, h * 0.55, 36, 46, true);
      paintBrow(g, x - s * 26, h * 0.27, x + s * 30, h * 0.3, 16, 13, '#4a2c1a');
    }
  });
  head.add(skull, paint, muzzle, nose, smile);
  if (red) {
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: getGlowTexture(), color: 0xff4030, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.scale.setScalar(1.8);
    nose.add(glow);
  }
  for (const s of [-1, 1]) {
    // leaf-shaped ears, pale inside
    const ear = new THREE.Group();
    ear.position.set(s * 0.27, 0.16, -0.04);
    ear.rotation.set(0.2, s * 0.3, -s * 1.1);
    const outer = ball(0.1, fur, 0, 0.1, 0, 16, 12);
    outer.scale.set(0.55, 1.4, 0.35);
    const inner = ball(0.07, soft(0xf0c8b8, { glow: 0.35 }), 0, 0.1, 0.02, 12, 10);
    inner.scale.set(0.45, 1.2, 0.2);
    ear.add(outer, inner);
    // stubby rounded antlers with three tines
    const a = (x, y, z) => V3(s * x, y, z);
    const beam = tube([a(0.1, 0.24, -0.05), a(0.17, 0.45, -0.08), a(0.28, 0.66, -0.12), a(0.32, 0.82, -0.2)], 0.042, horn, 20);
    const t1 = tube([a(0.15, 0.38, -0.07), a(0.15, 0.5, 0.05), a(0.13, 0.58, 0.1)], 0.032, horn, 10);
    const t2 = tube([a(0.25, 0.6, -0.11), a(0.22, 0.76, -0.02), a(0.2, 0.86, 0.02)], 0.03, horn, 10);
    const t3 = tube([a(0.3, 0.72, -0.15), a(0.42, 0.82, -0.16)], 0.028, horn, 8);
    for (const [tip, r] of [[a(0.32, 0.82, -0.2), 0.042], [a(0.13, 0.58, 0.1), 0.032], [a(0.2, 0.86, 0.02), 0.03], [a(0.42, 0.82, -0.16), 0.028]]) {
      head.add(ball(r, horn, tip.x, tip.y, tip.z, 10, 8));
    }
    head.add(ear, beam, t1, t2, t3);
  }
  g.add(head);
  // harness: a red strap round the middle and a collar of jingle bells
  const strapMat = soft(0xc0242e, { rough: 0.6, glow: 0.3 });
  const strap = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.05, 10, 32), strapMat);
  strap.position.set(0, 1.3, 0.2);
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.045, 10, 28), strapMat);
  collar.position.set(0, 1.78, 0.62);
  collar.rotation.x = -0.75;
  g.add(strap, collar);
  const bellMat = soft(0xf0c040, { metal: 0.6, rough: 0.35, glow: 0.25 });
  for (const ang of [-0.9, 0, 0.9]) g.add(ball(0.055, bellMat, Math.sin(ang) * 0.25, 1.66 - Math.cos(ang) * 0.12, 0.78, 12, 10));
  // legs: round thigh, slim shin, pale sock, dark hoof; pivots at the hip so they gallop
  const legs = [];
  for (const [x, z, front] of [[-0.22, 0.4, 1], [0.22, 0.4, 1], [-0.25, -0.46, 0], [0.25, -0.46, 0]]) {
    const pivot = new THREE.Group();
    pivot.position.set(x, 1.12, z);
    const thigh = ball(front ? 0.17 : 0.24, fur, 0, front ? -0.08 : 0.0, 0, 20, 16);
    thigh.scale.set(front ? 1 : 0.9, front ? 1.6 : 1.4, front ? 1.1 : 1.3);
    const shin = taper(0.08, 0.06, 0.62, fur);
    shin.rotation.x = Math.PI;
    shin.position.y = -0.18;
    const sock = fluff(taper(0.075, 0.072, 0.12, pale, 16), 0.03, 20);
    sock.rotation.x = Math.PI;
    sock.position.y = -0.74;
    const hoof = taper(0.075, 0.065, 0.1, dark, 16);
    hoof.rotation.x = Math.PI;
    hoof.position.y = -0.85;
    pivot.add(thigh, shin, sock, hoof);
    g.add(pivot);
    legs.push(pivot);
  }
  const tail = fluff(ball(0.13, pale, 0, 1.5, -0.84, 18, 14), 0.06, 14);
  g.add(tail);
  g.traverse((o) => {
    if (o.isMesh) o.castShadow = true;
  });
  g.userData.legs = legs;
  return g;
}

function makeSanta() {
  const santa = new THREE.Group();
  const { felt } = textures();
  const coat = soft(0xd02430, { map: felt, glow: 0.3 });
  const fur = soft(0xeee8de, { glow: 0.1 });
  const skin = soft(0xf6c9a8, { glow: 0.24, rough: 0.8 });
  const cheekMat = soft(0xf09a90, { glow: 0.38 });
  const black = soft(0x1c1c22, { rough: 0.5, glow: 0.12 });
  const mittMat = soft(0x2e6a44, { map: felt, glow: 0.3 });
  const gold = soft(0xf0c040, { metal: 0.6, rough: 0.35, glow: 0.25 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x18100c, roughness: 0.15 });
  const white = new THREE.MeshBasicMaterial({ color: 0xbdbdbd });
  const pants = soft(0xb81e2a, { map: felt, glow: 0.28 });
  // a round belly, not a tube: one big squashed ball with shoulders on top
  const body = ball(0.68, coat, 0, 1.45, 0, 40, 30);
  body.scale.set(1.05, 0.92, 0.95);
  const belly = ball(0.5, coat, 0, 1.32, 0.22, 32, 24);
  belly.scale.set(1, 0.9, 0.9);
  for (const s of [-1, 1]) {
    const sh = ball(0.27, coat, s * 0.44, 1.86, 0.02, 24, 18);
    sh.scale.set(1.1, 0.85, 1);
    santa.add(sh);
  }
  // the coat skirt over his lap, trimmed in fluffy fur
  const skirt = ball(0.72, coat, 0, 0.98, 0.08, 40, 20);
  skirt.scale.set(1.02, 0.38, 1.05);
  const hem = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.1, 16, 64), fur);
  hem.rotation.x = Math.PI / 2;
  hem.position.set(0, 0.86, 0.08);
  fluff(hem, 0.07, 9);
  const placket = fluff(tube([V3(0, 0.95, 0.8), V3(0, 1.3, 0.75), V3(0, 1.65, 0.62), V3(0, 1.95, 0.4)], 0.08, fur, 32), 0.06, 10);
  placket.scale.x = 1.3;
  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.075, 12, 48), black);
  belt.rotation.x = Math.PI / 2;
  belt.scale.set(1.04, 1.04, 1);
  belt.position.set(0, 1.3, 0.04);
  const buckle = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.03, 8, 4), gold);
  buckle.rotation.z = Math.PI / 4;
  buckle.position.set(0, 1.3, 0.79);
  santa.add(body, belly, skirt, hem, placket, belt, buckle);
  // sitting: thighs forward, shins down, chunky black boots with fur tops
  for (const s of [-1, 1]) {
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.42, 10, 18), pants);
    thigh.rotation.x = Math.PI / 2 - 0.1;
    thigh.position.set(s * 0.3, 0.92, 0.62);
    const knee = ball(0.21, pants, s * 0.3, 0.9, 0.92, 18, 14);
    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.22, 10, 16), pants);
    shin.position.set(s * 0.3, 0.62, 1.0);
    const bootTop = fluff(new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.07, 12, 28), fur), 0.05, 16);
    bootTop.rotation.x = Math.PI / 2;
    bootTop.position.set(s * 0.3, 0.52, 1.0);
    const boot = ball(0.2, black, s * 0.3, 0.32, 1.08, 20, 16);
    boot.scale.set(1, 0.85, 1.45);
    santa.add(thigh, knee, shin, bootTop, boot);
  }
  // a big, friendly head, like the rest of the cast
  const head = new THREE.Group();
  head.position.set(0, 2.52, 0.06);
  head.scale.setScalar(1.22);
  const face = ball(0.36, skin, 0, 0, 0, 32, 24);
  face.scale.set(1, 0.96, 0.94);
  const beard = new THREE.Mesh(
    new THREE.LatheGeometry(new THREE.SplineCurve([V2(0.001, -0.7), V2(0.17, -0.63), V2(0.31, -0.45), V2(0.37, -0.24), V2(0.35, -0.08), V2(0.001, -0.04)]).getPoints(30), 36),
    fur,
  );
  beard.scale.set(1, 1, 0.82);
  beard.position.set(0, 0, 0.06);
  fluff(beard, 0.08, 9);
  const nose = ball(0.085, soft(0xf4a892, { glow: 0.38 }), 0, -0.02, 0.35, 18, 14);
  const parts = [];
  for (const s of [-1, 1]) {
    const tash = fluff(ball(0.12, fur, s * 0.12, -0.1, 0.3, 20, 14), 0.05, 16);
    tash.scale.set(1.35, 0.6, 0.7);
    tash.rotation.z = s * 0.35;
    const earL = ball(0.07, skin, s * 0.35, 0.0, -0.02, 12, 10);
    earL.scale.set(0.5, 1, 0.8);
    parts.push(tash, earL);
  }
  // eyes, brows and blush painted onto the face, the way Steph's are
  const paint = faceDecal(0.36, face.scale, 0.75, 0.8, 1.75, (g, w, h) => {
    for (const s of [-1, 1]) {
      const x = w * (0.5 + s * 0.21);
      paintBlush(g, w * (0.5 + s * 0.35), h * 0.8, 50);
      paintEye(g, x, h * 0.55, 33, 43);
      // bushy white brows with a soft grey edge
      paintBrow(g, x - s * 40, h * 0.3, x + s * 46, h * 0.31, 28, 26, '#bdb6ad');
      paintBrow(g, x - s * 38, h * 0.29, x + s * 44, h * 0.3, 26, 19, '#fbf8f2');
    }
  });
  parts.push(paint);
  // a short slouchy hat that folds over to one side
  const brim = fluff(new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.1, 16, 48), fur), 0.07, 10);
  brim.rotation.x = Math.PI / 2;
  brim.position.y = 0.3;
  const cap = taperSweep([V3(0, 0.28, -0.03), V3(0, 0.48, -0.06), V3(0.1, 0.64, -0.09), V3(0.27, 0.62, -0.11), V3(0.37, 0.48, -0.13)], 0.33, 0.045, coat, 48, 32);
  const pom = fluff(ball(0.11, fur, 0.38, 0.41, -0.13, 20, 16), 0.08, 14);
  head.add(face, beard, nose, ...parts, brim, cap, pom);
  santa.add(head);
  // arms: the right one waves, the left holds the reins
  const arm = (s) => {
    const a = new THREE.Group();
    const sleeve = taperSweep([V3(0, -0.02, 0), V3(s * 0.03, 0.18, 0.02), V3(s * 0.03, 0.34, 0.06), V3(0, 0.46, 0.1)], 0.19, 0.15, coat, 24, 24);
    const cuff = fluff(new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.07, 14, 32), fur), 0.05, 16);
    cuff.position.set(0, 0.47, 0.1);
    cuff.rotation.x = Math.PI / 2 - 0.3;
    // a chunky mitten like Steph's
    const mitt = ball(0.15, mittMat, 0, 0.62, 0.14, 20, 16);
    mitt.scale.set(1.0, 1.2, 0.82);
    const thumb = ball(0.065, mittMat, s * -0.1, 0.57, 0.2, 14, 10);
    thumb.scale.set(0.9, 1.3, 0.9);
    a.add(sleeve, cuff, mitt, thumb);
    return a;
  };
  // right arm: raised out to the side and forward, waving (the inner group swings)
  const shoulderR = new THREE.Group();
  shoulderR.position.set(0.5, 1.86, 0.06);
  shoulderR.rotation.set(0.3, 0, -0.45);
  const armR = arm(1);
  shoulderR.add(armR);
  // left arm: reaching forward and down to hold the reins
  const shoulderL = new THREE.Group();
  shoulderL.position.set(-0.5, 1.84, 0.06);
  shoulderL.rotation.set(1.95, 0, -0.25);
  shoulderL.add(arm(-1));
  santa.add(shoulderR, shoulderL);
  santa.traverse((o) => {
    if (o.isMesh) o.castShadow = true;
  });
  return { santa, armR };
}

function makeSleigh() {
  const g = new THREE.Group();
  const red = soft(0xc0202c, { rough: 0.55, glow: 0.28 });
  const gold = soft(0xf0c040, { metal: 0.6, rough: 0.35, glow: 0.25 });
  const velvet = soft(0x2a6a46, { map: textures().felt, glow: 0.3 });
  // the sleigh body: a tub with a high curled back and a swan-neck front
  const shape = new THREE.Shape();
  shape.moveTo(-1.6, 0);
  shape.lineTo(1.2, 0);
  shape.quadraticCurveTo(2.1, 0.1, 2.0, 1.2);
  shape.quadraticCurveTo(1.6, 1.5, 1.3, 0.9);
  shape.lineTo(-0.9, 0.9);
  shape.quadraticCurveTo(-1.3, 1.9, -1.8, 1.7);
  shape.quadraticCurveTo(-1.9, 0.6, -1.6, 0);
  const tub = new THREE.Mesh(
    new THREE.ExtrudeGeometry(shape, { depth: 1.5, curveSegments: 24, bevelEnabled: true, bevelSize: 0.1, bevelThickness: 0.12, bevelSegments: 5 }),
    red,
  );
  tub.rotation.y = -Math.PI / 2;
  tub.position.set(0.75, 0.45, 0);
  g.add(tub);
  // gold piping along both top edges, and a scroll on each side
  const edge = [[-1.78, 1.75], [-1.3, 1.55], [-1.0, 1.05], [-0.6, 0.93], [0.6, 0.93], [1.3, 0.95], [1.62, 1.38], [1.98, 1.24]];
  for (const s of [-1, 1]) {
    g.add(tube(edge.map(([z, y]) => V3(s * 0.88, y + 0.45, z)), 0.045, gold, 64));
    g.add(tube([V3(s * 0.88, 0.75, -1.2), V3(s * 0.88, 1.05, -0.7), V3(s * 0.88, 0.85, -0.2), V3(s * 0.88, 0.7, 0.4), V3(s * 0.88, 0.85, 0.95), V3(s * 0.88, 1.05, 0.7)], 0.03, gold, 48));
    // runners curl up at the front
    const run = [V3(s * 0.72, 0.05, -1.9), V3(s * 0.72, -0.02, -1.0), V3(s * 0.72, -0.02, 1.4), V3(s * 0.72, 0.15, 2.3), V3(s * 0.72, 0.6, 2.6), V3(s * 0.72, 0.95, 2.4), V3(s * 0.72, 0.85, 2.1)];
    g.add(tube(run, 0.06, gold, 64));
    for (const z of [-1.1, 0.0, 1.0]) {
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.5, 8), gold);
      strut.position.set(s * 0.72, 0.24, z);
      g.add(strut);
    }
  }
  // green velvet seat
  const seat = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 1.2, 6, 12), velvet);
  seat.rotation.z = Math.PI / 2;
  seat.position.set(0, 1.4, -0.75);
  g.add(seat);
  const { santa, armR } = makeSanta();
  santa.position.set(0, 0.35, -0.3);
  g.add(santa);
  // the sack, tied at the top, with presents peeking out
  const sackPts = new THREE.SplineCurve([V2(0.001, 0), V2(0.55, 0.08), V2(0.78, 0.55), V2(0.66, 1.15), V2(0.28, 1.42), V2(0.16, 1.5), V2(0.3, 1.68), V2(0.001, 1.7)]).getPoints(32);
  const sack = new THREE.Mesh(new THREE.LatheGeometry(sackPts, 24), soft(0x9a6a40, { map: textures().fur, glow: 0.3 }));
  sack.position.set(0, 0.85, -1.55);
  sack.rotation.x = -0.25;
  const tie = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.035, 6, 16), gold);
  tie.rotation.x = Math.PI / 2 - 0.25;
  tie.position.set(0, 2.25, -1.9);
  g.add(sack, tie);
  for (const [x, y, z, c, ry] of [[0.55, 1.45, -1.15, 0x2c4a6e, 0.4], [-0.55, 1.4, -1.1, 0x2f7a4a, -0.3]]) {
    const p = makePresent(c, 0xf3d36b);
    p.scale.setScalar(0.42);
    p.position.set(x, y, z);
    p.rotation.y = ry;
    g.add(p);
  }
  // a lantern on a curled post at the front
  g.add(tube([V3(0.55, 1.6, 1.5), V3(0.55, 2.2, 1.6), V3(0.55, 2.45, 1.9), V3(0.55, 2.3, 2.1)], 0.03, gold, 20));
  const lamp = ball(0.13, new THREE.MeshBasicMaterial({ color: new THREE.Color(1.25, 0.95, 0.5) }), 0.55, 2.12, 2.1);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: getGlowTexture(), color: 0xffc070, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false }));
  halo.scale.setScalar(1.1);
  lamp.add(halo);
  g.add(lamp);
  const lantern = new THREE.PointLight(0xffc880, 4, 12, 1.5);
  lantern.position.set(0.3, 2.6, 1.6);
  g.add(lantern);
  g.traverse((o) => {
    if (o.isMesh) o.castShadow = true;
  });
  g.userData.wave = armR;
  g.userData.santa = santa;
  return g;
}

export function makePresent(color = 0xc8343c, ribbon = 0xf3d36b) {
  const g = new THREE.Group();
  const boxMat = std(color, { roughness: 0.55 });
  const ribMat = std(ribbon, { roughness: 0.4, metalness: 0.2 });
  const box = new THREE.Mesh(new THREE.BoxGeometry(1, 0.8, 1), boxMat);
  box.position.y = 0.4;
  const lid = new THREE.Group();
  const lidMesh = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.2, 1.08), boxMat);
  lid.add(lidMesh);
  for (const r of [0, Math.PI / 2]) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.22, 0.16), ribMat);
    band.rotation.y = r;
    lid.add(band);
    const side = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.8, 0.14), ribMat);
    side.rotation.y = r;
    side.position.y = 0.4;
    g.add(side);
  }
  // a proper bow: two flat ribbon loops splayed up and out, a knot, and two tails
  for (const s of [-1, 1]) {
    // a thin ring stretched along z reads as a flat band of ribbon
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.022, 10, 36), ribMat);
    loop.scale.set(1.35, 0.85, 3.2);
    loop.position.set(s * 0.19, 0.2, 0);
    loop.rotation.z = s * 0.4;
    lid.add(loop);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.016, 0.34), ribMat);
    tail.position.set(s * 0.08, 0.115, 0.17);
    tail.rotation.set(0.12, s * 0.45, 0);
    lid.add(tail);
  }
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.07, 14, 10), ribMat);
  knot.position.y = 0.16;
  knot.scale.set(1, 0.8, 1.7);
  lid.add(knot);
  lid.position.y = 0.9;
  g.add(box, lid);
  g.traverse((o) => {
    if (o.isMesh) o.castShadow = true;
  });
  g.userData.lid = lid;
  return g;
}


// ---- sculpted models (made in Meshy, like Steph) replace the built-in ones when present ----
// drop files at lights/models/santa.glb and lights/models/reindeer.glb; if they're missing,
// the hand-built Santa and reindeer above are used instead
const MODEL_DIR = './models/';
const MODEL_FIT = {
  // height in sleigh units, and a turn in case a model was exported facing another way
  santa: { height: 2.7, yaw: 0, at: [0, 0.55, -0.35] },
  reindeer: { height: 2.9, yaw: 0, at: [0, 0.1, 0] },
};
// match Steph's look: matte, softly lit by its own painted colours
function stephLook(root) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      m.metalness = 0;
      m.metalnessMap = null;
      m.roughness = 0.85;
      if (m.map) {
        m.emissive = new THREE.Color(0xffffff);
        m.emissiveMap = m.map;
        m.emissiveIntensity = 0.45;
      }
      m.needsUpdate = true;
    }
  });
}
function fitModel(scene, fit) {
  const holder = new THREE.Group();
  const inner = new THREE.Group();
  inner.add(scene);
  inner.rotation.y = fit.yaw;
  holder.add(inner);
  inner.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(inner);
  const size = box.getSize(new THREE.Vector3());
  const k = fit.height / size.y;
  inner.scale.setScalar(k);
  inner.updateMatrixWorld(true);
  const b2 = new THREE.Box3().setFromObject(inner);
  const c = b2.getCenter(new THREE.Vector3());
  inner.position.set(-c.x, -b2.min.y, -c.z);
  holder.position.set(...fit.at);
  return holder;
}
function loadModel(name) {
  return new Promise((resolve) => {
    new GLTFLoader().load(MODEL_DIR + name + '.glb', (gltf) => resolve(gltf.scene), undefined, () => resolve(null));
  });
}

export function createSanta({ scene, sfx, burst, onAnnounce, onLanded }) {
  const rig = new THREE.Group();
  const sleigh = makeSleigh();
  rig.add(sleigh);
  const deer = [];
  for (let i = 0; i < 9; i++) {
    const lead = i === 8;
    const d = makeReindeer(lead);
    const row = lead ? 4 : Math.floor(i / 2);
    d.position.set(lead ? 0 : (i % 2 ? 0.8 : -0.8), 0.2, 4.2 + row * 2.6);
    d.userData.phase = i * 0.7;
    d.userData.lead = lead;
    rig.add(d);
    deer.push(d);
  }
  // reins from the sleigh to the lead pair
  const reinMat = new THREE.LineBasicMaterial({ color: 0xe0b040 });
  for (const s of [-1, 1]) {
    const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(s * 0.3, 2.2, 0.4), new THREE.Vector3(s * 0.8, 1.6, 14.6)]);
    rig.add(new THREE.Line(geo, reinMat));
  }
  rig.scale.setScalar(1.4);
  rig.visible = false;
  scene.add(rig);
  // swap in the sculpted models if they've been added to the project
  loadModel('santa').then((m) => {
    if (!m) return;
    stephLook(m);
    const fitted = fitModel(m, MODEL_FIT.santa);
    sleigh.userData.santa.visible = false;
    sleigh.add(fitted);
    sleigh.userData.model = fitted;
  });
  loadModel('reindeer').then((m) => {
    if (!m) return;
    stephLook(m);
    for (const d of deer) {
      for (const c of d.children) c.visible = false;
      const fitted = fitModel(m.clone(true), MODEL_FIT.reindeer);
      // the lead reindeer keeps its glowing red nose
      if (d.userData.lead) {
        const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: getGlowTexture(), color: 0xff4030, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
        glow.scale.setScalar(1.6);
        glow.position.set(0, MODEL_FIT.reindeer.height * 0.72, 0.9);
        fitted.add(glow);
      }
      d.add(fitted);
      d.userData.model = fitted;
    }
  });

  const flight = { active: false, t: 0, dur: 16, from: new THREE.Vector3(), to: new THREE.Vector3(), dropped: 0 };
  // each flyover drops one special present (holding a keepsake) for Steph to find
  const DROPS = [0.5];
  const falling = []; // presents on their way down
  const gold = new THREE.Color(1, 0.85, 0.5);
  const tmp = new THREE.Vector3();

  // A short side-on view makes Santa visible before and during the release.
  const deliveryShot = { position: new THREE.Vector3(), target: new THREE.Vector3() };
  const deliveryDirection = new THREE.Vector3();
  const deliverySide = new THREE.Vector3();
  function getDeliveryShot(aspect = 1) {
    const k = flight.t / flight.dur;
    if (!flight.active || k < 0.36 || k > 0.62) return null;
    deliveryDirection.subVectors(flight.to, flight.from).setY(0).normalize();
    deliverySide.set(-deliveryDirection.z, 0, deliveryDirection.x);
    deliveryShot.target.copy(rig.position).addScaledVector(deliveryDirection, 3).y += 3;
    // Keep the sleigh large enough to recognise, including on a narrow screen.
    const distance = 24 / Math.max(0.65, Math.min(1, aspect));
    deliveryShot.position.copy(deliveryShot.target)
      .addScaledVector(deliverySide, distance).addScaledVector(deliveryDirection, 8);
    deliveryShot.position.y += 7;
    return deliveryShot;
  }

  function fly() {
    if (flight.active) return;
    const a = Math.random() * Math.PI * 2;
    const dir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const side = new THREE.Vector3(-dir.z, 0, dir.x).multiplyScalar((Math.random() - 0.5) * 16);
    flight.from.copy(dir).multiplyScalar(-190).add(side).setY(40);
    flight.to.copy(dir).multiplyScalar(190).add(side).setY(46);
    flight.t = 0;
    flight.dropped = 0;
    flight.active = true;
    rig.visible = true;
    rig.rotation.y = Math.atan2(dir.x, dir.z);
    onAnnounce?.();
    setTimeout(() => sfx.sleighPass(9), 2500);
  }

  function dropPresent(from) {
    // the special present: gold paper, red ribbon, a little bigger than the rest
    const p = makePresent(0xe8b440, 0xe03040);
    p.scale.setScalar(1.3);
    p.position.copy(from);
    scene.add(p);
    // land somewhere in the village snow, outside the great tree's stone ring
    const a = Math.random() * Math.PI * 2;
    const dist = 12 + Math.random() * 24;
    const target = new THREE.Vector3(Math.cos(a) * dist, 0, Math.sin(a) * dist);
    falling.push({ p, from: from.clone(), target, t: 0, dur: 3.2, spin: (Math.random() - 0.5) * 4 });
  }

  function update(dt, t) {
    if (flight.active) {
      flight.t += dt;
      const k = flight.t / flight.dur;
      rig.position.lerpVectors(flight.from, flight.to, k);
      // a gentle swoop down over the tree and back up
      rig.position.y -= Math.sin(k * Math.PI) * 12;
      rig.rotation.z = Math.sin(t * 1.3) * 0.05;
      rig.rotation.x = -Math.cos(k * Math.PI) * 0.12;
      for (const d of deer) {
        const ph = t * 9 + d.userData.phase;
        const [fl, fr, bl, br] = d.userData.legs;
        fl.rotation.x = Math.sin(ph) * 0.9;
        fr.rotation.x = Math.sin(ph + 0.4) * 0.9;
        bl.rotation.x = -Math.sin(ph) * 0.8;
        br.rotation.x = -Math.sin(ph + 0.4) * 0.8;
        d.position.y = 0.2 + Math.sin(ph) * 0.15;
        if (d.userData.model) d.userData.model.rotation.x = Math.sin(ph) * 0.12;
      }
      sleigh.userData.wave.rotation.z = -0.4 - Math.sin(t * 6) * 0.5;
      if (sleigh.userData.model) sleigh.userData.model.rotation.z = Math.sin(t * 2.2) * 0.06;
      // a trail of golden sparkles
      if (Math.random() < dt * 30) {
        tmp.set((Math.random() - 0.5) * 2, 0.5, -2).applyMatrix4(rig.matrixWorld);
        burst(tmp, gold, 3, 1.2, 1);
      }
      while (flight.dropped < DROPS.length && k > DROPS[flight.dropped]) {
        flight.dropped += 1;
        rig.updateWorldMatrix(true, true);
        dropPresent(sleigh.localToWorld(new THREE.Vector3(0.8, 1.65, -0.3)));
      }
      if (k >= 1) {
        flight.active = false;
        rig.visible = false;
      }
    }
    for (let i = falling.length - 1; i >= 0; i--) {
      const f = falling[i];
      f.t += dt;
      const k = Math.min(1, f.t / f.dur);
      f.p.position.lerpVectors(f.from, f.target, k);
      f.p.position.y = f.from.y * (1 - k * k); // falls faster and faster
      f.p.rotation.y += f.spin * dt;
      f.p.rotation.z = Math.sin(f.t * 5) * 0.3 * (1 - k);
      if (k >= 1) {
        f.p.rotation.z = 0;
        falling.splice(i, 1);
        burst(f.p.position.clone().setY(0.3), new THREE.Color(0.95, 0.97, 1), 24, 3, 6);
        sfx.snowThud();
        onLanded?.(f.p);
      }
    }
  }

  return { fly, update, getDeliveryShot, get flying() { return flight.active; } };
}

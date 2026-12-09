import * as THREE from 'three';
import { createVillagerSpeech } from './villager-speech.js';

// Little villagers who live in the cabins. Each one stays inside until their cabin is
// fully decorated, then steps out onto the porch, waves, and chats when Steph is near.

const KINDS = [
  {
    kind: 'fox',
    name: 'Fern the fox',
    fur: 0xd8742f,
    belly: 0xfff1e0,
    lines: [
      'Oh, it’s beautiful! Thank you!',
      'Psst… some of the big pines hide shiny bulbs. Knock them loose with a snowball (F)!',
      'Glitter bulbs make a whole strand sparkle.',
    ],
  },
  {
    kind: 'bunny',
    name: 'Clover the bunny',
    fur: 0xf1ece6,
    belly: 0xffd9e2,
    lines: [
      'Eee, my house is glowing!',
      'Snowflake bulbs make the lights chase along the wire. So pretty!',
      'Wrap a full strand around a pine tree! Decorated trees give you ornaments to hang.',
      'There are bulbs frozen in the heart-shaped rink. Go skating!',
    ],
  },
  {
    kind: 'bear',
    name: 'Bramble the bear',
    fur: 0x7a5236,
    belly: 0xc9a27a,
    lines: [
      'Warm and bright at last. Thank you, friend.',
      'Out past the cabins there’s a frozen pond. Bulbs got stuck in the ice!',
      'Want a souvenir? Press P for photo mode.',
    ],
  },
  {
    kind: 'penguin',
    name: 'Pip the penguin',
    fur: 0x23283a,
    belly: 0xf6f6f6,
    lines: [
      'Waddle-wow! Look at those lights!',
      'Snowballs! Press F and aim at a tree. Sometimes a bulb falls out.',
      'When every cabin glows, the sun comes up. I’ve been waiting all night!',
    ],
  },
  {
    kind: 'snowman',
    name: 'Mr. Flurry',
    fur: 0xf4f7ff,
    belly: 0xf4f7ff,
    lines: [
      'Splendid work! Simply splendid.',
      'Take a picture with P. I’ll hold very still. I always do.',
      'Every cabin you light brings the morning a little closer.',
    ],
  },
];

const matCache = new Map();
const mat = (color, extra = {}) => {
  const key = `${color}|${JSON.stringify(extra)}`;
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.75, ...extra }));
  return matCache.get(key);
};
const S = (r, w = 18, h = 14) => new THREE.SphereGeometry(r, w, h);
function mesh(geom, material, p = [0, 0, 0], s = [1, 1, 1], r = [0, 0, 0]) {
  const m = new THREE.Mesh(geom, material);
  m.position.set(...p);
  m.scale.set(...s);
  m.rotation.set(...r);
  return m;
}
function group(p = [0, 0, 0], r = [0, 0, 0], ...children) {
  const g = new THREE.Group();
  g.position.set(...p);
  g.rotation.set(...r);
  if (children.length) g.add(...children);
  return g;
}
const DARK = mat(0x1b1b22, { roughness: 0.25 });
const SHINE = mat(0xffffff, { emissive: 0xffffff, emissiveIntensity: 0.15 });
const WHITE = mat(0xfafafa, { roughness: 0.9 });

// big glossy eyes, rosy cheeks and a little mouth, placed on a head of radius R
function addFace(head, { R, x = 0.2, y = 0.02, eyeR = 0.085, mouth = 'smile', mouthY = -0.2, mouthZ, cheekX = 0.34, cheekY = -0.13 }) {
  const surf = (px, py) => Math.sqrt(Math.max(0.01, R * R - px * px - py * py));
  const eyes = [];
  for (const s of [-1, 1]) {
    const eye = group([s * x, y, surf(s * x, y) - eyeR * 0.3], [0, s * Math.asin(x / R) * 0.8, 0]);
    eye.add(mesh(S(eyeR), DARK, [0, 0, 0], [1, 1.25, 0.7]));
    eye.add(mesh(S(eyeR * 0.36, 8, 6), SHINE, [eyeR * 0.3, eyeR * 0.45, eyeR * 0.55]));
    eye.add(mesh(S(eyeR * 0.17, 8, 6), SHINE, [-eyeR * 0.3, -eyeR * 0.45, eyeR * 0.6]));
    head.add(eye);
    eyes.push(eye);
    const cz = surf(s * cheekX, cheekY) - 0.01;
    head.add(mesh(S(0.085, 10, 8), mat(0xff8f9c, { transparent: true, opacity: 0.55 }), [s * cheekX, cheekY, cz], [1, 0.62, 0.35], [0, s * Math.asin(cheekX / R), 0]));
  }
  const mz = mouthZ ?? surf(0, mouthY) + 0.005;
  if (mouth === 'smile') {
    head.add(mesh(new THREE.TorusGeometry(0.06, 0.016, 6, 14, Math.PI), DARK, [0, mouthY + 0.03, mz], [1, 1, 1], [0, 0, Math.PI]));
  } else if (mouth === 'w') {
    for (const s of [-1, 1]) head.add(mesh(new THREE.TorusGeometry(0.042, 0.013, 6, 12, Math.PI), DARK, [s * 0.042, mouthY + 0.02, mz], [1, 1, 1], [0, 0, Math.PI]));
  }
  return eyes;
}

// a round little body with a big head sitting snugly on it: the shared base for the fox, bunny and bear
function biped({ fur, torsoMat = fur, armMat = fur, pawMat = armMat, footMat = fur, torsoR = 0.46, headR = 0.56, headScale = [1.06, 0.96, 1] }) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const torsoY = 0.7;
  const torsoH = torsoR * 1.2;
  body.add(mesh(S(torsoR, 28, 22), torsoMat, [0, torsoY, 0], [1, 1.2, 0.92]));
  const neckY = torsoY + torsoH * 0.88;
  const headY = neckY + headR * headScale[1] * 0.82;
  const head = group([0, headY, 0]);
  head.add(mesh(S(headR, 28, 22), fur, [0, 0, 0], headScale));
  body.add(head);
  const parts = { head };
  // arms hang from just inside the shoulder so they read as attached
  for (const s of [-1, 1]) {
    const arm = group([s * torsoR * 0.84, torsoY + torsoH * 0.45, 0.04], [0, 0, -s * 0.3]);
    arm.add(mesh(new THREE.CapsuleGeometry(0.11, 0.2, 6, 12), armMat, [0, -0.17, 0]));
    arm.add(mesh(S(0.125), pawMat, [0, -0.36, 0.01]));
    body.add(arm);
    parts[s < 0 ? 'armR' : 'armL'] = arm;
    const foot = mesh(S(0.16), footMat, [s * 0.2, 0.09, 0.16], [1, 0.62, 1.35]);
    body.add(foot);
    parts[s < 0 ? 'footR' : 'footL'] = foot;
  }
  return { root, body, head, parts, torsoY, torsoH, torsoR, neckY };
}

function scarf(body, accent, y, r = 0.36) {
  const m = mat(accent, { roughness: 0.95 });
  body.add(mesh(new THREE.TorusGeometry(r, 0.1, 10, 26), m, [0, y, 0], [1, 1, 0.92], [Math.PI / 2, 0, 0]));
  const end = group([0.2, y - 0.06, r * 0.85], [0.12, 0, 0.18]);
  end.add(mesh(new THREE.BoxGeometry(0.16, 0.36, 0.07), m, [0, -0.16, 0]));
  for (let i = 0; i < 4; i++) end.add(mesh(new THREE.BoxGeometry(0.024, 0.07, 0.04), m, [-0.06 + i * 0.04, -0.37, 0]));
  body.add(end);
}

function holly(p, r = [0, 0, 0], size = 1) {
  const g = group(p, r);
  const leaf = mat(0x2f7d3a, { roughness: 0.5 });
  for (const s of [-1, 1]) g.add(mesh(S(0.07, 10, 8), leaf, [s * 0.07, 0, 0], [1.4, 0.55, 0.25], [0, 0, s * 0.35]));
  const berry = mat(0xd3202e, { roughness: 0.3 });
  for (const [x, y] of [[-0.02, 0.03], [0.03, 0.04], [0.005, -0.01]]) g.add(mesh(S(0.032, 8, 6), berry, [x, y, 0.04]));
  g.scale.setScalar(size);
  return g;
}

function pompomHat(accent, R, { stripe = 0xffffff, tall = 0.5 } = {}) {
  const knit = mat(accent, { roughness: 1 });
  const cream = mat(stripe, { roughness: 1 });
  const hat = new THREE.Group();
  const H = tall + R * 0.4;
  hat.add(mesh(new THREE.SphereGeometry(R * 1.03, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), knit, [0, 0, 0], [1, H / (R * 1.03), 1]));
  hat.add(mesh(new THREE.TorusGeometry(R * 0.87, 0.04, 6, 24), cream, [0, H * 0.52, 0], [1, 1, 1], [Math.PI / 2, 0, 0]));
  hat.add(mesh(new THREE.TorusGeometry(R * 1.02, 0.075, 8, 28), cream, [0, 0.03, 0], [1, 1, 1], [Math.PI / 2, 0, 0]));
  hat.add(mesh(S(0.12, 12, 10), cream, [0, H + 0.07, 0]));
  return hat;
}

function buildFox(accent) {
  const fur = mat(0xdc7433);
  const cream = mat(0xfff3e4);
  const sock = mat(0x3b2619);
  const b = biped({ fur, pawMat: sock, footMat: sock, headR: 0.56 });
  const { root, body, head, parts } = b;
  body.add(mesh(S(0.3), cream, [0, b.torsoY + 0.02, b.torsoR * 0.6], [0.95, 1.3, 0.6]));
  head.add(mesh(S(0.4), cream, [0, -0.18, 0.25], [1.12, 0.7, 0.78]));
  head.add(mesh(S(0.19), cream, [0, -0.16, 0.48], [1, 0.72, 1.1]));
  head.add(mesh(S(0.062), DARK, [0, -0.11, 0.68], [1.35, 0.9, 1]));
  parts.eyes = addFace(head, { R: 0.55, x: 0.21, y: 0.05, eyeR: 0.085, mouth: 'w', mouthY: -0.26, mouthZ: 0.6, cheekX: 0.36, cheekY: -0.09 });
  // pointed ears; the dark tip shares the ear's point so it sits flush
  parts.ears = [];
  for (const s of [-1, 1]) {
    const ear = group([s * 0.29, 0.38, -0.04], [0, 0, -s * 0.28]);
    ear.add(mesh(new THREE.ConeGeometry(0.21, 0.52, 20), fur, [0, 0.24, 0], [1, 1, 0.55]));
    ear.add(mesh(new THREE.ConeGeometry(0.13, 0.33, 16), cream, [0, 0.19, 0.07], [1, 1, 0.3]));
    ear.add(mesh(new THREE.ConeGeometry(0.075, 0.18, 16), sock, [0, 0.41, 0], [1, 1, 0.58]));
    head.add(ear);
    parts.ears.push(ear);
  }
  head.add(holly([-0.22, 0.42, 0.28], [0.3, 0, 0.3], 1.05));
  scarf(body, accent, b.neckY - 0.03, 0.34);
  // one smooth bushy tail sweeping up behind her, white at the tip
  const tail = group([0, b.torsoY - 0.28, -b.torsoR * 0.75], [-0.75, 0, 0]);
  tail.add(mesh(S(0.22, 20, 16), fur, [0, 0.34, 0], [0.9, 1.9, 0.9]));
  tail.add(mesh(S(0.19, 18, 14), cream, [0, 0.74, 0], [0.92, 1.05, 0.92]));
  body.add(tail);
  parts.tail = tail;
  const idle = (t, dt, ctx) => {
    tail.rotation.z = Math.sin(t * (ctx.waving ? 5 : 2.2)) * (ctx.waving ? 0.35 : 0.18);
    const twitch = Math.max(0, Math.sin(t * 0.9 + 1) - 0.94) * 6;
    parts.ears[1].rotation.z = -0.28 + Math.sin(t * 40) * twitch * 0.2;
  };
  return { root, body, parts, idle };
}

function buildBunny(accent) {
  const fur = mat(0xf6f0ea);
  const pink = mat(0xffbfcf);
  const sweater = mat(0x8fd3bd, { roughness: 1 });
  const b = biped({ fur, torsoMat: sweater, armMat: sweater, pawMat: fur, torsoR: 0.45, headR: 0.55, headScale: [1.08, 0.96, 1] });
  const { root, body, head, parts } = b;
  // cardigan: buttons down the front, a little heart, white cuffs
  for (let i = 0; i < 3; i++) {
    const y = b.torsoY + 0.24 - i * 0.2;
    const dy = (y - b.torsoY) / b.torsoH;
    body.add(mesh(S(0.038, 8, 6), WHITE, [0, y, b.torsoR * 0.92 * Math.sqrt(1 - dy * dy) + 0.005]));
  }
  const heart = group([-0.19, b.torsoY + 0.12, b.torsoR * 0.85], [0, -0.4, 0]);
  for (const s of [-1, 1]) heart.add(mesh(S(0.042, 8, 6), mat(0xff6f91), [s * 0.033, 0.02, 0]));
  heart.add(mesh(new THREE.ConeGeometry(0.064, 0.075, 10), mat(0xff6f91), [0, -0.033, 0], [1, 1, 0.6], [Math.PI, 0, 0]));
  body.add(heart);
  for (const arm of [parts.armL, parts.armR]) arm.add(mesh(new THREE.TorusGeometry(0.11, 0.032, 6, 14), WHITE, [0, -0.27, 0], [1, 1, 1], [Math.PI / 2, 0, 0]));
  // muzzle puffs, pink nose, buck teeth
  for (const s of [-1, 1]) head.add(mesh(S(0.1), fur, [s * 0.08, -0.19, 0.46], [1, 0.85, 0.8]));
  const nose = mesh(S(0.048), pink, [0, -0.12, 0.54], [1.3, 0.85, 0.9]);
  head.add(nose);
  head.add(mesh(new THREE.BoxGeometry(0.07, 0.07, 0.03), WHITE, [0, -0.28, 0.5]));
  head.add(mesh(new THREE.BoxGeometry(0.004, 0.066, 0.035), mat(0xcfc6c0), [0, -0.28, 0.51]));
  parts.eyes = addFace(head, { R: 0.54, x: 0.2, y: 0.05, eyeR: 0.088, mouth: null, cheekX: 0.34, cheekY: -0.11 });
  // long soft ears: the left stands up, the right flops over to the side
  const earPiece = (len) => {
    const g = new THREE.Group();
    g.add(mesh(S(0.13, 18, 14), fur, [0, len / 2, 0], [0.85, len / 0.26, 0.5]));
    g.add(mesh(S(0.08, 14, 10), pink, [0, len / 2, 0.045], [0.75, (len * 0.82) / 0.16, 0.35]));
    return g;
  };
  parts.ears = [];
  const left = group([-0.17, 0.4, -0.03], [0, 0, 0.12]);
  left.add(earPiece(0.66));
  const right = group([0.17, 0.4, -0.03], [0, 0, -0.12]);
  right.add(earPiece(0.36));
  const flop = group([0, 0.3, 0], [0.25, 0, -1.75]);
  flop.add(earPiece(0.36));
  right.add(flop);
  head.add(left, right);
  parts.ears.push(left, right);
  parts.flop = flop;
  // bow at the base of the floppy ear
  const bow = group([0.22, 0.42, 0.18], [0, 0.3, 0.25]);
  const ribbon = mat(accent, { roughness: 0.6 });
  for (const s of [-1, 1]) bow.add(mesh(new THREE.ConeGeometry(0.085, 0.15, 12), ribbon, [s * 0.075, 0, 0], [1, 1, 0.5], [0, 0, s * Math.PI / 2]));
  bow.add(mesh(S(0.042, 8, 6), ribbon));
  head.add(bow);
  // cotton tail
  body.add(mesh(S(0.15, 14, 10), fur, [0, b.torsoY - 0.22, -b.torsoR * 0.9]));
  const idle = (t, dt, ctx) => {
    const sniff = Math.max(0, Math.sin(t * 1.7)) ** 3;
    nose.scale.set(1.3 + Math.sin(t * 22) * 0.15 * sniff, 0.85, 0.9);
    flop.rotation.z = -1.75 + Math.sin(t * 2.2) * 0.1 + (ctx.waving ? Math.sin(t * 9) * 0.14 : 0);
    const twitch = Math.max(0, Math.sin(t * 0.7) - 0.93) * 7;
    left.rotation.x = -twitch * 0.25;
  };
  return { root, body, parts, idle };
}

function buildBear(accent) {
  const fur = mat(0x8c5d3b);
  const light = mat(0xdcb58c);
  const b = biped({ fur, torsoR: 0.54, headR: 0.58, headScale: [1.1, 0.95, 1] });
  const { root, body, head, parts } = b;
  body.add(mesh(S(0.4), light, [0, b.torsoY - 0.02, b.torsoR * 0.55], [1, 1.15, 0.55]));
  for (const s of [-1, 1]) {
    head.add(mesh(S(0.16), fur, [s * 0.47, 0.32, -0.02], [1, 1, 0.75]));
    head.add(mesh(S(0.095), light, [s * 0.47, 0.32, 0.08], [1, 1, 0.45]));
    head.add(mesh(new THREE.CapsuleGeometry(0.017, 0.07, 4, 6), mat(0x3d2817), [s * 0.22, 0.17, 0.52], [1, 1, 1], [0, 0, s * 1.38]));
  }
  head.add(mesh(S(0.24), light, [0, -0.16, 0.44], [1.15, 0.82, 0.75]));
  head.add(mesh(S(0.08), DARK, [0, -0.06, 0.62], [1.4, 0.9, 0.9]));
  parts.eyes = addFace(head, { R: 0.56, x: 0.22, y: 0.04, eyeR: 0.08, mouth: 'w', mouthY: -0.23, mouthZ: 0.61, cheekX: 0.38, cheekY: -0.1 });
  // striped beanie perched on top, so his eyes and ears still show
  const hat = pompomHat(accent, 0.46, { tall: 0.3 });
  hat.position.set(0, 0.34, -0.03);
  hat.rotation.set(-0.08, 0, 0.12);
  head.add(hat);
  // a mug of cocoa held in front of his tummy
  parts.armR.position.set(-0.4, b.torsoY + b.torsoH * 0.45, 0.2);
  const mug = group([0, -0.4, 0.16]);
  const mugMat = mat(0xf3ede3, { roughness: 0.5 });
  mug.add(mesh(new THREE.CylinderGeometry(0.11, 0.1, 0.22, 18), mugMat));
  mug.add(mesh(new THREE.CylinderGeometry(0.114, 0.114, 0.045, 18), mat(accent), [0, 0.04, 0]));
  mug.add(mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.02, 16), mat(0x5a3220), [0, 0.1, 0]));
  mug.add(mesh(new THREE.BoxGeometry(0.055, 0.04, 0.055), WHITE, [0.03, 0.115, 0.02], [1, 1, 1], [0.3, 0.5, 0.2]));
  mug.add(mesh(new THREE.TorusGeometry(0.055, 0.017, 6, 12), mugMat, [-0.12, 0, 0]));
  parts.armR.add(mug);
  const idle = (t, dt, ctx) => {
    const cyc = (t * 0.16 + 0.3) % 1;
    const sip = ctx.walking ? 0 : Math.max(0, Math.sin(Math.min(1, cyc / 0.18) * Math.PI));
    parts.armR.rotation.x = -1.15 - sip * 1.0;
    parts.armR.rotation.z = 0.55 + sip * 0.15;
    mug.rotation.x = -parts.armR.rotation.x - sip * 0.45;
    mug.rotation.z = -parts.armR.rotation.z;
  };
  idle(0, 0, { walking: true });
  return { root, body, parts, idle };
}

function buildPenguin(accent) {
  const ink = mat(0x23283a);
  const belly = mat(0xf7f7f7);
  const orange = mat(0xf2a23a, { roughness: 0.5 });
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  body.add(mesh(S(0.6, 24, 18), ink, [0, 0.82, 0], [1, 1.12, 0.95]));
  body.add(mesh(S(0.5, 22, 16), belly, [0, 0.78, 0.24], [0.92, 1.06, 0.8]));
  const head = group([0, 1.68, 0.02]);
  head.add(mesh(S(0.5, 24, 18), ink));
  // heart-shaped white face
  for (const s of [-1, 1]) head.add(mesh(S(0.27, 16, 12), belly, [s * 0.15, -0.02, 0.27], [1, 1.1, 0.75]));
  head.add(mesh(S(0.24, 16, 12), belly, [0, -0.13, 0.3], [1.1, 0.8, 0.7]));
  const beak = group([0, -0.08, 0.5]);
  beak.add(mesh(new THREE.ConeGeometry(0.085, 0.17, 10), orange, [0, 0, 0.06], [1.3, 1, 0.8], [Math.PI / 2, 0, 0]));
  head.add(beak);
  // a yellow feather tuft poking out from under the hat
  for (let i = 0; i < 3; i++) head.add(mesh(new THREE.ConeGeometry(0.03, 0.18, 6), mat(0xffd34a), [-0.06 + i * 0.06, 0.25, 0.37], [1, 1, 1], [1.0, 0, (1 - i) * 0.45]));
  body.add(head);
  const parts = { head };
  parts.eyes = addFace(head, { R: 0.5, x: 0.16, y: 0.04, eyeR: 0.088, mouth: null, cheekX: 0.28, cheekY: -0.1 });
  // bobble hat with ear flaps, tilted so the crest pokes out
  const hat = pompomHat(accent, 0.4, { tall: 0.24 });
  hat.position.set(-0.03, 0.31, -0.04);
  hat.rotation.set(-0.15, 0, 0.16);
  for (const s of [-1, 1]) hat.add(mesh(S(0.1, 10, 8), mat(accent, { roughness: 1 }), [s * 0.39, -0.1, 0.02], [0.5, 1.2, 0.8]));
  head.add(hat);
  for (const s of [-1, 1]) {
    const arm = group([s * 0.56, 1.15, 0], [0, 0, -s * 0.3]);
    arm.add(mesh(new THREE.CapsuleGeometry(0.09, 0.42, 6, 10), ink, [0, -0.28, 0], [0.55, 1.15, 1.6]));
    body.add(arm);
    parts[s < 0 ? 'armR' : 'armL'] = arm;
    // feet on little ice skates
    const foot = group([s * 0.22, 0.13, 0.12]);
    foot.add(mesh(S(0.16, 12, 8), orange, [0, 0, 0.05], [1, 0.45, 1.4]));
    foot.add(mesh(new THREE.CylinderGeometry(0.12, 0.13, 0.14, 12), mat(0xffffff, { roughness: 0.6 }), [0, -0.02, -0.02]));
    foot.add(mesh(new THREE.BoxGeometry(0.03, 0.06, 0.44), mat(0xd8dee8, { metalness: 0.9, roughness: 0.2 }), [0, -0.12, 0.03]));
    body.add(foot);
    parts[s < 0 ? 'footR' : 'footL'] = foot;
  }
  body.add(mesh(new THREE.ConeGeometry(0.12, 0.25, 8), ink, [0, 0.3, -0.55], [1.4, 1, 0.5], [-2.1, 0, 0]));
  const idle = (t, dt, ctx) => {
    body.rotation.z = ctx.walking ? Math.sin(ctx.vt * 9) * 0.16 : Math.sin(t * 2.4) * 0.05;
    parts.armR.rotation.z = 0.3 + (ctx.waving ? Math.sin(t * 11) * 0.3 + 0.4 : Math.sin(t * 2.4) * 0.06);
  };
  return { root, body, parts, idle };
}

function buildSnowman(accent) {
  const snow = mat(0xf4f7ff, { roughness: 0.9 });
  const coal = mat(0x1d1d24, { roughness: 0.6 });
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  body.add(mesh(S(0.75, 24, 18), snow, [0, 0.7, 0], [1, 0.95, 1]));
  body.add(mesh(S(0.56, 24, 18), snow, [0, 1.55, 0]));
  for (let i = 0; i < 3; i++) body.add(mesh(S(0.065, 8, 6), coal, [0, 1.75 - i * 0.22, 0.53 - Math.abs(i - 1) * 0.05]));
  for (let i = 0; i < 2; i++) body.add(mesh(S(0.075, 8, 6), coal, [0, 0.95 - i * 0.3, 0.7 - i * 0.03]));
  const head = group([0, 2.27, 0]);
  head.add(mesh(S(0.44, 24, 18), snow));
  const nose = mesh(new THREE.ConeGeometry(0.075, 0.42, 10), mat(0xf07a24), [0, -0.02, 0.6], [1, 1, 1], [Math.PI / 2, 0, 0]);
  head.add(nose);
  for (let i = 0; i < 2; i++) head.add(mesh(new THREE.TorusGeometry(0.07 - i * 0.02, 0.006, 4, 12), mat(0xc65e18), [0, -0.02, 0.5 + i * 0.1]));
  const parts = { head };
  parts.eyes = addFace(head, { R: 0.44, x: 0.16, y: 0.11, eyeR: 0.065, mouth: null, cheekX: 0.27, cheekY: -0.08 });
  // coal smile
  for (let i = 0; i < 5; i++) {
    const a = -0.9 + i * 0.45;
    const px = Math.sin(a) * 0.18;
    const py = -0.16 - Math.cos(a) * 0.06;
    head.add(mesh(S(0.03, 6, 5), coal, [px, py, Math.sqrt(0.44 * 0.44 - px * px - py * py)]));
  }
  // monocle on his right eye, with a little gold chain
  const gold = mat(0xe2b64a, { metalness: 0.8, roughness: 0.3 });
  head.add(mesh(new THREE.TorusGeometry(0.1, 0.014, 6, 20), gold, [-0.16, 0.11, 0.42], [1, 1, 1], [0, -0.35, 0]));
  head.add(mesh(new THREE.CircleGeometry(0.1, 20), mat(0xcfe8ff, { transparent: true, opacity: 0.3, roughness: 0.05 }), [-0.16, 0.11, 0.425], [1, 1, 1], [0, -0.35, 0]));
  head.add(mesh(new THREE.TorusGeometry(0.16, 0.006, 4, 16, Math.PI * 0.8), gold, [-0.26, -0.06, 0.36], [1, 1, 1], [0, -0.6, 3.6]));
  // top hat with a holly band
  const hat = group([0, 0.32, 0]);
  hat.add(mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.05, 24), coal));
  hat.add(mesh(new THREE.CylinderGeometry(0.29, 0.27, 0.55, 22), coal, [0, 0.3, 0]));
  hat.add(mesh(new THREE.CylinderGeometry(0.275, 0.275, 0.1, 22), mat(0xb32030), [0, 0.1, 0]));
  hat.add(holly([0.14, 0.13, 0.22], [0, 0.5, 0], 1.1));
  head.add(hat);
  parts.hat = hat;
  body.add(head);
  scarf(body, accent, 1.84, 0.43);
  // stick arms with knitted mittens
  const stick = mat(0x5a3b28);
  const mitt = mat(0xd84a4a, { roughness: 1 });
  for (const s of [-1, 1]) {
    const arm = group([s * 0.5, 1.65, 0], [0, 0, -s * 1.25]);
    arm.add(mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.8, 6), stick, [0, 0.38, 0], [1, 1, 1], [0, 0, -s * 0.15]));
    arm.add(mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.22, 5), stick, [-s * 0.08, 0.5, 0], [1, 1, 1], [0, 0, s * 0.7]));
    arm.add(mesh(S(0.11, 12, 10), mitt, [-s * 0.06, 0.82, 0], [1, 1.15, 0.8]));
    arm.add(mesh(S(0.045, 8, 6), mitt, [-s * 0.13, 0.78, 0.04]));
    arm.add(mesh(new THREE.TorusGeometry(0.09, 0.03, 6, 12), WHITE, [-s * 0.055, 0.72, 0], [1, 1, 1], [Math.PI / 2, 0, 0]));
    body.add(arm);
    parts[s < 0 ? 'armR' : 'armL'] = arm;
  }
  let tip = 0;
  const idle = (t, dt, ctx) => {
    // tips his hat when he greets someone
    tip += ((ctx.waving ? 1 : 0) * Math.max(0, Math.sin(t * 1.4)) - tip) * (1 - Math.exp(-dt * 5));
    hat.position.y = 0.32 + tip * 0.14;
    hat.rotation.z = tip * 0.35;
    hat.position.x = tip * -0.08;
  };
  return { root, body, parts, idle };
}

// each villager's own colour for their scarf, bow, beanie or hat
const ACCENTS = { fox: 0x3f9a52, bunny: 0xff7aa2, bear: 0x3a7bd5, penguin: 0xe0343c, snowman: 0xe3a32e };
const BUILDERS = { fox: buildFox, bunny: buildBunny, bear: buildBear, penguin: buildPenguin, snowman: buildSnowman };

function buildCritter(spec) {
  const c = BUILDERS[spec.kind](ACCENTS[spec.kind]);
  c.root.traverse((o) => {
    if (o.isMesh) o.castShadow = !o.material.transparent;
  });
  c.root.scale.setScalar(1.12);
  return c;
}

export function createVillagers(scene, cabins, CABIN, colliders) {
  const bubble = document.getElementById('speech');
  const speech = createVillagerSpeech();
  let speechHidden = false, utteranceId = 0;
  const list = cabins.map((cabin, i) => {
    const spec = KINDS[i % KINDS.length];
    const c = buildCritter(spec);
    c.root.visible = false;
    cabin.group.add(c.root);
    return {
      ...c,
      spec,
      cabin,
      state: 'inside', // inside -> stepping -> porch
      t: 0,
      line: 0,
      talking: false,
      hop: 0,
      lookYaw: 0,
      world: new THREE.Vector3(),
      roamAt: 0, roamGoal: new THREE.Vector3(),
    };
  });

  const inside = new THREE.Vector3(0, 0, CABIN.D / 2 - 0.4);
  const porch = new THREE.Vector3(1.6, 0, CABIN.D / 2 + 2.3);
  const tmp = new THREE.Vector3();
  let speaker = null;
  let speakerUntil = 0;

  let cheerUntil = 0;
  let stayUntil = 0;
  const GATHER_R = 10.5; // just outside the stone ring around the great tree
  const WALK_SPEED = 3.4;
  const walk = new THREE.Vector3();
  function say(v, text, now, seconds = 5) {
    speaker = v;
    speakerUntil = now + Math.max(seconds, text.length / 14 + 1);
    bubble.innerHTML = `<b>${v.spec.name}</b>${text}`;
    bubble.classList.add('show');
    const id = ++utteranceId;
    if (!speechHidden) speech.speak(v.spec.kind, text).then(duration => {
      if (id === utteranceId) speakerUntil = Math.max(speakerUntil, now + duration + 0.5);
    });
  }
  function chooseRoamGoal(v) {
    for (let attempt = 0; attempt < 15; attempt++) {
      const goal = porch.clone().add(new THREE.Vector3((Math.random() - 0.5) * 10, 0, 3 + Math.random() * 7));
      const end = v.cabin.group.localToWorld(goal.clone());
      let clear = true;
      for (let step = 1; step <= 8 && clear; step++) {
        const point = v.world.clone().lerp(end, step / 8);
        clear = !colliders.some(c => c !== v.collider && Math.hypot(c.x - point.x, c.z - point.z) < c.r + 0.9);
      }
      if (clear && end.distanceTo(v.world) > 2) { v.roamGoal.copy(goal); return true; }
    }
    return false;
  }

  return {
    list,
    appear(cabin, now) {
      const v = list.find((x) => x.cabin === cabin);
      if (!v || v.state !== 'inside') return;
      v.state = 'stepping';
      v.t = 0;
      v.root.visible = true;
      v.root.position.copy(inside);
      v.greetAt = now + 1.6;
    },
    // everyone out on their porches, hopping and waving for the celebration
    cheer(now, seconds = 24) {
      cheerUntil = now + seconds;
      list.forEach((v, i) => {
        if (v.state === 'inside') {
          v.state = 'stepping';
          v.t = 0;
          v.root.visible = true;
          v.root.position.copy(inside);
        }
        v.greetAt = 0;
        if (v.state === 'stepping' || v.state === 'porch' || v.state === 'roaming') v.gather = true;
        if (v.state === 'home') v.state = 'toTree'; // turn round and come back for another show
      });
      stayUntil = now + seconds + 10; // linger by the tree a little after the fireworks
      const lines = ['Merry Christmas, Steph!', 'Look at it all glow!', 'Best Christmas ever!', 'Havenfall is shining!'];
      list.forEach((v, i) => setTimeout(() => say(v, lines[i % lines.length], now + 4 + i * 3.2, 3), (4 + i * 3.2) * 1000));
    },
    react(v, now) {
      v.hop = 1;
      say(v, ['Hey! Brrr!', 'Ha! Right on the nose!', 'Oh, it’s ON now.'][Math.floor(Math.random() * 3)], now, 2.5);
    },
    update(dt, t, playerPos, camera, hidden) {
      if (hidden && !speechHidden) speech.stop();
      speechHidden = hidden;
      for (const v of list) {
        if (v.state === 'inside') continue;
        v.t += dt;
        if (v.state === 'stepping') {
          const k = Math.min(1, v.t / 1.4);
          v.root.position.lerpVectors(inside, porch, k * k * (3 - 2 * k));
          v.body.position.y = Math.abs(Math.sin(v.t * 9)) * 0.12;
          if (k >= 1) {
            v.state = 'porch';
            v.cabin.group.localToWorld(v.world.copy(porch));
            v.collider = { x: v.world.x, z: v.world.z, r: 0.9, br: 0.7, top: 3 };
            colliders.push(v.collider);
            v.roamAt = t + 8 + v.cabin.index * 1.5;
          }
        }
        // the celebration: walk over to the great tree, cheer there, then head home
        if ((v.state === 'porch' || v.state === 'roaming') && v.gather && t < cheerUntil) {
          v.gather = false;
          v.state = 'toTree';
          // each villager takes a spot on the ring around the tree, on their own side of it
          const a = Math.atan2(v.cabin.group.position.z, v.cabin.group.position.x) + (Math.random() - 0.5) * 0.25;
          v.spot = v.cabin.group.worldToLocal(new THREE.Vector3(Math.cos(a) * GATHER_R, 0, Math.sin(a) * GATHER_R));
        }
        if (v.state === 'atTree' && t > stayUntil) v.state = 'home';
        const nearby = Math.hypot(playerPos.x - v.world.x, playerPos.z - v.world.z) < 5.5;
        if (v.state === 'porch' && t > v.roamAt && t > cheerUntil && !nearby && !hidden) {
          if (chooseRoamGoal(v)) v.state = 'roaming';
          else v.roamAt = t + 8;
        }
        let walkYaw = null;
        if ((v.state === 'roaming' && !nearby && !(speaker === v && t < speakerUntil)) || v.state === 'toTree' || v.state === 'home') {
          const goal = v.state === 'toTree' ? v.spot : v.state === 'roaming' ? v.roamGoal : porch;
          walk.copy(goal).sub(v.root.position).setY(0);
          const dist = walk.length();
          const step = (v.state === 'roaming' ? 1.35 : WALK_SPEED) * dt;
          walkYaw = Math.atan2(walk.x, walk.z);
          if (dist <= step) {
            v.root.position.copy(goal);
            if (v.state === 'toTree') v.state = 'atTree';
            else {
              v.state = 'porch';
              v.roamAt = t + 6 + Math.random() * 8;
              v.cabin.group.localToWorld(v.world.copy(porch));
              if (v.collider) {
                v.collider.x = v.world.x;
                v.collider.z = v.world.z;
                if (!colliders.includes(v.collider)) colliders.push(v.collider);
              }
            }
          } else v.root.position.addScaledVector(walk, step / dist);
          v.body.position.y = Math.abs(Math.sin(v.t * 9)) * 0.14;
        }
        if (v.state === 'porch' && v.greetAt && t > v.greetAt) {
          v.greetAt = 0;
          say(v, v.spec.lines[0], t);
          v.line = 1;
        }
        v.cabin.group.localToWorld(v.world.copy(v.root.position));
        if (v.collider) { v.collider.x = v.world.x; v.collider.z = v.world.z; }
        const d = Math.hypot(playerPos.x - v.world.x, playerPos.z - v.world.z);
        // turn to face Steph when she's close
        let targetYaw = 0;
        if (walkYaw !== null) targetYaw = walkYaw;
        else if (v.state === 'atTree' && d > 6) {
          // face the great tree
          tmp.set(0, 0, 0);
          v.cabin.group.worldToLocal(tmp);
          targetYaw = Math.atan2(tmp.x - v.root.position.x, tmp.z - v.root.position.z);
        } else if (d < 14) {
          tmp.copy(playerPos);
          v.cabin.group.worldToLocal(tmp);
          targetYaw = Math.atan2(tmp.x - v.root.position.x, tmp.z - v.root.position.z);
        }
        let dy = targetYaw - v.root.rotation.y;
        dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        v.root.rotation.y += dy * (1 - Math.exp(-dt * 4));
        // idle bob, wave, hop
        v.hop = Math.max(0, v.hop - dt * 1.8);
        const cheering = t < cheerUntil;
        const standing = walkYaw === null && v.state !== 'stepping';
        if (cheering && standing && v.hop === 0 && Math.random() < dt * 2.2) v.hop = 1;
        if (standing) v.body.position.y = Math.sin(t * 2 + v.cabin.index) * 0.03 + Math.sin(v.hop * Math.PI) * 0.6;
        const waving = cheering || d < 10 || (speaker === v && t < speakerUntil);
        const snowman = v.spec.kind === 'snowman';
        const armTarget = waving ? (snowman ? -0.6 : 2.4) + Math.sin(t * 9) * 0.38 : snowman ? -1.25 : -0.3;
        v.parts.armL.rotation.z += (armTarget - v.parts.armL.rotation.z) * (1 - Math.exp(-dt * 8));
        v.parts.head.rotation.z = Math.sin(t * 1.3 + v.cabin.index) * 0.08;
        for (const [foot, sign] of [[v.parts.footL, 1], [v.parts.footR, -1]]) {
          if (!foot) continue;
          if (foot.userData.homeY === undefined) { foot.userData.homeY = foot.position.y; foot.userData.homeZ = foot.position.z; }
          const stride = walkYaw === null ? 0 : Math.sin(v.t * 8) * sign;
          foot.position.y = foot.userData.homeY + Math.max(0, stride) * 0.1;
          foot.position.z = foot.userData.homeZ + stride * 0.16;
          foot.rotation.x = stride * 0.25;
        }
        // blink now and then, plus each villager's own little habit
        if (!v.blinkAt) v.blinkAt = t + 1 + Math.random() * 3;
        if (t > v.blinkAt) {
          v.blinkEnd = t + 0.13;
          v.blinkAt = t + 2.2 + Math.random() * 3.5;
        }
        const open = t < v.blinkEnd ? 0.1 : 1;
        for (const e of v.parts.eyes) e.scale.y = open;
        v.idle?.(t, dt, { waving, walking: walkYaw !== null, vt: v.t });
        // chat when Steph walks up
        if ((v.state === 'porch' || v.state === 'roaming' || v.state === 'atTree') && d < 7 && !v.talking && (speaker === v || t >= speakerUntil)) {
          v.talking = true;
          say(v, v.spec.lines[v.line % v.spec.lines.length], t, 6);
          v.line += 1;
        } else if (d > 11) {
          v.talking = false;
        }
      }
      // keep the speech bubble over the speaker's head
      if (speaker && t < speakerUntil && !hidden) {
        speaker.cabin.group.localToWorld(tmp.copy(speaker.root.position).add(new THREE.Vector3(0, 3.6, 0)));
        tmp.project(camera);
        const onScreen = tmp.z < 1 && Math.abs(tmp.x) < 1.1 && Math.abs(tmp.y) < 1.1;
        bubble.style.left = `${((tmp.x + 1) / 2) * window.innerWidth}px`;
        bubble.style.top = `${((1 - tmp.y) / 2) * window.innerHeight}px`;
        bubble.classList.toggle('show', onScreen);
      } else {
        bubble.classList.remove('show');
      }
    },
  };
}

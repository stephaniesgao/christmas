import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { rand, canvasTex, barkTex, endGrainTex, stoneTex, plankTex, snowMaterial, triangleGeo, getGlowTexture } from './world.js';

// Havenfall Lodge: the big house by the skating rink. The exterior sits in the village;
// the interior is its own little scene that the game switches to when Steph walks in.

const W = 18; // width (x)
const D = 13; // depth (z), front faces +z
const BASE = 0.8; // stone base / porch deck height
const H = 6.6; // wall height above the base
const RISE = 4.4;
const OVER = 1;
const GABLE_W = 7.4; // the cross gable over the entrance
const GABLE_OUT = 2.6; // how far it sticks out from the front wall
const PORCH_OUT = 5.4; // porch depth from the front wall

const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...extra });

function signTexture(text) {
  return canvasTex(512, 112, (g, w, h) => {
    g.fillStyle = '#5a3a24';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 5; i++) {
      g.fillStyle = `rgba(0,0,0,${0.08 + (i % 2) * 0.05})`;
      g.fillRect(0, i * (h / 5), w, 2);
    }
    g.strokeStyle = '#f2d9a6';
    g.lineWidth = 5;
    g.strokeRect(10, 10, w - 20, h - 20);
    g.fillStyle = '#fbe7b8';
    g.font = 'bold 54px Georgia, serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, w / 2, h / 2 + 3);
  });
}

// ---------------------------------------------------------------------------
// exterior
// ---------------------------------------------------------------------------
export function buildLodge(scene, position, rotY) {
  const group = new THREE.Group();
  group.position.copy(position);
  group.rotation.y = rotY;
  const r = rand(909);
  const snowMat = snowMaterial();
  const stoneMat = new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 1 });
  const trimMat = mat(0xf3e6cc, { roughness: 0.7 });
  const darkWood = mat(0x4a2f20, { map: plankTex });
  const shingle = mat(0x3b2a24, { roughness: 0.9 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x2a1a10, emissive: 0xffb866, emissiveIntensity: 2.1, roughness: 0.4 });
  const wallColor = new THREE.Color(0x8a5a3a);

  // stone base and porch deck
  const base = new THREE.Mesh(new THREE.BoxGeometry(W + 1.2, BASE, D + 1.2), stoneMat);
  base.position.y = BASE / 2;
  const deck = new THREE.Mesh(new THREE.BoxGeometry(W + 1.2, BASE, PORCH_OUT), new THREE.MeshStandardMaterial({ map: plankTex, color: 0x9a7254 }));
  deck.position.set(0, BASE / 2, D / 2 + PORCH_OUT / 2 + 0.3);
  base.receiveShadow = deck.receiveShadow = true;
  group.add(base, deck);
  // steps down from the porch
  for (let i = 0; i < 3; i++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(4.4, BASE / 3, 0.7), stoneMat);
    step.position.set(0, (BASE / 3) * (2 - i) + BASE / 6, D / 2 + PORCH_OUT + 0.65 + i * 0.6);
    group.add(step);
  }

  // log walls (front/back along x, sides along z), interlocking at the corners
  const LR = 0.3;
  const rows = Math.round(H / (LR * 2));
  const logMats = [new THREE.MeshStandardMaterial({ map: barkTex, roughness: 0.9 }), new THREE.MeshStandardMaterial({ map: endGrainTex }), new THREE.MeshStandardMaterial({ map: endGrainTex })];
  const fb = new THREE.InstancedMesh(new THREE.CylinderGeometry(LR, LR, W + 1, 12), logMats, rows * 2);
  const sd = new THREE.InstancedMesh(new THREE.CylinderGeometry(LR, LR, D + 1, 12), logMats, rows * 2);
  const m = new THREE.Matrix4();
  const one = new THREE.Vector3(1, 1, 1);
  const alongX = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2);
  const alongZ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
  const c = new THREE.Color();
  let fi = 0;
  let si = 0;
  for (let row = 0; row < rows; row++) {
    const y = BASE + LR + row * LR * 2;
    for (const sz of [-1, 1]) {
      m.compose(new THREE.Vector3(0, y, sz * (D / 2)), alongX, one);
      fb.setMatrixAt(fi, m);
      fb.setColorAt(fi++, c.copy(wallColor).multiplyScalar(0.85 + r() * 0.3));
    }
    for (const sx of [-1, 1]) {
      m.compose(new THREE.Vector3(sx * (W / 2), y + LR, 0), alongZ, one);
      sd.setMatrixAt(si, m);
      sd.setColorAt(si++, c.copy(wallColor).multiplyScalar(0.85 + r() * 0.3));
    }
  }
  fb.castShadow = sd.castShadow = fb.receiveShadow = sd.receiveShadow = true;
  const core = new THREE.Mesh(new THREE.BoxGeometry(W - 0.3, H, D - 0.3), mat(0x4a3020));
  core.position.y = BASE + H / 2;
  group.add(fb, sd, core);

  // main roof: ridge runs left-right, slopes toward front and back
  const half = D / 2 + OVER;
  const slope = Math.hypot(half, RISE);
  const ang = Math.atan2(RISE, half);
  const top = BASE + H;
  for (const side of [-1, 1]) {
    const center = new THREE.Vector3(0, top + RISE / 2 + 0.2, (side * half) / 2);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(W + OVER * 2, 0.35, slope + 0.1), shingle);
    roof.position.copy(center);
    roof.rotation.x = side * ang;
    roof.castShadow = true;
    const normal = new THREE.Vector3(0, Math.cos(ang), side * Math.sin(ang));
    const snow = new THREE.Mesh(new RoundedBoxGeometry(W + OVER * 2 + 0.3, 0.6, slope - 0.1, 3, 0.25), snowMat);
    snow.position.copy(center).addScaledVector(normal, 0.38);
    snow.rotation.x = side * ang;
    snow.castShadow = true;
    group.add(roof, snow);
  }
  const ridge = new THREE.Mesh(new THREE.CapsuleGeometry(0.45, W + OVER * 2 - 0.4, 6, 10), snowMat);
  ridge.rotation.z = Math.PI / 2;
  ridge.position.set(0, top + RISE + 0.5, 0);
  group.add(ridge);
  const gableMat = new THREE.MeshStandardMaterial({ map: plankTex, color: 0x8a5a3a, side: THREE.DoubleSide });
  for (const sx of [-1, 1]) {
    const gable = new THREE.Mesh(triangleGeo(D + 0.4, RISE + 0.3), gableMat);
    gable.rotation.y = Math.PI / 2;
    gable.position.set(sx * (W / 2 + 0.15), top - 0.2, 0);
    group.add(gable);
    // upstairs window in each side gable
    const w = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.4), glass);
    w.rotation.y = sx * Math.PI / 2;
    w.position.set(sx * (W / 2 + 0.2), top + 1.3, 0);
    group.add(w);
  }

  // cross gable over the entrance, poking out of the front
  const gz = D / 2 + GABLE_OUT / 2;
  const gBody = new THREE.Mesh(new THREE.BoxGeometry(GABLE_W, H, GABLE_OUT), mat(0x7a4d30, { map: plankTex }));
  gBody.position.set(0, BASE + H / 2, gz);
  gBody.castShadow = true;
  group.add(gBody);
  const gRise = 3.4;
  const gHalf = GABLE_W / 2 + 0.6;
  const gSlope = Math.hypot(gHalf, gRise);
  const gAng = Math.atan2(gRise, gHalf);
  for (const side of [-1, 1]) {
    const center = new THREE.Vector3((side * gHalf) / 2, top + gRise / 2 + 0.2, gz - 0.6);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(gSlope + 0.1, 0.32, GABLE_OUT + D / 2 - 1), shingle);
    roof.position.copy(center);
    roof.rotation.z = -side * gAng;
    const normal = new THREE.Vector3(side * Math.sin(gAng), Math.cos(gAng), 0);
    const snow = new THREE.Mesh(new RoundedBoxGeometry(gSlope - 0.1, 0.55, GABLE_OUT + D / 2 - 0.8, 3, 0.22), snowMat);
    snow.position.copy(center).addScaledVector(normal, 0.36);
    snow.rotation.z = -side * gAng;
    roof.castShadow = snow.castShadow = true;
    group.add(roof, snow);
  }
  const gGable = new THREE.Mesh(triangleGeo(GABLE_W + 0.4, gRise + 0.2), new THREE.MeshStandardMaterial({ map: plankTex, color: 0x7a4d30, side: THREE.DoubleSide }));
  gGable.position.set(0, top - 0.1, D / 2 + GABLE_OUT + 0.01);
  group.add(gGable);
  // big triangular window up in the gable
  const triWin = new THREE.Mesh(triangleGeo(3.6, 1.9), glass);
  triWin.position.set(0, top + 0.35, D / 2 + GABLE_OUT + 0.05);
  const triFrame = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.8, 0.1), trimMat);
  triFrame.position.set(0, top + 1.2, D / 2 + GABLE_OUT + 0.08);
  group.add(triWin, triFrame);

  // the double front door, with a sign above
  const doorZ = D / 2 + GABLE_OUT + 0.06;
  for (const sx of [-1, 1]) {
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(1.3, 3.4, 0.15), mat(0x8e1f2b, { map: plankTex }));
    leaf.position.set(sx * 0.67, BASE + 1.7, doorZ);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), mat(0xd9b45a, { metalness: 0.6, roughness: 0.3 }));
    knob.position.set(sx * 0.18, BASE + 1.7, doorZ + 0.1);
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.9), glass);
    pane.position.set(sx * 0.67, BASE + 2.6, doorZ + 0.08);
    group.add(leaf, knob, pane);
  }
  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.25, 0.25), trimMat);
  doorFrame.position.set(0, BASE + 3.55, doorZ + 0.03);
  const wreath = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.17, 8, 20), mat(0x1f6b3f, { flatShading: true }));
  wreath.position.set(0, BASE + 2.9, doorZ + 0.22);
  const bow = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), mat(0xd62839));
  bow.position.set(0, BASE + 2.4, doorZ + 0.25);
  const sign = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.85, 0.12), [
    darkWood, darkWood, darkWood, darkWood,
    new THREE.MeshStandardMaterial({ map: signTexture('Havenfall Lodge'), roughness: 0.7 }),
    darkWood,
  ]);
  sign.position.set(0, BASE + 4.4, doorZ + 0.12);
  group.add(doorFrame, wreath, bow, sign);

  // front windows, two floors, with shutters and snowy sills
  const shutterMat = mat(0x2f5d3a, { map: plankTex });
  function windowAt(x, y, w, h) {
    const wg = new THREE.Group();
    wg.position.set(x, y, D / 2 + LR + 0.04);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, h + 0.3, 0.1), trimMat);
    frame.position.z = -0.06;
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glass);
    pane.position.z = 0.035;
    const mv = new THREE.Mesh(new THREE.BoxGeometry(0.09, h, 0.08), trimMat);
    const mh = new THREE.Mesh(new THREE.BoxGeometry(w, 0.09, 0.08), trimMat);
    mv.position.z = mh.position.z = 0.075;
    const sill = new THREE.Mesh(new RoundedBoxGeometry(w + 0.5, 0.18, 0.4, 2, 0.07), snowMat);
    sill.position.set(0, -h / 2 - 0.15, 0.16);
    wg.add(frame, pane, mv, mh, sill);
    for (const s of [-1, 1]) {
      const sh = new THREE.Mesh(new THREE.BoxGeometry(w * 0.4, h + 0.2, 0.08), shutterMat);
      sh.position.set(s * (w / 2 + w * 0.22 + 0.15), 0, 0.02);
      wg.add(sh);
    }
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: getGlowTexture(), color: 0xffb35c, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.position.z = 0.4;
    halo.scale.set(w * 2.2, h * 2.2, 1);
    wg.add(halo);
    group.add(wg);
  }
  for (const sx of [-1, 1]) {
    windowAt(sx * 5.6, BASE + 2.4, 1.7, 1.7);
    windowAt(sx * 7.9, BASE + 2.4, 1.3, 1.7);
    windowAt(sx * 5.6, BASE + 5.4, 1.4, 1.1);
    windowAt(sx * 7.9, BASE + 5.4, 1.1, 1.1);
  }

  // porch roof on posts, with a railing and a garland of lights
  const porchFront = D / 2 + PORCH_OUT;
  const porchRoof = new THREE.Mesh(new THREE.BoxGeometry(W + 1.4, 0.25, PORCH_OUT + 0.6), shingle);
  porchRoof.position.set(0, BASE + 4.15, D / 2 + PORCH_OUT / 2 + 0.2);
  porchRoof.rotation.x = 0.16;
  const porchSnow = new THREE.Mesh(new RoundedBoxGeometry(W + 1.5, 0.35, PORCH_OUT + 0.7, 2, 0.15), snowMat);
  porchSnow.position.copy(porchRoof.position).add(new THREE.Vector3(0, 0.27, 0));
  porchSnow.rotation.x = 0.16;
  porchRoof.castShadow = porchSnow.castShadow = true;
  group.add(porchRoof, porchSnow);
  const postXs = [-W / 2 - 0.2, -W / 4 - 0.6, -2.6, 2.6, W / 4 + 0.6, W / 2 + 0.2];
  for (const x of postXs) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, 3.5, 8), mat(0xe8dcc4));
    post.position.set(x, BASE + 1.75, porchFront - 0.25);
    post.castShadow = true;
    group.add(post);
    // candy-stripe ribbon wrapped round each post
    const wrap = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.04, 5, 14), mat(0xd62839));
    for (let k = 0; k < 5; k++) {
      const band = wrap.clone();
      band.rotation.x = Math.PI / 2 + 0.3;
      band.position.set(x, BASE + 0.5 + k * 0.65, porchFront - 0.25);
      group.add(band);
    }
  }
  const railMat = mat(0xe8dcc4);
  for (let i = 0; i < postXs.length - 1; i++) {
    const a = postXs[i];
    const b = postXs[i + 1];
    if (a === -2.6) continue; // opening at the steps
    const rail = new THREE.Mesh(new THREE.BoxGeometry(b - a, 0.14, 0.14), railMat);
    rail.position.set((a + b) / 2, BASE + 1.05, porchFront - 0.25);
    group.add(rail);
    for (let k = 1; k < 6; k++) {
      const spindle = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.9, 0.07), railMat);
      spindle.position.set(a + ((b - a) * k) / 6, BASE + 0.55, porchFront - 0.25);
      group.add(spindle);
    }
  }
  // sagging garland of bulbs between the posts
  const palette = [0xff4d63, 0xffcf4a, 0x5ef0a6, 0x5aaeff, 0xf08cff, 0xfff0c0];
  const bulbGeo = new THREE.SphereGeometry(0.11, 8, 6);
  bulbGeo.scale(1, 1.4, 1);
  const garlandBulbs = new THREE.InstancedMesh(bulbGeo, new THREE.MeshBasicMaterial({ color: 0xffffff }), 70);
  let gi = 0;
  for (let i = 0; i < postXs.length - 1; i++) {
    const a = postXs[i];
    const b = postXs[i + 1];
    for (let k = 0; k < 14 && gi < 70; k++) {
      const t = (k + 0.5) / 14;
      const x = a + (b - a) * t;
      const y = BASE + 3.45 - Math.sin(t * Math.PI) * 0.45;
      m.makeTranslation(x, y, porchFront - 0.1);
      garlandBulbs.setMatrixAt(gi, m);
      garlandBulbs.setColorAt(gi++, new THREE.Color(palette[gi % palette.length]).multiplyScalar(2.2));
    }
  }
  garlandBulbs.count = gi;
  group.add(garlandBulbs);

  // porch lanterns either side of the door
  const lampMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.05, 0.5) });
  for (const sx of [-1, 1]) {
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.5, 0.34), lampMat);
    lamp.position.set(sx * 2.1, BASE + 2.6, doorZ + 0.25);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.22, 4), mat(0x222228));
    cap.position.set(sx * 2.1, BASE + 2.96, doorZ + 0.25);
    cap.rotation.y = Math.PI / 4;
    group.add(lamp, cap);
  }
  const porchLight = new THREE.PointLight(0xffc98a, 30, 22, 1.3);
  porchLight.position.set(0, BASE + 3.2, D / 2 + PORCH_OUT - 0.5);
  group.add(porchLight);

  // a tall stone chimney up the right side, smoking
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(2, 14.5, 2), stoneMat);
  chimney.position.set(W / 2 + 0.9, 7.25, -2);
  chimney.castShadow = true;
  const chimCap = new THREE.Mesh(new RoundedBoxGeometry(2.4, 0.4, 2.4, 2, 0.15), snowMat);
  chimCap.position.set(W / 2 + 0.9, 14.6, -2);
  group.add(chimney, chimCap);
  const smoke = [];
  for (let i = 0; i < 9; i++) {
    const puff = new THREE.Sprite(new THREE.SpriteMaterial({ map: getGlowTexture(), color: 0xb8c0d4, transparent: true, opacity: 0, depthWrite: false }));
    puff.userData.offset = i / 9;
    group.add(puff);
    smoke.push(puff);
  }

  // snowdrifts around the base
  for (let i = 0; i < 8; i++) {
    const drift = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), snowMat);
    const sx = i % 2 ? 1 : -1;
    drift.position.set(sx * (W / 2 + 0.8), 0, -D / 2 + (i >> 1) * 3.5);
    drift.scale.set(1.2 + r() * 1.2, 0.5 + r() * 0.5, 1 + r());
    group.add(drift);
  }

  scene.add(group);
  group.updateMatrixWorld(true);
  const toWorld = (x, y, z) => group.localToWorld(new THREE.Vector3(x, y, z));
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const tmp = new THREE.Vector3();
  const local = (p) => tmp.copy(p).applyMatrix4(inv);

  return {
    group,
    // where Steph stands to use the door, and where she reappears when leaving
    doorSpot: toWorld(0, 0, D / 2 + GABLE_OUT + 1.4),
    exitSpot: toWorld(0, 0, D / 2 + PORCH_OUT + 3.4), // at the bottom of the porch steps
    exitYaw: rotY,
    // solid parts, in the lodge's local space
    solid(p, pad = 0.8) {
      const q = local(p);
      if (q.x > -W / 2 - 1 - pad && q.x < W / 2 + 1.9 + pad && q.z > -D / 2 - 1 - pad && q.z < D / 2 + 0.5 + pad) return true;
      if (Math.abs(q.x) < GABLE_W / 2 + pad && q.z < D / 2 + GABLE_OUT + pad && q.z > 0) return true;
      // porch posts and railings (leave the gap at the steps)
      if (q.z > D / 2 + PORCH_OUT - 0.25 - pad && q.z < D / 2 + PORCH_OUT - 0.25 + pad && q.x > -W / 2 - 0.5 && q.x < W / 2 + 0.5 && Math.abs(q.x) > 2.6) return true;
      return false;
    },
    // push a point out of the solid footprint (for walking)
    resolve(p, pad = 0.8) {
      if (!this.solid(p, pad)) return;
      const q = local(p).clone();
      // try the shortest way out along each axis
      const options = [];
      const push = (nx, nz) => {
        const test = group.localToWorld(new THREE.Vector3(nx, 0, nz));
        if (!this.solid(test, pad)) options.push({ d: Math.hypot(nx - q.x, nz - q.z), test });
      };
      for (const step of [0.1, 0.3, 0.6, 1.2, 2.4, 4]) {
        push(q.x + step, q.z);
        push(q.x - step, q.z);
        push(q.x, q.z + step);
        push(q.x, q.z - step);
        if (options.length) break;
      }
      if (options.length) {
        options.sort((a, b) => a.d - b.d);
        p.x = options[0].test.x;
        p.z = options[0].test.z;
      }
    },
    // standing height: the porch deck is raised
    groundAt(p) {
      const q = local(p);
      if (Math.abs(q.x) < W / 2 + 0.6 && q.z > D / 2 && q.z < D / 2 + PORCH_OUT + 0.3) return BASE;
      if (Math.abs(q.x) < 2.2 && q.z >= D / 2 + PORCH_OUT + 0.3 && q.z < D / 2 + PORCH_OUT + 2.2) {
        return BASE * (1 - (q.z - (D / 2 + PORCH_OUT + 0.3)) / 1.9);
      }
      return 0;
    },
    update(dt, t) {
      for (const puff of smoke) {
        const k = (t * 0.15 + puff.userData.offset) % 1;
        puff.position.set(W / 2 + 0.9 + Math.sin(k * 5 + puff.userData.offset * 9) * 0.6 * k, 15 + k * 8, -2 - k * 1.5);
        puff.scale.setScalar(1 + k * 4);
        puff.material.opacity = 0.32 * Math.sin(k * Math.PI);
      }
      porchLight.intensity = 30 * (0.96 + Math.sin(t * 2.3) * 0.02 + Math.sin(t * 3.7) * 0.02);
    },
  };
}

// ---------------------------------------------------------------------------
// interior
// ---------------------------------------------------------------------------
const IW = 21;
const ID = 15;
const IH = 6.4;

const floorTex = canvasTex(256, 256, (g, w, h) => {
  const r = rand(31);
  for (let i = 0; i < 8; i++) {
    const v = 120 + Math.floor(r() * 40);
    g.fillStyle = `rgb(${v + 30},${v - 5},${v - 45})`;
    g.fillRect(0, i * 32, w, 32);
    g.fillStyle = 'rgba(40,20,10,0.5)';
    g.fillRect(0, i * 32, w, 2);
    const off = r() * w;
    g.fillRect(off, i * 32, 2, 32);
    for (let k = 0; k < 6; k++) {
      g.strokeStyle = 'rgba(60,30,15,0.18)';
      g.beginPath();
      g.moveTo(0, i * 32 + 6 + k * 4);
      g.bezierCurveTo(w * 0.3, i * 32 + 4 + k * 4 + r() * 4, w * 0.6, i * 32 + 8 + k * 4, w, i * 32 + 6 + k * 4);
      g.stroke();
    }
  }
});
floorTex.repeat.set(4, 3);

const rugTex = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#a8282f';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = '#f3e3c4';
  for (let i = 0; i < 6; i++) {
    g.lineWidth = i % 2 ? 3 : 8;
    g.strokeRect(14 + i * 14, 14 + i * 14, w - 28 - i * 28, h - 28 - i * 28);
  }
  g.fillStyle = '#2f6b40';
  g.beginPath();
  g.arc(w / 2, h / 2, 34, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#f3e3c4';
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const rr = i % 2 ? 9 : 22;
    g.lineTo(w / 2 + Math.cos(a) * rr, h / 2 + Math.sin(a) * rr);
  }
  g.fill();
});

const plaidTex = canvasTex(128, 128, (g, w, h) => {
  g.fillStyle = '#b3262f';
  g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(20,40,30,0.55)';
  for (let i = 0; i < 4; i++) {
    g.fillRect(i * 32 + 8, 0, 12, h);
    g.fillRect(0, i * 32 + 8, w, 12);
  }
  g.fillStyle = 'rgba(255,230,180,0.5)';
  for (let i = 0; i < 4; i++) {
    g.fillRect(i * 32 + 24, 0, 2, h);
    g.fillRect(0, i * 32 + 24, w, 2);
  }
});

const nightWindowTex = canvasTex(128, 128, (g, w, h) => {
  const grad = g.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#0b1230');
  grad.addColorStop(1, '#2b3a6e');
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);
  const r = rand(5);
  g.fillStyle = '#ffffff';
  for (let i = 0; i < 60; i++) {
    g.globalAlpha = 0.4 + r() * 0.6;
    g.beginPath();
    g.arc(r() * w, r() * h, 0.6 + r() * 1.4, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
  // frost in the corners
  const frost = g.createRadialGradient(0, h, 0, 0, h, 70);
  frost.addColorStop(0, 'rgba(230,240,255,0.7)');
  frost.addColorStop(1, 'rgba(230,240,255,0)');
  g.fillStyle = frost;
  g.fillRect(0, 0, w, h);
});

export function buildInterior(renderer) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1a100a);
  const r = rand(77);
  const wood = new THREE.MeshStandardMaterial({ map: plankTex, color: 0x8a5a3a, roughness: 0.8 });
  const darkWood = new THREE.MeshStandardMaterial({ map: plankTex, color: 0x4e3220, roughness: 0.75 });
  const stoneMat = new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 1 });
  const fabricRed = new THREE.MeshStandardMaterial({ color: 0x9b2a30, roughness: 0.95 });
  const fabricGreen = new THREE.MeshStandardMaterial({ color: 0x2f5a44, roughness: 0.95 });
  const cream = new THREE.MeshStandardMaterial({ color: 0xf3e6cc, roughness: 0.9 });
  const boxes = []; // furniture footprints for walking: [minX, maxX, minZ, maxZ]
  const winMat = new THREE.MeshBasicMaterial({ map: nightWindowTex });
  const block = (x, z, w, d) => boxes.push([x - w / 2, x + w / 2, z - d / 2, z + d / 2]);
  const add = (mesh, x, y, z) => {
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  };

  // room shell
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(IW, ID), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.7 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const wallTex = barkTex.clone();
  wallTex.repeat.set(1, 1);
  const logWall = new THREE.MeshStandardMaterial({ map: plankTex, color: 0x9a6a46, roughness: 0.85 });
  const wallDefs = [
    [0, IH / 2, -ID / 2, 0, IW],
    [0, IH / 2, ID / 2, Math.PI, IW],
    [-IW / 2, IH / 2, 0, Math.PI / 2, ID],
    [IW / 2, IH / 2, 0, -Math.PI / 2, ID],
  ];
  for (const [x, y, z, ry, w] of wallDefs) {
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(w, IH), logWall);
    wall.position.set(x, y, z);
    wall.rotation.y = ry;
    wall.receiveShadow = true;
    scene.add(wall);
    // horizontal log ridges so it reads as a log cabin from inside
    for (let k = 0; k < 10; k++) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, w, 8), new THREE.MeshStandardMaterial({ map: barkTex, color: 0x8a5a3a }));
      log.rotation.z = Math.PI / 2;
      log.position.set(0, -IH / 2 + 0.3 + k * 0.64, 0.02);
      wall.add(log);
    }
  }
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(IW, ID), new THREE.MeshStandardMaterial({ map: plankTex, color: 0x6e4a30 }));
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = IH;
  scene.add(ceiling);
  for (let i = -3; i <= 3; i++) {
    add(new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.5, ID), darkWood), i * 2.6, IH - 0.25, 0);
  }

  // string lights along the beams
  const palette = [0xffd27a, 0xff8a7a, 0x9be7b0, 0x9cc8ff, 0xf0b0ff];
  const bulbGeo = new THREE.SphereGeometry(0.08, 8, 6);
  const beamLights = new THREE.InstancedMesh(bulbGeo, new THREE.MeshBasicMaterial({ color: 0xffffff }), 7 * 16);
  const mm = new THREE.Matrix4();
  let bi = 0;
  for (let i = -3; i <= 3; i++) {
    for (let k = 0; k < 16; k++) {
      const z = -ID / 2 + 0.5 + (k / 15) * (ID - 1);
      mm.makeTranslation(i * 2.6 + 0.28, IH - 0.55 - Math.abs(Math.sin(k * 0.7)) * 0.12, z);
      beamLights.setMatrixAt(bi, mm);
      beamLights.setColorAt(bi++, new THREE.Color(palette[(k + i) % palette.length]).multiplyScalar(2));
    }
  }
  scene.add(beamLights);

  // rug
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(7, 4.6), new THREE.MeshStandardMaterial({ map: rugTex, color: 0xc9b8a8, roughness: 1 }));
  rug.rotation.x = -Math.PI / 2;
  rug.position.set(-0.5, 0.01, -1.5);
  rug.receiveShadow = true;
  scene.add(rug);

  // ---- fireplace on the back wall ----
  const fx = -0.5;
  const fz = -ID / 2;
  add(new THREE.Mesh(new THREE.BoxGeometry(5, 3.6, 1.4), stoneMat), fx, 1.8, fz + 0.7);
  add(new THREE.Mesh(new THREE.BoxGeometry(3.2, IH - 3.6, 1.1), stoneMat), fx, 3.6 + (IH - 3.6) / 2, fz + 0.55);
  const hearthOpening = add(new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.9, 0.3), new THREE.MeshBasicMaterial({ color: 0x120804 })), fx, 1.25, fz + 1.3);
  hearthOpening.castShadow = false;
  add(new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.25, 1.8), stoneMat), fx, 0.12, fz + 1.2); // hearth
  add(new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.28, 0.75), darkWood), fx, 3.7, fz + 1.5); // mantel
  block(fx, fz + 1, 5.8, 2.4);
  // logs and fire
  for (const [lx, rot] of [[-0.45, 0.25], [0.4, -0.3]]) {
    const log = add(new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, 1.4, 8), new THREE.MeshStandardMaterial({ map: barkTex, color: 0x5a3a28 })), fx + lx, 0.42, fz + 1.75);
    log.rotation.z = Math.PI / 2;
    log.rotation.y = rot;
  }
  // stylized flames: layered cones (orange outside, yellow inside) that lick and sway
  const flames = [];
  const flameGeo = new THREE.ConeGeometry(1, 1, 8, 1);
  flameGeo.translate(0, 0.5, 0);
  const outer = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 0.75, 0.15), transparent: true, opacity: 0.92 });
  const inner = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.9, 0.6) });
  for (let i = 0; i < 7; i++) {
    const big = i % 2 === 0;
    const f = new THREE.Mesh(flameGeo, big ? outer : inner);
    const x = fx + (i - 3) * 0.2;
    f.position.set(x, 0.5, fz + 1.8 + (big ? 0 : 0.06));
    f.userData = { phase: r() * 6.28, w: big ? 0.2 : 0.12, h: big ? 0.85 + r() * 0.3 : 0.55 + r() * 0.2, x };
    scene.add(f);
    flames.push(f);
  }
  const fireGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: getGlowTexture(), color: 0xff9a40, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false }));
  fireGlow.position.set(fx, 0.95, fz + 2.05);
  fireGlow.scale.set(3.2, 2.2, 1);
  scene.add(fireGlow);
  const fireLight = new THREE.PointLight(0xff8a3a, 26, 18, 1.5);
  fireLight.position.set(fx, 1.4, fz + 2.4);
  scene.add(fireLight);
  // stockings on the mantel
  const stockingColors = [0xc8343c, 0x2f6b40, 0xc8343c, 0x2f6b40];
  stockingColors.forEach((col, i) => {
    const sx = fx - 1.8 + i * 1.2;
    const leg = add(new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.8, 0.14), new THREE.MeshStandardMaterial({ color: col, roughness: 0.95 })), sx, 3.15, fz + 1.88);
    const foot = add(new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.3, 0.14), leg.material), sx + 0.12, 2.75, fz + 1.88);
    const cuff = add(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.22, 0.17), cream), sx, 3.55, fz + 1.89);
    leg.castShadow = foot.castShadow = cuff.castShadow = false;
  });
  // garland with little lights along the mantel
  const garland = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.13, 6, 40, Math.PI), new THREE.MeshStandardMaterial({ color: 0x23573a, flatShading: true }));
  garland.rotation.z = Math.PI;
  garland.scale.y = 0.18;
  garland.position.set(fx, 3.82, fz + 1.85);
  scene.add(garland);
  for (let i = 0; i < 14; i++) {
    const a = Math.PI + (i / 13) * Math.PI;
    const b = new THREE.Mesh(bulbGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(palette[i % palette.length]).multiplyScalar(2) }));
    b.position.set(fx + Math.cos(a) * 2.6, 3.82 + Math.sin(a) * 2.6 * 0.18, fz + 1.95);
    scene.add(b);
  }
  // candles on the mantel
  for (const cx of [fx - 2.2, fx + 2.2]) {
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.45, 10), cream), cx, 4.07, fz + 1.5);
    const flame = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 5), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.5, 1.6, 0.6) }));
    flame.scale.y = 1.8;
    flame.position.set(cx, 4.38, fz + 1.5);
    scene.add(flame);
  }

  // ---- christmas tree in the corner ----
  const tx = -IW / 2 + 2.4;
  const tz = -ID / 2 + 2.4;
  const needles = new THREE.MeshStandardMaterial({ color: 0x235a3c, roughness: 0.85, flatShading: true });
  for (let i = 0; i < 4; i++) {
    const cone = add(new THREE.Mesh(new THREE.ConeGeometry(1.7 - i * 0.35, 1.7, 10), needles), tx, 1.3 + i * 0.95, tz);
    cone.rotation.y = i * 0.5;
  }
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 0.6, 8), darkWood), tx, 0.3, tz);
  const treeStar = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2, 0.8) }));
  treeStar.position.set(tx, 5.3, tz);
  scene.add(treeStar);
  for (let k = 0; k < 40; k++) {
    const h = k / 40;
    const y = 0.8 + h * 4.1;
    const rad = 1.65 * (1 - h * 0.85) + 0.05;
    const a = h * Math.PI * 2 * 5;
    const b = new THREE.Mesh(bulbGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(palette[k % palette.length]).multiplyScalar(2.2) }));
    b.position.set(tx + Math.cos(a) * rad, y, tz + Math.sin(a) * rad);
    scene.add(b);
  }
  const ornCols = [0xd62a3a, 0xf2c14e, 0x3d7be0, 0xeeeeee];
  for (let k = 0; k < 16; k++) {
    const h = 0.1 + r() * 0.75;
    const y = 0.9 + h * 3.6;
    const rad = 1.65 * (1 - h * 0.85) + 0.1;
    const a = r() * Math.PI * 2;
    const o = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), new THREE.MeshStandardMaterial({ color: ornCols[k % 4], metalness: 0.5, roughness: 0.2 }));
    o.position.set(tx + Math.cos(a) * rad, y, tz + Math.sin(a) * rad);
    scene.add(o);
  }
  const giftCols = [[0xc8343c, 0xf2c14e], [0x2f6b40, 0xfff0c0], [0x3d7be0, 0xffffff], [0xf2c14e, 0xc8343c]];
  giftCols.forEach(([box, ribbon], i) => {
    const s = 0.5 + r() * 0.35;
    const a = 0.6 + i * 0.7;
    const gx = tx + Math.cos(a) * 1.6;
    const gz = tz + Math.sin(a) * 1.6;
    const gift = add(new THREE.Mesh(new THREE.BoxGeometry(s, s * 0.8, s), new THREE.MeshStandardMaterial({ color: box, roughness: 0.6 })), gx, s * 0.4, gz);
    gift.rotation.y = r();
    const rb = new THREE.MeshStandardMaterial({ color: ribbon, roughness: 0.4 });
    const r1 = new THREE.Mesh(new THREE.BoxGeometry(s + 0.02, s * 0.8 + 0.02, 0.08), rb);
    const r2 = new THREE.Mesh(new THREE.BoxGeometry(0.08, s * 0.8 + 0.02, s + 0.02), rb);
    gift.add(r1, r2);
  });
  block(tx, tz, 3.6, 3.6);
  const treeLight = new THREE.PointLight(0xffc27a, 10, 8, 1.5);
  treeLight.position.set(tx + 1.2, 2.5, tz + 1.2);
  scene.add(treeLight);

  // ---- sofa, armchairs, coffee table ----
  const sofa = new THREE.Group();
  sofa.position.set(-0.5, 0, 1.6);
  const seat = new THREE.Mesh(new RoundedBoxGeometry(4.2, 0.6, 1.5, 3, 0.15), fabricGreen);
  seat.position.y = 0.55;
  const back = new THREE.Mesh(new RoundedBoxGeometry(4.2, 1.2, 0.45, 3, 0.18), fabricGreen);
  back.position.set(0, 1.15, 0.55);
  sofa.add(seat, back);
  for (const sx of [-1, 1]) {
    const arm = new THREE.Mesh(new RoundedBoxGeometry(0.45, 0.95, 1.5, 3, 0.18), fabricGreen);
    arm.position.set(sx * 2.1, 0.78, 0);
    sofa.add(arm);
    const pillow = new THREE.Mesh(new RoundedBoxGeometry(0.7, 0.6, 0.2, 3, 0.1), sx < 0 ? fabricRed : cream);
    pillow.position.set(sx * 1.45, 1.12, 0.08);
    pillow.rotation.set(-0.25, 0, sx * 0.15);
    sofa.add(pillow);
  }
  const blanket = new THREE.Mesh(new RoundedBoxGeometry(1.4, 0.1, 1.6, 2, 0.04), new THREE.MeshStandardMaterial({ map: plaidTex }));
  blanket.position.set(1, 0.9, 0);
  blanket.rotation.z = 0.08;
  sofa.add(blanket);
  sofa.traverse((o) => {
    if (o.isMesh) o.castShadow = o.receiveShadow = true;
  });
  scene.add(sofa);
  block(-0.5, 1.7, 4.8, 1.8);
  for (const sx of [-1, 1]) {
    const chair = new THREE.Group();
    chair.position.set(-0.5 + sx * 3.6, 0, -1.2);
    chair.rotation.y = -sx * 1.15;
    const cs = new THREE.Mesh(new RoundedBoxGeometry(1.4, 0.55, 1.3, 3, 0.15), fabricRed);
    cs.position.y = 0.55;
    const cb = new THREE.Mesh(new RoundedBoxGeometry(1.4, 1.2, 0.35, 3, 0.15), fabricRed);
    cb.position.set(0, 1.1, 0.55);
    chair.add(cs, cb);
    for (const ax of [-1, 1]) {
      const a = new THREE.Mesh(new RoundedBoxGeometry(0.3, 0.8, 1.3, 2, 0.12), fabricRed);
      a.position.set(ax * 0.7, 0.75, 0);
      chair.add(a);
    }
    chair.traverse((o) => {
      if (o.isMesh) o.castShadow = o.receiveShadow = true;
    });
    scene.add(chair);
    block(-0.5 + sx * 3.6, -1.2, 1.7, 1.7);
  }
  const table = add(new THREE.Mesh(new RoundedBoxGeometry(2.2, 0.14, 1.1, 2, 0.05), darkWood), -0.5, 0.55, -1.3);
  for (const [lx, lz] of [[-0.9, -0.4], [0.9, -0.4], [-0.9, 0.4], [0.9, 0.4]]) {
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.5, 6), darkWood), -0.5 + lx, 0.25, -1.3 + lz);
  }
  block(-0.5, -1.3, 2.4, 1.3);
  const plate = add(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.26, 0.04, 16), cream), -0.2, 0.64, -1.3);
  for (let i = 0; i < 5; i++) {
    const cookie = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.035, 10), new THREE.MeshStandardMaterial({ color: 0xc28a4a }));
    cookie.position.set(-0.2 + Math.cos(i * 1.3) * 0.15, 0.68 + (i > 3 ? 0.035 : 0), -1.3 + Math.sin(i * 1.3) * 0.15);
    scene.add(cookie);
  }
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.3, 10), new THREE.MeshStandardMaterial({ color: 0xc8343c })), -1.1, 0.77, -1.3);
  const tableFlame = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 5), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.5, 1.6, 0.6) }));
  tableFlame.scale.y = 1.8;
  tableFlame.position.set(-1.1, 0.98, -1.3);
  scene.add(tableFlame);
  void plate;
  void table;

  // ---- bookshelf and windows ----
  const shelf = add(new THREE.Mesh(new THREE.BoxGeometry(0.6, 3.8, 3), darkWood), IW / 2 - 0.3, 1.9, 2.6);
  void shelf;
  const bookCols = [0x9b2a30, 0x2f5a44, 0x3d5a8a, 0xc28a4a, 0x6a3a6a, 0xd9b24f];
  for (let row = 0; row < 4; row++) {
    let z = 1.3;
    while (z < 3.9) {
      const bw = 0.12 + r() * 0.12;
      const bh = 0.55 + r() * 0.25;
      const book = new THREE.Mesh(new THREE.BoxGeometry(0.4, bh, bw), new THREE.MeshStandardMaterial({ color: bookCols[Math.floor(r() * bookCols.length)], roughness: 0.8 }));
      book.position.set(IW / 2 - 0.65, 0.4 + row * 0.92 + bh / 2, z + bw / 2);
      scene.add(book);
      z += bw + 0.02;
    }
  }
  block(IW / 2 - 0.4, 2.6, 1.2, 3.2);
  for (const [x, z, ry] of [[-IW / 2 + 0.02, 1.8, Math.PI / 2], [-IW / 2 + 0.02, -1.6, Math.PI / 2], [IW / 2 - 0.02, -3, -Math.PI / 2]]) {
    const wg = new THREE.Group();
    wg.position.set(x, 2.8, z);
    wg.rotation.y = ry;
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.8), winMat);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.1, 0.08), cream);
    frame.position.z = -0.05;
    const mv = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.8, 0.06), cream);
    const mh = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.09, 0.06), cream);
    mv.position.z = mh.position.z = 0.03;
    wg.add(frame, pane, mv, mh);
    for (const s of [-1, 1]) {
      const curtain = new THREE.Mesh(new THREE.BoxGeometry(0.5, 2.6, 0.1), fabricRed);
      curtain.position.set(s * 1.25, -0.1, 0.1);
      wg.add(curtain);
    }
    const wreath = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.1, 6, 16), new THREE.MeshStandardMaterial({ color: 0x1f6b3f, flatShading: true }));
    wreath.position.set(0, 0, 0.12);
    wg.add(wreath);
    scene.add(wg);
  }

  // ---- the front door (the way back out) ----
  {
    const dz = ID / 2 - 0.08;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(3.4, 4.2, 0.2), darkWood);
    frame.position.set(0, 2.1, dz);
    scene.add(frame);
    for (const sx of [-1, 1]) {
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(1.35, 3.7, 0.12), new THREE.MeshStandardMaterial({ map: plankTex, color: 0x8e1f2b }));
      leaf.position.set(sx * 0.7, 1.85, dz - 0.12);
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 1), winMat);
      pane.position.set(sx * 0.7, 2.75, dz - 0.19);
      pane.rotation.y = Math.PI;
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), new THREE.MeshStandardMaterial({ color: 0xd9b45a, metalness: 0.6, roughness: 0.3 }));
      knob.position.set(sx * 0.2, 1.8, dz - 0.22);
      scene.add(leaf, pane, knob);
    }
    const mat = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.3), new THREE.MeshStandardMaterial({ map: plaidTex, roughness: 1 }));
    mat.rotation.x = -Math.PI / 2;
    mat.position.set(0, 0.012, dz - 1);
    scene.add(mat);
    const exitSign = new THREE.Mesh(
      new THREE.PlaneGeometry(1.8, 0.6),
      new THREE.MeshBasicMaterial({
        map: canvasTex(256, 86, (g, w, h) => {
          g.fillStyle = '#5a3a24';
          g.fillRect(0, 0, w, h);
          g.strokeStyle = '#f2d9a6';
          g.lineWidth = 4;
          g.strokeRect(6, 6, w - 12, h - 12);
          g.fillStyle = '#fbe7b8';
          g.font = 'bold 42px Georgia, serif';
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillText('Way Out', w / 2, h / 2 + 2);
        }),
      }),
    );
    exitSign.position.set(0, 4.55, dz - 0.1);
    exitSign.rotation.y = Math.PI;
    scene.add(exitSign);
    const doorLight = new THREE.PointLight(0xffd6a0, 5, 7, 1.5);
    doorLight.position.set(0, 4.2, dz - 1.2);
    scene.add(doorLight);
  }

  // ---- kitchen corner: counter, stove and the hot chocolate station ----
  const kx = IW / 2 - 2.6;
  const kz = -ID / 2 + 1;
  const counterTop = new THREE.MeshStandardMaterial({ color: 0xe9e1d2, roughness: 0.5 });
  add(new THREE.Mesh(new THREE.BoxGeometry(5, 1.1, 1.4), new THREE.MeshStandardMaterial({ map: plankTex, color: 0x7a9a86 })), kx - 0.3, 0.55, kz);
  add(new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.12, 1.5), counterTop), kx - 0.3, 1.16, kz);
  block(kx - 0.3, kz, 5.2, 1.6);
  const stove = add(new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.1, 1.1), new THREE.MeshStandardMaterial({ color: 0x2a2a30, roughness: 0.4, metalness: 0.4 })), kx + 1, 1.27, kz);
  void stove;
  const burnerMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.15, 0.05, 0.03) });
  const burner = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.04, 6, 20), burnerMat);
  burner.rotation.x = Math.PI / 2;
  burner.position.set(kx + 1, 1.34, kz);
  scene.add(burner);
  const pot = new THREE.Group();
  pot.position.set(kx + 1, 1.36, kz);
  const potBody = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.38, 0.5, 20, 1, true), new THREE.MeshStandardMaterial({ color: 0xb8b8c0, metalness: 0.8, roughness: 0.3, side: THREE.DoubleSide }));
  potBody.position.y = 0.25;
  const potBottom = new THREE.Mesh(new THREE.CircleGeometry(0.38, 20), potBody.material);
  potBottom.rotation.x = -Math.PI / 2;
  potBottom.position.y = 0.01;
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.06, 0.08), darkWood);
  handle.position.set(0.7, 0.42, 0);
  const liquidMat = new THREE.MeshStandardMaterial({ color: 0xf5f1e8, roughness: 0.3 });
  const potLiquid = new THREE.Mesh(new THREE.CircleGeometry(0.39, 20), liquidMat);
  potLiquid.rotation.x = -Math.PI / 2;
  potLiquid.visible = false;
  const spoon = new THREE.Group();
  const spoonStick = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.9, 6), new THREE.MeshStandardMaterial({ color: 0xc28a4a }));
  spoonStick.position.y = 0.4;
  spoon.add(spoonStick);
  spoon.rotation.z = 0.35;
  spoon.position.set(0.15, 0.1, 0);
  spoon.visible = false;
  const swirlTex = canvasTex(256, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.translate(w / 2, h / 2);
    g.strokeStyle = 'rgba(250,238,220,0.9)';
    g.lineCap = 'round';
    for (let arm = 0; arm < 3; arm++) {
      g.lineWidth = 9 - arm * 2;
      g.beginPath();
      for (let k = 0; k < 120; k++) {
        const a = (k / 120) * Math.PI * 4 + (arm * Math.PI * 2) / 3;
        const r = 6 + (k / 120) * 112;
        g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      g.stroke();
    }
  });
  const swirlMat = new THREE.MeshBasicMaterial({ map: swirlTex, transparent: true, opacity: 0, depthWrite: false });
  const swirl = new THREE.Mesh(new THREE.CircleGeometry(0.38, 24), swirlMat);
  swirl.rotation.x = -Math.PI / 2;
  potLiquid.add(swirl);
  swirl.rotation.x = 0;
  swirl.position.z = 0.002;
  pot.add(potBody, potBottom, handle, potLiquid, spoon);
  pot.traverse((o) => {
    if (o.isMesh) o.castShadow = true;
  });
  scene.add(pot);
  // jars, a milk bottle and the cocoa tin on the counter, mugs on hooks
  // the milk bottle (pivots at its base so it can tip over the pot)
  const milk = new THREE.Group();
  const milkHome = new THREE.Vector3(kx - 1.4, 1.22, kz - 0.2);
  milk.position.copy(milkHome);
  const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.5, 14), new THREE.MeshStandardMaterial({ color: 0xf8f8f2, roughness: 0.25 }));
  bottle.position.y = 0.25;
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.15, 0.18, 14), bottle.material);
  neck.position.y = 0.59;
  const label = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.165, 0.18, 14, 1, true), new THREE.MeshStandardMaterial({ color: 0x3d7be0 }));
  label.position.y = 0.25;
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.05, 12), new THREE.MeshStandardMaterial({ color: 0xc8343c }));
  cap.position.y = 0.7;
  milk.add(bottle, neck, label, cap);
  milk.traverse((o) => o.isMesh && (o.castShadow = true));
  scene.add(milk);
  const stream = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 1, 8), new THREE.MeshStandardMaterial({ color: 0xfbf8f0, roughness: 0.2 }));
  stream.visible = false;
  scene.add(stream);
  // the cocoa tin, and a scoop that carries powder to the pot
  const tinPos = new THREE.Vector3(kx - 0.8, 1.4, kz - 0.3);
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.36, 14), new THREE.MeshStandardMaterial({ color: 0x8a4a2a, metalness: 0.3, roughness: 0.5 })), tinPos.x, tinPos.y, tinPos.z);
  const tinTop = new THREE.Mesh(new THREE.CircleGeometry(0.18, 14), new THREE.MeshStandardMaterial({ color: 0x4a2414 }));
  tinTop.rotation.x = -Math.PI / 2;
  tinTop.position.set(tinPos.x, tinPos.y + 0.181, tinPos.z);
  scene.add(tinTop);
  const scoop = new THREE.Group();
  const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xc0c4cc, metalness: 0.8, roughness: 0.3, side: THREE.DoubleSide }));
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.55, 6), bowl.material);
  stick.rotation.z = Math.PI / 2;
  stick.position.set(-0.36, 0.02, 0);
  const powder = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x5a2f1a, roughness: 1 }));
  powder.scale.y = 0.55;
  scoop.add(bowl, stick, powder);
  scoop.visible = false;
  scene.add(scoop);
  const puffs = [];
  for (let i = 0; i < 8; i++) {
    const pf = new THREE.Sprite(new THREE.SpriteMaterial({ map: getGlowTexture(), color: 0x7a4a2a, transparent: true, opacity: 0, depthWrite: false }));
    scene.add(pf);
    puffs.push(pf);
  }
  for (let i = 0; i < 3; i++) {
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.4 + i * 0.1, 10), new THREE.MeshStandardMaterial({ color: 0xdfe8e4, transparent: true, opacity: 0.7, roughness: 0.1 })), kx - 2.5 + i * 0.35, 1.42 + i * 0.05, kz - 0.4);
  }
  add(new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.08, 0.5), darkWood), kx - 0.6, 3.1, -ID / 2 + 0.3);
  const mugCols = [0xc8343c, 0x2f6b40, 0xf3e6cc, 0x3d7be0];
  mugCols.forEach((col, i) => {
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.34, 12), new THREE.MeshStandardMaterial({ color: col, roughness: 0.4 })), kx - 2 + i * 0.85, 2.75, -ID / 2 + 0.35);
  });
  // the mug that gets filled
  const mug = makeMug(0xc8343c);
  mug.group.position.set(kx - 0.1, 1.22, kz + 0.35);
  scene.add(mug.group);
  const steam = [];
  for (let i = 0; i < 6; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: getGlowTexture(), color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }));
    s.userData.offset = i / 6;
    scene.add(s);
    steam.push(s);
  }

  // ---- lighting: warm and cozy ----
  scene.add(new THREE.HemisphereLight(0xffe1c0, 0x3a2416, 0.7));
  const ceilingLight = new THREE.PointLight(0xffd6a0, 15, 20, 1.3);
  ceilingLight.position.set(-0.5, IH - 1.2, 1);
  scene.add(ceilingLight);
  const kitchenLight = new THREE.PointLight(0xfff0d8, 6, 9, 1.6);
  kitchenLight.position.set(kx - 0.5, 4.2, kz + 2.2);
  scene.add(kitchenLight);
  // warm environment light for the shiny things (ornaments, pot, mugs)
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 16, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.55, 0.32, 0.18), side: THREE.BackSide })));
  const fireBlob = new THREE.Mesh(new THREE.SphereGeometry(1.6, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1.4, 0.5) }));
  fireBlob.position.set(0, 1, -8);
  envScene.add(fireBlob);
  scene.environment = pmrem.fromScene(envScene, 0.04).texture;

  return {
    scene,
    bounds: { minX: -IW / 2 + 0.7, maxX: IW / 2 - 0.7, minZ: -ID / 2 + 0.7, maxZ: ID / 2 - 0.7, height: IH },
    boxes,
    spawn: new THREE.Vector3(5.6, 0, 1.2),
    spawnYaw: Math.PI,
    doorSpot: new THREE.Vector3(0, 0, ID / 2 - 1.2),
    stationSpot: new THREE.Vector3(kx - 0.1, 0, kz + 1.6),
    stationLook: new THREE.Vector3(kx - 0.1, 1.4, kz),
    resolve(p, pad = 0.6) {
      p.x = THREE.MathUtils.clamp(p.x, this.bounds.minX, this.bounds.maxX);
      p.z = THREE.MathUtils.clamp(p.z, this.bounds.minZ, this.bounds.maxZ);
      for (const [x0, x1, z0, z1] of boxes) {
        if (p.x > x0 - pad && p.x < x1 + pad && p.z > z0 - pad && p.z < z1 + pad) {
          const dl = p.x - (x0 - pad);
          const dr = x1 + pad - p.x;
          const db = p.z - (z0 - pad);
          const df = z1 + pad - p.z;
          const mn = Math.min(dl, dr, db, df);
          if (mn === dl) p.x = x0 - pad;
          else if (mn === dr) p.x = x1 + pad;
          else if (mn === db) p.z = z0 - pad;
          else p.z = z1 + pad;
        }
      }
    },
    // hot chocolate props
    cocoa: {
      setBurner(on) {
        burnerMat.color.setRGB(on ? 2.2 : 0.15, on ? 0.6 : 0.05, on ? 0.15 : 0.03);
      },
      setPot(level, color) {
        potLiquid.visible = level > 0;
        potLiquid.position.y = 0.02 + level * 0.36;
        if (color) liquidMat.color.set(color);
      },
      setSpoon(visible, angle = 0) {
        spoon.visible = visible;
        spoon.rotation.y = angle;
      },
      setSteam(amount) {
        steamAmount = amount;
      },
      // tip the milk bottle over the pot (k: 0 at rest -> 1 fully pouring)
      pourMilk(k) {
        const over = new THREE.Vector3(pot.position.x - 0.45, pot.position.y + 0.75, pot.position.z);
        const lift = Math.min(1, k * 3);
        milk.position.lerpVectors(milkHome, over, lift);
        milk.rotation.z = -lift * 1.9; // tip toward the pot
        const pouring = k > 0.3 && k < 0.92;
        stream.visible = pouring;
        if (pouring) {
          const mouth = milk.localToWorld(new THREE.Vector3(0, 0.68, 0));
          const bottom = new THREE.Vector3(pot.position.x - 0.15, pot.position.y + 0.15, pot.position.z);
          stream.position.lerpVectors(mouth, bottom, 0.5);
          stream.scale.set(1, mouth.distanceTo(bottom), 1);
          stream.lookAt(bottom);
          stream.rotateX(Math.PI / 2);
        }
        if (k >= 1) {
          milk.position.copy(milkHome);
          milk.rotation.z = 0;
        }
      },
      // carry a scoop of cocoa from the tin and tip it into the pot
      scoop(k) {
        scoop.visible = k > 0 && k < 1;
        const above = new THREE.Vector3(pot.position.x, pot.position.y + 0.85, pot.position.z);
        const fromTin = tinPos.clone().add(new THREE.Vector3(0, 0.3, 0));
        if (k < 0.25) scoop.position.lerpVectors(tinPos.clone().add(new THREE.Vector3(0, 0.12, 0)), fromTin, k / 0.25);
        else if (k < 0.7) {
          const a = (k - 0.25) / 0.45;
          scoop.position.lerpVectors(fromTin, above, a);
          scoop.position.y += Math.sin(a * Math.PI) * 0.35;
        } else scoop.position.copy(above);
        const tip = k > 0.7 ? Math.min(1, (k - 0.7) / 0.15) : 0;
        scoop.rotation.x = tip * 2.2;
        powder.visible = tip < 0.6;
        puffs.forEach((pf, i) => {
          const pk = (k - 0.75 - i * 0.012) / 0.25;
          const on = pk > 0 && pk < 1;
          pf.material.opacity = on ? 0.5 * Math.sin(pk * Math.PI) : 0;
          pf.position.set(above.x + Math.cos(i * 1.7) * pk * 0.3, above.y - 0.2 - pk * 0.35 + Math.sin(i) * 0.05, above.z + Math.sin(i * 1.7) * pk * 0.3);
          pf.scale.setScalar(0.12 + pk * 0.25);
        });
      },
      // stirring: the milk swirl turns with the spoon and fades as it mixes in
      setSwirl(angle, amount) {
        swirl.rotation.z = angle;
        swirlMat.opacity = amount;
      },
      potTop: () => pot.localToWorld(new THREE.Vector3(0, 0.4, 0)),
      mug,
    },
    update(dt, t) {
      for (const f of flames) {
        const u = f.userData;
        const fl = 0.8 + Math.sin(t * 9 + u.phase) * 0.15 + Math.sin(t * 17 + u.phase * 2) * 0.08;
        f.scale.set(u.w * (1.1 - fl * 0.2), u.h * fl, u.w * (1.1 - fl * 0.2));
        f.position.x = u.x + Math.sin(t * 5 + u.phase) * 0.04;
        f.rotation.z = Math.sin(t * 6 + u.phase) * 0.12;
      }
      fireGlow.material.opacity = 0.6 + Math.sin(t * 8) * 0.08;
      fireLight.intensity = 26 * (0.85 + Math.sin(t * 7) * 0.08 + Math.sin(t * 13.3) * 0.07);
      treeStar.rotation.y = t * 0.7;
      for (const s of steam) {
        const k = (t * 0.4 + s.userData.offset) % 1;
        s.position.set(pot.position.x + Math.sin(k * 6 + s.userData.offset * 8) * 0.12, pot.position.y + 0.5 + k * 1.2, pot.position.z);
        s.scale.setScalar(0.3 + k * 0.6);
        s.material.opacity = steamAmount * 0.35 * Math.sin(k * Math.PI);
      }
      mug.update(dt, t);
    },
  };
}
let steamAmount = 0;

// a mug that can be filled and topped; reused for the one Steph carries
export function makeMug(color) {
  const group = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.19, 0.42, 18, 1, true), new THREE.MeshStandardMaterial({ color, roughness: 0.35, side: THREE.DoubleSide }));
  body.position.y = 0.21;
  const bottom = new THREE.Mesh(new THREE.CircleGeometry(0.19, 18), body.material);
  bottom.rotation.x = -Math.PI / 2;
  bottom.position.y = 0.01;
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.035, 8, 16, Math.PI * 1.3), body.material);
  handle.position.set(0.24, 0.22, 0);
  handle.rotation.z = -Math.PI * 0.65;
  const liquidMat = new THREE.MeshStandardMaterial({ color: 0x5a2f1a, roughness: 0.25 });
  const liquid = new THREE.Mesh(new THREE.CircleGeometry(0.21, 18), liquidMat);
  liquid.rotation.x = -Math.PI / 2;
  liquid.position.y = 0.36;
  liquid.visible = false;
  group.add(body, bottom, handle, liquid);
  const toppings = {};
  // marshmallows
  const mallow = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    const mm = new THREE.Mesh(new RoundedBoxGeometry(0.09, 0.07, 0.09, 2, 0.025), new THREE.MeshStandardMaterial({ color: 0xfff8f0, roughness: 0.9 }));
    mm.position.set(Math.cos(i * 1.4) * 0.1, 0.39, Math.sin(i * 1.4) * 0.1);
    mm.rotation.y = i;
    mallow.add(mm);
  }
  toppings.marshmallows = mallow;
  // whipped cream swirl
  const cream = new THREE.Group();
  const creamMat = new THREE.MeshStandardMaterial({ color: 0xfffdf8, roughness: 0.8 });
  for (let i = 0; i < 4; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.16 - i * 0.04, 0.06 - i * 0.008, 8, 18), creamMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.42 + i * 0.06;
    cream.add(ring);
  }
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.1, 10), creamMat);
  tip.position.y = 0.66;
  cream.add(tip);
  toppings.cream = cream;
  // a candy cane hooked on the rim
  const canePts = [];
  for (let i = 0; i <= 10; i++) {
    const a = (i / 10) * Math.PI;
    canePts.push(new THREE.Vector3(0.07 - Math.cos(a) * 0.07, Math.sin(a) * 0.07, 0));
  }
  canePts.reverse();
  canePts.push(new THREE.Vector3(0.14, -0.38, 0));
  const cane = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(canePts), 24, 0.025, 6, false), new THREE.MeshStandardMaterial({ color: 0xffffff, map: caneStripe }));
  cane.position.set(-0.27, 0.45, 0);
  toppings.cane = cane;
  // sprinkles
  const sprinkles = new THREE.Group();
  const sCols = [0xff4d63, 0x5ef0a6, 0xffcf4a, 0x5aaeff];
  for (let i = 0; i < 18; i++) {
    const sp = new THREE.Mesh(new THREE.CapsuleGeometry(0.008, 0.03, 2, 4), new THREE.MeshStandardMaterial({ color: sCols[i % 4] }));
    const a = i * 2.4;
    const rr = 0.03 + (i % 5) * 0.035;
    sp.position.set(Math.cos(a) * rr, 0.385, Math.sin(a) * rr);
    sp.rotation.set(Math.PI / 2, 0, a);
    // where it lands on the whipped cream: on the upper outside of one of the swirl's rings,
    // tilted to lie along the curve of the cream
    const ring = i % 4;
    const R = 0.16 - ring * 0.04;
    const tube = 0.06 - ring * 0.008;
    const phi = 0.5 + ((i * 7) % 5) * 0.18; // up around the ring, from its side toward its top
    const ca = a + ring * 0.7;
    const cr = R + Math.cos(phi) * (tube + 0.006);
    const cy = 0.42 + ring * 0.06 + Math.sin(phi) * (tube + 0.006);
    const normal = new THREE.Vector3(Math.cos(ca) * Math.cos(phi), Math.sin(phi), Math.sin(ca) * Math.cos(phi));
    const along = new THREE.Vector3(-Math.sin(ca), 0, Math.cos(ca)).applyAxisAngle(normal, i * 1.3);
    sp.userData.flat = { pos: sp.position.clone(), quat: sp.quaternion.clone() };
    sp.userData.onCream = {
      pos: new THREE.Vector3(Math.cos(ca) * cr, cy, Math.sin(ca) * cr),
      quat: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), along),
    };
    sprinkles.add(sp);
  }
  toppings.sprinkles = sprinkles;
  for (const k in toppings) {
    toppings[k].visible = false;
    group.add(toppings[k]);
  }
  group.traverse((o) => {
    if (o.isMesh) o.castShadow = true;
  });
  let fill = 0;
  let target = 0;
  return {
    group,
    setFill(level) {
      target = level;
    },
    setTopping(name, on) {
      toppings[name].visible = on;
      // toppings sit on top of whatever is there
      // sprinkles settle onto the cream's swirl when there is some, otherwise onto the cocoa
      const onCream = toppings.cream.visible;
      for (const sp of toppings.sprinkles.children) {
        const at = onCream ? sp.userData.onCream : sp.userData.flat;
        sp.position.copy(at.pos);
        sp.quaternion.copy(at.quat);
      }
      toppings.marshmallows.position.y = toppings.cream.visible ? 0.22 : 0;
    },
    reset() {
      target = 0;
      fill = 0;
      for (const k in toppings) toppings[k].visible = false;
    },
    clone() {
      return group.clone(true);
    },
    update(dt) {
      fill += (target - fill) * Math.min(1, dt * 4);
      liquid.visible = fill > 0.02;
      liquid.position.y = 0.04 + fill * 0.34;
    },
  };
}
const caneStripe = canvasTex(64, 16, (g, w, h) => {
  g.fillStyle = '#fbf6ef';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#d42a36';
  for (let i = -16; i < w + 16; i += 12) {
    g.beginPath();
    g.moveTo(i, 0);
    g.lineTo(i + 6, 0);
    g.lineTo(i + 6 + h, h);
    g.lineTo(i + h, h);
    g.fill();
  }
});
caneStripe.repeat.set(6, 1);

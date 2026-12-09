// Rolling snowballs into snowmen.
// Little snowballs lie about in the snow. Walk into one and Steph pushes it along; it
// picks up snow and grows as it rolls. Push a smaller ball into a bigger one and it
// hops on top: base, middle, head. Three balls make a snowman, who gets a face,
// twig arms and a scarf.
import * as THREE from 'three';
import { snowMaterial } from './world.js';

const MAX_R = 1.35;
const MIN_BASE = 0.55;
const GROW = 0.045; // radius gained per metre rolled
const SCARVES = [0xc8343c, 0x2f6b46, 0x2c4a6e, 0xe0a030, 0x8a3fa0];

export function createSnowmen({ scene, world, resolve, burst, snowWhite, isFree }) {
  const ballGeo = new THREE.IcosahedronGeometry(1, 3);
  const ballMat = snowMaterial({ flatShading: false });
  const coal = new THREE.MeshStandardMaterial({ color: 0x1b1b22, roughness: 0.6 });
  const carrot = new THREE.MeshStandardMaterial({ color: 0xf07a24, roughness: 0.6 });
  const twig = new THREE.MeshStandardMaterial({ color: 0x4a3222, roughness: 1 });
  const balls = []; // { mesh, r, pos, base: ballRef|null, stack: [], done }
  const built = [];
  let hinted = false;

  function groundY(x, z) {
    return world.drifts.heightAt(x, z);
  }
  function spot() {
    for (let tries = 0; tries < 40; tries++) {
      const a = Math.random() * Math.PI * 2;
      const d = 20 + Math.random() * 80;
      const x = Math.cos(a) * d;
      const z = Math.sin(a) * d;
      if (isFree(x, z)) return new THREE.Vector3(x, 0, z);
    }
    return null;
  }
  function addBall(pos, r = 0.3 + Math.random() * 0.08) {
    const mesh = new THREE.Mesh(ballGeo, ballMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.rotation.set(Math.random() * 6, Math.random() * 6, 0);
    scene.add(mesh);
    const b = { mesh, r, pos: pos.clone(), base: null, stack: [], done: false };
    place(b);
    balls.push(b);
    return b;
  }
  function place(b) {
    b.mesh.scale.setScalar(b.r);
    if (b.base) return;
    b.pos.y = groundY(b.pos.x, b.pos.z) + b.r * 0.9;
    b.mesh.position.copy(b.pos);
  }
  // the balls stacked on a base sit one on top of the other
  function restack(base) {
    let y = base.pos.y + base.r * 0.82;
    for (const s of base.stack) {
      y += s.r * 0.82;
      s.mesh.position.set(base.pos.x, y, base.pos.z);
      s.pos.copy(s.mesh.position);
      y += s.r * 0.82;
    }
  }
  const freeBalls = () => balls.filter((b) => !b.base && !b.stack.length && !b.done);

  for (let i = 0; i < 9; i++) {
    const p = spot();
    if (p) addBall(p);
  }

  const tmp = new THREE.Vector3();
  const axis = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);

  function roll(b, from) {
    const dx = b.pos.x - from.x;
    const dz = b.pos.z - from.z;
    const d = Math.hypot(dx, dz);
    if (d < 1e-4) return;
    axis.set(dz, 0, -dx).normalize();
    q.setFromAxisAngle(axis, d / b.r);
    b.mesh.quaternion.premultiply(q);
    b.r = Math.min(MAX_R, b.r + d * GROW);
    place(b);
  }

  function stackOnto(top, base) {
    // the smaller ball hops onto the bigger one. Whatever size it was, it's packed down
    // to fit: a middle about three quarters of the base, a head about two thirds of the middle,
    // so a snowman can always be finished even if the balls grew alike while you rolled them
    const below = base.stack.length ? base.stack[base.stack.length - 1] : base;
    top.r = Math.min(top.r, below.r * (base.stack.length ? 0.68 : 0.76));
    place(top);
    top.base = base;
    base.stack.push(top);
    top.mesh.quaternion.identity();
    restack(base);
    burst(top.pos.clone(), snowWhite, 14, 2.2, 4);
    if (base.stack.length === 2) finish(base);
    else onHint?.('stacked');
    return true;
  }
  function canStack(top, base) {
    if (base.base || base.done || base.r < MIN_BASE) return false;
    const below = base.stack.length ? base.stack[base.stack.length - 1] : base;
    // any loose ball can go on top; stackOnto packs it down to fit. When two loose balls
    // meet, the bigger one (or the one already started as a snowman) is the base
    if (base.stack.length >= 2 || top.stack.length) return false;
    return base.stack.length > 0 || top.r <= below.r;
  }

  // three balls stacked: the snowman is built, and waits for you to dress him
  function finish(base, auto = false) {
    base.done = true;
    const [mid, head] = base.stack;
    base.parts = {};
    base.needs = new Set(PARTS);
    base.scarfColor = SCARVES[Math.floor(Math.random() * SCARVES.length)];
    built.push(base);
    world.colliders.push({ x: base.pos.x, z: base.pos.z, r: base.r * 0.95, br: base.r, top: head.pos.y + head.r });
    for (let i = 0; i < 3; i++) burst(head.pos.clone().add(new THREE.Vector3(0, i * 0.4, 0)), snowWhite, 18, 3, 4);
    if (auto) {
      // friends' snowmen arrive already dressed, facing the village
      const yaw = Math.atan2(-base.pos.x, -base.pos.z);
      const front = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
      for (const k of PARTS) placePart(base, k, null, front, true);
      return;
    }
    onBuilt?.(base);
  }
  let onBuilt = null;
  let onDressed = null;

  // ---- the parts you put on him ----
  const PARTS = ['face', 'nose', 'scarf', 'buttons', 'arms', 'hat'];
  // the ball a part belongs on, and the direction it faces (outward from that ball)
  function placePart(base, kind, point, dirHint, quiet = false) {
    if (!base.needs?.has(kind)) return false;
    const [mid, head] = base.stack;
    const ball = kind === 'arms' || kind === 'buttons' ? mid : head;
    const r = ball.r;
    // which way the part faces: from the ball's centre toward where you clicked
    const dir = new THREE.Vector3();
    if (point) dir.subVectors(point, ball.pos);
    else dir.copy(dirHint);
    if (kind !== 'hat') dir.y = kind === 'arms' || kind === 'buttons' ? 0 : Math.max(-0.3, Math.min(0.5, dir.y / Math.max(r, 0.01)));
    dir.normalize();
    if (base.front && kind !== 'face' && kind !== 'arms') dir.copy(base.front);
    const g = new THREE.Group();
    g.position.copy(ball.pos);
    if (kind === 'face') {
      // two coal eyes and a coal smile
      for (const s of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(r * 0.11, 8, 6), coal);
        eye.position.set(s * r * 0.32, r * 0.22, r * 0.92);
        g.add(eye);
      }
      for (let i = 0; i < 5; i++) {
        const a = -0.55 + i * 0.275;
        const m = new THREE.Mesh(new THREE.SphereGeometry(r * 0.065, 6, 4), coal);
        m.position.set(Math.sin(a) * r * 0.62, -r * 0.24 - Math.cos(a * 1.5) * r * 0.1, Math.cos(a) * r * 0.9);
        g.add(m);
      }
      // whatever comes next lines up with the face
      base.front = new THREE.Vector3(dir.x, 0, dir.z).normalize();
      // Buttons may have been placed first; keep them facing the finished face.
      if (base.parts.buttons) base.parts.buttons.rotation.y = Math.atan2(base.front.x, base.front.z);
    } else if (kind === 'buttons') {
      for (const height of [0.45, 0, -0.45]) {
        const button = new THREE.Mesh(new THREE.SphereGeometry(r * 0.11, 8, 6), coal);
        button.scale.z = 0.6;
        button.position.set(0, r * height, r * Math.sqrt(1 - height * height) + r * 0.035);
        g.add(button);
      }
    } else if (kind === 'nose') {
      const nose = new THREE.Mesh(new THREE.ConeGeometry(r * 0.12, r * 0.8, 10), carrot);
      nose.rotation.x = Math.PI / 2;
      nose.position.set(0, 0, r * 1.25);
      g.add(nose);
    } else if (kind === 'scarf') {
      const knit = new THREE.MeshStandardMaterial({ color: base.scarfColor, roughness: 0.95 });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 0.95, r * 0.2, 10, 24), knit);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = -r * 0.75;
      const tail = new THREE.Mesh(new THREE.BoxGeometry(r * 0.32, r * 0.9, r * 0.12), knit);
      tail.position.set(r * 0.45, -r * 1.15, r * 0.82);
      tail.rotation.z = 0.15;
      g.add(ring, tail);
    } else if (kind === 'hat') {
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.55, r * 0.55, r * 0.85, 20), coal);
      crown.position.y = r * 1.22;
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.9, r * 0.9, r * 0.08, 24), coal);
      brim.position.y = r * 0.82;
      const band = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.56, r * 0.56, r * 0.14, 20, 1, true), new THREE.MeshStandardMaterial({ color: base.scarfColor }));
      band.position.y = r * 0.95;
      const tilt = new THREE.Group();
      tilt.add(crown, brim, band);
      tilt.rotation.z = -0.12;
      g.add(tilt);
    } else if (kind === 'arms') {
      // a twig arm on the side you clicked and one on the other side, waving up
      for (const s of [1, -1]) {
        const arm = new THREE.Group();
        const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.055, r * 1.7, 5), twig);
        stick.position.y = r * 0.85;
        const twigA = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, r * 0.5, 4), twig);
        twigA.position.set(0.08, r * 1.35, 0);
        twigA.rotation.z = -0.7;
        const twigB = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, r * 0.45, 4), twig);
        twigB.position.set(-0.07, r * 1.5, 0);
        twigB.rotation.z = 0.6;
        arm.add(stick, twigA, twigB);
        arm.position.set(0, r * 0.2, s * r * 0.85);
        arm.rotation.x = s * (Math.PI / 2 - 0.55);
        g.add(arm);
      }
    }
    // turn the part to face its direction (parts are built facing +z)
    g.rotation.y = Math.atan2(dir.x, dir.z);
    g.traverse((o) => {
      if (o.isMesh) o.castShadow = true;
    });
    scene.add(g);
    base.parts[kind] = g;
    base.needs.delete(kind);
    if (!quiet) {
      g.scale.setScalar(0.01);
      pops.push({ g, t: 0 });
      burst(g.position.clone().add(dir.clone().multiplyScalar(r)), snowWhite, 8, 1.6, 4);
      if (!base.needs.size) onDressed?.(base);
    }
    return true;
  }
  const pops = []; // parts popping on with a little bounce

  // the snowmen still waiting for parts, and their balls (for clicking on)
  function waiting() {
    return built.filter((b) => b.needs?.size);
  }
  function pickables() {
    const out = [];
    for (const b of waiting()) out.push(b.mesh, ...b.stack.map((s) => s.mesh));
    return out;
  }
  function baseOf(mesh) {
    return built.find((b) => b.mesh === mesh || b.stack.some((s) => s.mesh === mesh));
  }

  // build a finished snowman straight away (for friends' snowmen)
  function buildAt(x, z, radii) {
    const base = addBall(new THREE.Vector3(x, 0, z), radii[0]);
    const mid = addBall(new THREE.Vector3(x, 0, z), radii[1]);
    const head = addBall(new THREE.Vector3(x, 0, z), radii[2]);
    base.stack.push(mid, head);
    mid.base = head.base = base;
    restack(base);
    finish(base, true);
  }

  function update(dt, player, moving, vel) {
    for (let i = pops.length - 1; i >= 0; i--) {
      const p = pops[i];
      p.t += dt;
      const k = Math.min(1, p.t / 0.35);
      p.g.scale.setScalar(Math.max(0.01, k * (1 + Math.sin(k * Math.PI) * 0.35)));
      if (k >= 1) pops.splice(i, 1);
    }
    const pr = 0.75;
    const vl = vel ? Math.hypot(vel.x, vel.z) : 0;
    for (const b of balls) {
      if (b.base) continue;
      const dx = b.pos.x - player.x;
      const dz = b.pos.z - player.z;
      const d = Math.hypot(dx, dz);
      const min = b.r + pr;
      if (d >= min || d < 1e-4) continue;
      // she pushes it along ahead of her, in the direction she's walking, as long as
      // she's walking into it rather than away
      const into = vl > 0.5 ? (vel.x * dx + vel.z * dz) / (vl * d) : 0;
      if (moving && into > -0.2 && !b.stack.length && !b.done && b.r < MAX_R + 0.01) {
        tmp.copy(b.pos);
        let ux = dx / d;
        let uz = dz / d;
        if (vl > 0.5) {
          ux = ux * 0.3 + (vel.x / vl) * 0.7;
          uz = uz * 0.3 + (vel.z / vl) * 0.7;
          const ul = Math.hypot(ux, uz) || 1;
          ux /= ul;
          uz /= ul;
        }
        b.pos.x = player.x + ux * min;
        b.pos.z = player.z + uz * min;
        resolve(b.pos, b.r);
        roll(b, tmp);
        if (!hinted && b.r > 0.45) {
          hinted = true;
          onHint?.('roll');
        }
        // pushed into another ball?
        for (const o of balls) {
          if (o === b || o.base) continue;
          const od = Math.hypot(o.pos.x - b.pos.x, o.pos.z - b.pos.z);
          if (od > o.r + b.r * 0.9) continue;
          if (canStack(b, o) && stackOnto(b, o)) break;
          if (canStack(o, b) && !o.stack.length && stackOnto(o, b)) break;
          // otherwise they just bump
          const k = (o.r + b.r) / Math.max(od, 1e-4);
          b.pos.x = o.pos.x + (b.pos.x - o.pos.x) * k;
          b.pos.z = o.pos.z + (b.pos.z - o.pos.z) * k;
          place(b);
        }
      }
      if (b.base) continue;
      // the ball is solid: keep Steph outside it
      const d2 = Math.hypot(player.x - b.pos.x, player.z - b.pos.z);
      const min2 = b.r + pr;
      if (d2 < min2 && d2 > 1e-4) {
        player.x = b.pos.x + ((player.x - b.pos.x) / d2) * min2;
        player.z = b.pos.z + ((player.z - b.pos.z) / d2) * min2;
      }
    }
    // keep a few little snowballs lying about
    respawn -= dt;
    if (respawn <= 0) {
      respawn = 6;
      if (freeBalls().filter((b) => b.r < 0.5).length < 5) {
        const p = spot();
        if (p && Math.hypot(p.x - player.x, p.z - player.z) > 20) addBall(p);
      }
    }
  }
  let respawn = 6;
  let onHint = null;

  return {
    balls,
    built,
    update,
    buildAt,
    set onBuilt(fn) {
      onBuilt = fn;
    },
    set onDressed(fn) {
      onDressed = fn;
    },
    PARTS,
    placePart,
    waiting,
    pickables,
    baseOf,
    set onHint(fn) {
      onHint = fn;
    },
  };
}

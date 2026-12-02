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
    // the smaller ball hops onto the bigger one
    top.base = base;
    base.stack.push(top);
    top.mesh.quaternion.identity();
    restack(base);
    burst(top.pos.clone(), snowWhite, 14, 2.2, 4);
    if (base.stack.length === 2) finish(base);
    return true;
  }
  function canStack(top, base) {
    if (base.base || base.done || base.r < MIN_BASE) return false;
    const below = base.stack.length ? base.stack[base.stack.length - 1] : base;
    return base.stack.length < 2 && top.r < below.r * 0.95 && !top.stack.length;
  }

  function finish(base) {
    base.done = true;
    const [mid, head] = base.stack;
    const g = new THREE.Group();
    g.position.copy(head.pos);
    // face toward the village
    const yaw = Math.atan2(-base.pos.x, -base.pos.z);
    g.rotation.y = yaw;
    const hr = head.r;
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(hr * 0.1, 8, 6), coal);
      eye.position.set(s * hr * 0.32, hr * 0.22, hr * 0.88);
      g.add(eye);
    }
    const nose = new THREE.Mesh(new THREE.ConeGeometry(hr * 0.11, hr * 0.75, 8), carrot);
    nose.rotation.x = Math.PI / 2;
    nose.position.set(0, 0, hr * 1.2);
    g.add(nose);
    for (let i = 0; i < 5; i++) {
      const a = -0.6 + i * 0.3;
      const m = new THREE.Mesh(new THREE.SphereGeometry(hr * 0.06, 6, 4), coal);
      m.position.set(Math.sin(a) * hr * 0.7, -hr * 0.4 - Math.cos(a * 1.4) * hr * 0.12, Math.cos(a) * hr * 0.75);
      g.add(m);
    }
    const scarf = new THREE.Mesh(
      new THREE.TorusGeometry(hr * 0.92, hr * 0.17, 8, 20),
      new THREE.MeshStandardMaterial({ color: SCARVES[Math.floor(Math.random() * SCARVES.length)], roughness: 0.9 }),
    );
    scarf.rotation.x = Math.PI / 2;
    scarf.position.y = -hr * 0.72;
    g.add(scarf);
    if (Math.random() < 0.5) {
      const hat = new THREE.Mesh(new THREE.CylinderGeometry(hr * 0.55, hr * 0.55, hr * 0.8, 16), coal);
      hat.position.y = hr * 1.15;
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(hr * 0.85, hr * 0.85, hr * 0.08, 16), coal);
      brim.position.y = hr * 0.78;
      g.add(hat, brim);
    }
    scene.add(g);
    // twig arms out of the middle ball
    const arms = new THREE.Group();
    arms.position.copy(mid.pos);
    arms.rotation.y = yaw;
    for (const s of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, mid.r * 1.7, 5), twig);
      arm.rotation.z = s * (Math.PI / 2 - 0.5);
      arm.position.set(s * mid.r * 1.3, mid.r * 0.35, 0);
      arms.add(arm);
    }
    scene.add(arms);
    built.push({ base, face: g, arms });
    world.colliders.push({ x: base.pos.x, z: base.pos.z, r: base.r * 0.95, br: base.r, top: head.pos.y + hr });
    for (let i = 0; i < 3; i++) burst(head.pos.clone().add(new THREE.Vector3(0, i * 0.4, 0)), snowWhite, 18, 3, 4);
    onBuilt?.(base);
  }
  let onBuilt = null;

  // build a finished snowman straight away (for friends' snowmen)
  function buildAt(x, z, radii) {
    const base = addBall(new THREE.Vector3(x, 0, z), radii[0]);
    const mid = addBall(new THREE.Vector3(x, 0, z), radii[1]);
    const head = addBall(new THREE.Vector3(x, 0, z), radii[2]);
    base.stack.push(mid, head);
    mid.base = head.base = base;
    restack(base);
    const cb = onBuilt;
    onBuilt = null;
    finish(base);
    onBuilt = cb;
  }

  function update(dt, player, moving, vel) {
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
          onHint?.();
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
    set onHint(fn) {
      onHint = fn;
    },
  };
}

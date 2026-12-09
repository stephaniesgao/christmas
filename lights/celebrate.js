// The big celebration when every cabin in Havenfall is lit: a fireworks show over
// the village (rings, hearts, little Christmas trees, golden willows), glitter
// drifting down, and a slow camera flight around the great tree.
import * as THREE from 'three';

const MAX = 9000;
const SHOW_LENGTH = 26;

export function createCelebration({ scene, glowTexture, sfx, camera }) {
  // one big pool of glowing points for every spark, trail and glitter fleck
  const pos = new Float32Array(MAX * 3);
  const col = new Float32Array(MAX * 3);
  const vel = new Float32Array(MAX * 3);
  const base = new Float32Array(MAX * 3);
  const life = new Float32Array(MAX);
  const span = new Float32Array(MAX);
  const drag = new Float32Array(MAX);
  const grav = new Float32Array(MAX);
  const flick = new Uint8Array(MAX);
  let head = 0;
  for (let i = 0; i < MAX; i++) pos[i * 3 + 1] = -999;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const points = new THREE.Points(
    geo,
    new THREE.PointsMaterial({ size: 1.25, map: glowTexture, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  points.frustumCulled = false;
  points.renderOrder = 5;
  scene.add(points);

  // glitter drifts close to the camera, so it gets its own layer of much smaller points
  const GL = 1500;
  const gPos = new Float32Array(GL * 3);
  const gCol = new Float32Array(GL * 3);
  const gVel = new Float32Array(GL * 3);
  const gBase = new Float32Array(GL * 3);
  const gLife = new Float32Array(GL);
  let gHead = 0;
  for (let i = 0; i < GL; i++) gPos[i * 3 + 1] = -999;
  const gGeo = new THREE.BufferGeometry();
  gGeo.setAttribute('position', new THREE.BufferAttribute(gPos, 3));
  gGeo.setAttribute('color', new THREE.BufferAttribute(gCol, 3));
  const glitter = new THREE.Points(
    gGeo,
    new THREE.PointsMaterial({ size: 0.32, map: glowTexture, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  glitter.frustumCulled = false;
  scene.add(glitter);
  function fleck(p, color) {
    const i = gHead;
    gHead = (gHead + 1) % GL;
    gPos.set([p.x, p.y, p.z], i * 3);
    gVel.set([(Math.random() - 0.5) * 0.6, -2.2 - Math.random(), (Math.random() - 0.5) * 0.6], i * 3);
    gBase.set([color.r * 1.4, color.g * 1.4, color.b * 1.4], i * 3);
    gLife[i] = 12;
  }

  function spawn(p, v, color, { lifeS = 2, d = 0.9, g = 4, flicker = false, bright = 1.6 } = {}) {
    const i = head;
    head = (head + 1) % MAX;
    pos[i * 3] = p.x;
    pos[i * 3 + 1] = p.y;
    pos[i * 3 + 2] = p.z;
    vel[i * 3] = v.x;
    vel[i * 3 + 1] = v.y;
    vel[i * 3 + 2] = v.z;
    base[i * 3] = color.r * bright;
    base[i * 3 + 1] = color.g * bright;
    base[i * 3 + 2] = color.b * bright;
    life[i] = lifeS;
    span[i] = lifeS;
    drag[i] = d;
    grav[i] = g;
    flick[i] = flicker ? 1 : 0;
  }

  const gold = new THREE.Color('#ffd27a');
  const white = new THREE.Color('#fff6e0');
  const green = new THREE.Color('#4fe38a');
  const red = new THREE.Color('#ff4d63');
  const PALETTE = ['#ff4d63', '#ffcf4a', '#5ef0a6', '#5aaeff', '#f08cff', '#fff0c0', '#ff9a3c'].map((c) => new THREE.Color(c));
  const pick = () => PALETTE[Math.floor(Math.random() * PALETTE.length)];
  const v = new THREE.Vector3();
  const camRight = new THREE.Vector3();
  const camUp = new THREE.Vector3();

  // shapes drawn flat towards the camera so they read as a heart, star or tree
  function facing(center, x, y, scale, color, opts) {
    camRight.setFromMatrixColumn(camera.matrixWorld, 0);
    camUp.setFromMatrixColumn(camera.matrixWorld, 1);
    v.copy(camRight).multiplyScalar(x * scale).addScaledVector(camUp, y * scale);
    spawn(center, v, color, opts);
  }

  const shapes = {
    peony(c, color) {
      for (let k = 0; k < 260; k++) spawn(c, v.randomDirection().multiplyScalar(13 + Math.random() * 2), k % 9 === 0 ? white : color, { lifeS: 2.2, d: 1.1, g: 3 });
    },
    double(c, color) {
      const inner = pick();
      for (let k = 0; k < 180; k++) spawn(c, v.randomDirection().multiplyScalar(14), color, { lifeS: 2.2, d: 1.1, g: 3 });
      for (let k = 0; k < 110; k++) spawn(c, v.randomDirection().multiplyScalar(7), inner, { lifeS: 2, d: 1.1, g: 3 });
    },
    ring(c, color) {
      const axis = new THREE.Vector3(Math.random() - 0.5, 1, Math.random() - 0.5).normalize();
      const a = new THREE.Vector3(1, 0, 0).cross(axis).normalize();
      const b = axis.clone().cross(a);
      for (let k = 0; k < 140; k++) {
        const th = (k / 140) * Math.PI * 2;
        v.copy(a).multiplyScalar(Math.cos(th) * 14).addScaledVector(b, Math.sin(th) * 14);
        spawn(c, v, color, { lifeS: 2, d: 1, g: 2 });
      }
      for (let k = 0; k < 40; k++) spawn(c, v.randomDirection().multiplyScalar(3), white, { lifeS: 1.4, d: 1, g: 2 });
    },
    heart(c) {
      for (let k = 0; k < 200; k++) {
        const th = (k / 200) * Math.PI * 2;
        const x = 16 * Math.sin(th) ** 3;
        const y = 13 * Math.cos(th) - 5 * Math.cos(2 * th) - 2 * Math.cos(3 * th) - Math.cos(4 * th);
        facing(c, x, y + 2, 0.85, k % 7 === 0 ? white : red, { lifeS: 2.3, d: 1.3, g: 1.2, bright: 1.9 });
      }
    },
    star(c, color) {
      // a five-pointed star: walk the ten corners, alternating long and short
      for (let k = 0; k < 10; k++) {
        const r0 = k % 2 ? 6 : 15;
        const r1 = k % 2 ? 15 : 6;
        const a0 = (k / 10) * Math.PI * 2;
        const a1 = ((k + 1) / 10) * Math.PI * 2;
        for (let n = 0; n < 20; n++) {
          const u = n / 20;
          const x = Math.sin(a0) * r0 * (1 - u) + Math.sin(a1) * r1 * u;
          const y = Math.cos(a0) * r0 * (1 - u) + Math.cos(a1) * r1 * u;
          facing(c, x, y, 1, color, { lifeS: 2.1, d: 1.3, g: 1.2 });
        }
      }
    },
    tree(c) {
      // a little Christmas tree: green triangle outline, garland dots, gold star on top
      const pts = [];
      const edge = (x0, y0, x1, y1, n) => { for (let k = 0; k < n; k++) pts.push([x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n]); };
      edge(0, 12, -8, -6, 60);
      edge(-8, -6, 8, -6, 50);
      edge(8, -6, 0, 12, 60);
      for (const [x, y] of pts) facing(c, x, y, 1, green, { lifeS: 2.4, d: 1.4, g: 0.8, bright: 1.8 });
      for (let k = 0; k < 18; k++) {
        const y = -4 + Math.random() * 13;
        const w = ((12 - y) / 18) * 8 * 0.8;
        facing(c, (Math.random() * 2 - 1) * w, y, 1, pick(), { lifeS: 2.4, d: 1.4, g: 0.8, bright: 2.2 });
      }
      for (let k = 0; k < 10; k++) facing(c, 0, -6 - k * 0.6, 1, new THREE.Color('#a0623a'), { lifeS: 2.2, d: 1.4, g: 0.8 });
      for (let k = 0; k < 40; k++) {
        const th = (k / 40) * Math.PI * 2;
        const r = k % 2 ? 1.2 : 2.6;
        facing(c, Math.sin(th) * r, 14 + Math.cos(th) * r, 1, gold, { lifeS: 2.6, d: 1.4, g: 0.6, bright: 2.4 });
      }
    },
    willow(c) {
      for (let k = 0; k < 220; k++) spawn(c, v.randomDirection().multiplyScalar(11), gold, { lifeS: 4, d: 1.6, g: 5, bright: 1.4 });
    },
    crackle(c) {
      for (let k = 0; k < 220; k++) spawn(c, v.randomDirection().multiplyScalar(4 + Math.random() * 10), white, { lifeS: 1.8, d: 1.2, g: 3, flicker: true, bright: 2 });
      setTimeout(() => sfx.fireworkShimmer?.(), 700);
    },
  };

  // rockets climb on a sparkly trail, then go off
  const rockets = [];
  function launch(from, shape, height = 42 + Math.random() * 14) {
    const color = pick();
    const target = from.clone().setY(height).add(new THREE.Vector3((Math.random() - 0.5) * 8, 0, (Math.random() - 0.5) * 8));
    const dur = 1.3 + Math.random() * 0.4;
    rockets.push({ p: from.clone(), from: from.clone(), target, t: 0, dur, shape, color });
    sfx.whistle?.();
  }

  // the running order: a gentle start, shapes in the middle, a huge finale
  let show = null;
  let sites = [];
  function plan() {
    const q = [];
    const add = (at, shape, site) => q.push({ at, shape, site });
    const S = sites.length;
    add(0.2, 'peony', 0);
    add(1.0, 'peony', 2);
    add(1.8, 'ring', 4);
    add(2.6, 'double', 1);
    add(3.4, 'willow', 3);
    add(4.4, 'ring', 0);
    add(5.0, 'peony', 2);
    add(5.8, 'double', 4);
    add(6.4, 'double', 1);
    add(7.2, 'crackle', 3);
    add(8.6, 'heart', -1);
    add(10.0, 'willow', 0);
    add(10.3, 'willow', 2);
    add(10.6, 'willow', 4);
    add(11.4, 'tree', -1);
    add(12.8, 'ring', 2);
    add(13.2, 'ring', 4);
    add(14.0, 'star', -1);
    add(15.2, 'double', 1);
    add(15.6, 'crackle', 3);
    // the grand finale: everything at once
    const mix = ['peony', 'double', 'ring', 'willow', 'crackle', 'peony', 'star'];
    for (let k = 0; k < 26; k++) add(17.5 + k * 0.17, mix[k % mix.length], k % S);
    add(22.4, 'heart', -1);
    add(22.5, 'willow', 0);
    add(22.5, 'willow', 2);
    add(22.5, 'willow', 4);
    return q.sort((a, b) => a.at - b.at);
  }

  let startedAt = 0;
  function start(now, launchSites) {
    sites = launchSites.length ? launchSites : [new THREE.Vector3()];
    show = plan();
    startedAt = now;
    sfx.jingle?.();
  }

  function update(dt, t) {
    const local = t - startedAt;
    if (show) {
      while (show.length && show[0].at <= local) {
        const s = show.shift();
        const from = s.site < 0 ? new THREE.Vector3(0, 20, 0) : sites[s.site % sites.length].clone().setY(2);
        launch(from, s.shape, s.site < 0 ? 46 : undefined);
      }
      if (!show.length && !rockets.length) show = null;
      // glitter drifting down over the village while the show runs
      if (local < SHOW_LENGTH) {
        for (let k = 0; k < 3; k++) {
          const a = Math.random() * Math.PI * 2;
          const r = Math.sqrt(Math.random()) * 44;
          v.set(Math.cos(a) * r, 30 + Math.random() * 8, Math.sin(a) * r);
          fleck(v, Math.random() < 0.4 ? gold : pick());
        }
      }
    }
    for (let i = rockets.length - 1; i >= 0; i--) {
      const r = rockets[i];
      r.t += dt;
      const k = Math.min(1, r.t / r.dur);
      const e = 1 - (1 - k) * (1 - k);
      r.p.lerpVectors(r.from, r.target, e);
      for (let n = 0; n < 3; n++) spawn(r.p, v.set((Math.random() - 0.5) * 1.2, -2 - Math.random() * 2, (Math.random() - 0.5) * 1.2), gold, { lifeS: 0.6, d: 2, g: 2, bright: 1.3 });
      if (k >= 1) {
        shapes[r.shape](r.p, r.color);
        sfx.boom?.(camera.position.distanceTo(r.p));
        rockets.splice(i, 1);
      }
    }
    // move and fade every spark
    for (let i = 0; i < MAX; i++) {
      if (life[i] <= 0) continue;
      life[i] -= dt;
      const f = Math.exp(-drag[i] * dt);
      vel[i * 3] *= f;
      vel[i * 3 + 1] = vel[i * 3 + 1] * f - grav[i] * dt;
      vel[i * 3 + 2] *= f;
      pos[i * 3] += vel[i * 3] * dt;
      pos[i * 3 + 1] += vel[i * 3 + 1] * dt;
      pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
      let a = Math.min(1, life[i] / (span[i] * 0.45));
      if (flick[i]) a *= 0.35 + 0.65 * (Math.sin(t * 40 + i) > 0 ? 1 : 0.2);
      if (life[i] <= 0 || pos[i * 3 + 1] < 0.1) {
        life[i] = 0;
        pos[i * 3 + 1] = -999;
        a = 0;
      }
      col[i * 3] = base[i * 3] * a;
      col[i * 3 + 1] = base[i * 3 + 1] * a;
      col[i * 3 + 2] = base[i * 3 + 2] * a;
    }
    for (let i = 0; i < GL; i++) {
      if (gLife[i] <= 0) continue;
      gLife[i] -= dt;
      gPos[i * 3] += (gVel[i * 3] + Math.sin(t * 2 + i) * 0.5) * dt;
      gPos[i * 3 + 1] += gVel[i * 3 + 1] * dt;
      gPos[i * 3 + 2] += gVel[i * 3 + 2] * dt;
      const tw = Math.sin(t * 9 + i * 1.7) > 0 ? 1 : 0.3;
      const a = Math.min(1, gLife[i] / 2) * tw;
      if (gLife[i] <= 0 || gPos[i * 3 + 1] < 0.1) {
        gLife[i] = 0;
        gPos[i * 3 + 1] = -999;
      }
      gCol[i * 3] = gBase[i * 3] * a;
      gCol[i * 3 + 1] = gBase[i * 3 + 1] * a;
      gCol[i * 3 + 2] = gBase[i * 3 + 2] * a;
    }
    gGeo.attributes.position.needsUpdate = true;
    gGeo.attributes.color.needsUpdate = true;
    geo.attributes.position.needsUpdate = true;
    geo.attributes.color.needsUpdate = true;
  }

  // the camera's slow flight around the great tree while the show plays
  const camFrom = new THREE.Vector3();
  const lookFrom = new THREE.Vector3();
  const look = new THREE.Vector3();
  const goal = new THREE.Vector3();
  let fromYaw = 0;
  function beginFlight(cam, lookingAt) {
    camFrom.copy(cam.position);
    lookFrom.copy(lookingAt);
    fromYaw = Math.atan2(cam.position.x, cam.position.z);
  }
  function flightPose(cam, t) {
    const local = t - startedAt;
    const yaw = fromYaw + local * 0.13;
    const rise = Math.min(1, local / 6);
    const radius = 58 - rise * 6;
    goal.set(Math.sin(yaw) * radius, 12 + rise * 10, Math.cos(yaw) * radius);
    look.set(0, 16 + rise * 12, 0);
    const blend = Math.min(1, local / 2.5);
    const s = blend * blend * (3 - 2 * blend);
    cam.position.lerpVectors(camFrom, goal, s);
    cam.lookAt(look.lerp(lookFrom, 1 - s));
  }

  return {
    start,
    update,
    beginFlight,
    flightPose,
    length: SHOW_LENGTH,
    get running() { return Boolean(show) || rockets.length > 0; },
    get startedAt() { return startedAt; },
  };
}

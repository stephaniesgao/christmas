// Santa's sleigh. Every so often Santa and his reindeer fly across the night sky,
// right over the great tree, and drop a present into the plaza for Steph to open.
import * as THREE from 'three';
import { getGlowTexture } from './world.js';

const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...extra });

function makeReindeer(red) {
  const g = new THREE.Group();
  const fur = std(0x7a4f32);
  const pale = std(0xd9c3a4);
  const dark = std(0x2b1d14);
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 1.1, 4, 10), fur);
  body.rotation.x = Math.PI / 2;
  body.position.y = 1.3;
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.36, 10, 8), pale);
  belly.scale.set(1, 0.7, 1.6);
  belly.position.set(0, 1.12, 0);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.25, 0.8, 8), fur);
  neck.position.set(0, 1.75, 0.65);
  neck.rotation.x = 0.6;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.27, 10, 8), fur);
  head.scale.set(0.9, 0.9, 1.3);
  head.position.set(0, 2.1, 0.95);
  const nose = new THREE.Mesh(
    new THREE.SphereGeometry(red ? 0.11 : 0.08, 8, 6),
    red ? new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 0.25, 0.2) }) : dark,
  );
  nose.position.set(0, 2.05, 1.27);
  g.add(body, belly, neck, head, nose);
  if (red) {
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: getGlowTexture(), color: 0xff4030, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.scale.setScalar(2.4);
    nose.add(glow);
  }
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.25, 6), fur);
    ear.position.set(s * 0.2, 2.25, 0.85);
    ear.rotation.z = -s * 1.1;
    const antler = new THREE.Group();
    const main = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.04, 0.6, 5), pale);
    main.position.y = 0.3;
    const tine = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.3, 5), pale);
    tine.position.set(0, 0.35, 0.12);
    tine.rotation.x = 0.9;
    antler.add(main, tine);
    antler.position.set(s * 0.12, 2.3, 0.9);
    antler.rotation.z = -s * 0.45;
    g.add(ear, antler);
  }
  const legs = [];
  for (const [x, z] of [[-0.22, 0.45], [0.22, 0.45], [-0.22, -0.45], [0.22, -0.45]]) {
    const pivot = new THREE.Group();
    pivot.position.set(x, 1.1, z);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.9, 6), fur);
    leg.position.y = -0.45;
    const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.1, 6), dark);
    hoof.position.y = -0.9;
    pivot.add(leg, hoof);
    g.add(pivot);
    legs.push(pivot);
  }
  const tail = new THREE.Mesh(new THREE.SphereGeometry(0.12, 6, 5), pale);
  tail.position.set(0, 1.45, -0.78);
  g.add(tail);
  g.userData.legs = legs;
  return g;
}

function makeSleigh() {
  const g = new THREE.Group();
  const red = std(0xc4262e, { roughness: 0.45 });
  const gold = std(0xe0b040, { metalness: 0.6, roughness: 0.35 });
  // the sleigh body: a curled-up tub
  const shape = new THREE.Shape();
  shape.moveTo(-1.6, 0);
  shape.lineTo(1.2, 0);
  shape.quadraticCurveTo(2.1, 0.1, 2.0, 1.2);
  shape.quadraticCurveTo(1.6, 1.5, 1.3, 0.9);
  shape.lineTo(-0.9, 0.9);
  shape.quadraticCurveTo(-1.3, 1.9, -1.8, 1.7);
  shape.quadraticCurveTo(-1.9, 0.6, -1.6, 0);
  const tub = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 1.5, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 2 }), red);
  tub.rotation.y = -Math.PI / 2;
  tub.position.set(0.75, 0.45, 0);
  g.add(tub);
  for (const s of [-1, 1]) {
    const runner = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 4.2), gold);
    runner.position.set(s * 0.7, 0, 0.2);
    const curl = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.05, 6, 16, Math.PI * 1.3), gold);
    curl.rotation.y = Math.PI / 2;
    curl.position.set(s * 0.7, 0.4, 2.3);
    g.add(runner, curl);
    for (const z of [-1, 0.9]) {
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.5, 5), gold);
      strut.position.set(s * 0.7, 0.25, z);
      g.add(strut);
    }
  }
  // Santa
  const santa = new THREE.Group();
  const coat = std(0xd62a32);
  const white = std(0xf6f2ea);
  const skin = std(0xf0c4a0);
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.62, 14, 10), coat);
  torso.scale.set(1, 1.05, 0.95);
  torso.position.y = 1.55;
  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.08, 6, 20), std(0x1b1b22));
  belt.rotation.x = Math.PI / 2;
  belt.position.y = 1.45;
  const face = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10), skin);
  face.position.set(0, 2.35, 0.05);
  const beard = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10, 0, Math.PI * 2, Math.PI * 0.35, Math.PI * 0.65), white);
  beard.position.set(0, 2.3, 0.1);
  beard.scale.set(1, 1.3, 1);
  const hat = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.7, 12), coat);
  hat.position.set(0, 2.82, -0.05);
  hat.rotation.x = -0.4;
  const brim = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.07, 6, 16), white);
  brim.rotation.x = Math.PI / 2;
  brim.position.y = 2.55;
  const pom = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), white);
  pom.position.set(0, 3.0, -0.4);
  const armR = new THREE.Group();
  armR.position.set(0.55, 1.9, 0);
  const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.7, 8), coat);
  sleeve.position.y = 0.35;
  const mitt = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), white);
  mitt.position.y = 0.75;
  armR.add(sleeve, mitt);
  santa.add(torso, belt, face, beard, hat, brim, pom, armR);
  santa.position.set(0, 0.1, -0.2);
  g.add(santa);
  // the sack of presents
  const sack = new THREE.Mesh(new THREE.SphereGeometry(0.75, 12, 10), std(0x8a5a32, { roughness: 1 }));
  sack.scale.set(1, 1.15, 1);
  sack.position.set(0, 1.5, -1.4);
  g.add(sack);
  const lantern = new THREE.PointLight(0xffc880, 8, 14, 1.5);
  lantern.position.set(0, 2.5, 1.5);
  g.add(lantern);
  g.userData.wave = armR;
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
  for (const s of [-1, 1]) {
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.05, 6, 12), ribMat);
    loop.position.set(s * 0.16, 0.2, 0);
    loop.rotation.y = Math.PI / 2;
    loop.rotation.x = s * 0.5;
    lid.add(loop);
  }
  lid.position.y = 0.9;
  g.add(box, lid);
  g.traverse((o) => {
    if (o.isMesh) o.castShadow = true;
  });
  g.userData.lid = lid;
  return g;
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

  const flight = { active: false, t: 0, dur: 16, from: new THREE.Vector3(), to: new THREE.Vector3(), dropped: false };
  const falling = []; // presents on their way down
  const gold = new THREE.Color(1, 0.85, 0.5);
  const tmp = new THREE.Vector3();

  function fly() {
    if (flight.active) return;
    const a = Math.random() * Math.PI * 2;
    const dir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const side = new THREE.Vector3(-dir.z, 0, dir.x).multiplyScalar((Math.random() - 0.5) * 16);
    flight.from.copy(dir).multiplyScalar(-190).add(side).setY(40);
    flight.to.copy(dir).multiplyScalar(190).add(side).setY(46);
    flight.t = 0;
    flight.dropped = false;
    flight.active = true;
    rig.visible = true;
    rig.rotation.y = Math.atan2(dir.x, dir.z);
    onAnnounce?.();
    sfx.hoHoHo();
    setTimeout(() => sfx.sleighBells(9), 2500);
  }

  function dropPresent(from) {
    const colors = [[0xc8343c, 0xf3d36b], [0x2f6b46, 0xd62839], [0x2c4a6e, 0xf6f2ea], [0xe0a030, 0xc8343c], [0x8a3fa0, 0xf3d36b]];
    const [c, r] = colors[Math.floor(Math.random() * colors.length)];
    const p = makePresent(c, r);
    p.position.copy(from);
    scene.add(p);
    // aim for the snow just outside the great tree's stone ring
    const a = Math.random() * Math.PI * 2;
    const target = new THREE.Vector3(Math.cos(a) * 11, 0, Math.sin(a) * 11);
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
      }
      sleigh.userData.wave.rotation.z = -0.4 - Math.sin(t * 6) * 0.5;
      // a trail of golden sparkles
      if (Math.random() < dt * 30) {
        tmp.set((Math.random() - 0.5) * 2, 0.5, -2).applyMatrix4(rig.matrixWorld);
        burst(tmp, gold, 3, 1.2, 1);
      }
      if (!flight.dropped && k > 0.5) {
        flight.dropped = true;
        dropPresent(rig.position.clone());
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

  return { fly, update, get flying() { return flight.active; } };
}

// Dress-up: pick Steph (girl) or Forrest (boy), recolour hair, coat, scarf, mittens and
// boots, and pop a hat, bow or glasses on.
//
// Each character is one textured mesh, so colours are changed in the shader: hair is
// found by its brown texels above the shoulders, and each clothing part is tagged per
// vertex at load (tagParts). Accessories are little models parented to the head bone.
import * as THREE from 'three';

const AS_DRAWN = { id: 'drawn', label: 'As drawn', color: 'drawn' };
export const OPTIONS = {
  style: [
    { id: 'girl', label: 'Girl' },
    { id: 'boy', label: 'Boy' },
  ],
  hair: [
    { id: 'black', label: 'Black', color: '#141218' },
    { id: 'brown', label: 'Brown', color: '#4a2c1c' },
    { id: 'chestnut', label: 'Chestnut', color: '#7a3f22' },
    { id: 'ginger', label: 'Ginger', color: '#c25a22' },
    { id: 'blonde', label: 'Blonde', color: '#e2b65c' },
    { id: 'pink', label: 'Pink', color: '#e77fa6' },
    { id: 'silver', label: 'Silver', color: '#c9ccd6' },
    { id: 'blue', label: 'Blue', color: '#3f63c4' },
  ],
  coat: [
    AS_DRAWN,
    { id: 'red', label: 'Red', color: '#c8303a' },
    { id: 'green', label: 'Green', color: '#2f7d4a' },
    { id: 'blue', label: 'Blue', color: '#2f5fa8' },
    { id: 'purple', label: 'Purple', color: '#7b4aa8' },
    { id: 'pink', label: 'Pink', color: '#e27aa0' },
    { id: 'cream', label: 'Cream', color: '#efe2c6' },
    { id: 'navy', label: 'Navy', color: '#28325a' },
  ],
  scarf: [
    AS_DRAWN,
    { id: 'red', label: 'Red', color: '#c8303a' },
    { id: 'green', label: 'Green', color: '#2f7d4a' },
    { id: 'white', label: 'White', color: '#f2eee6' },
    { id: 'yellow', label: 'Yellow', color: '#e8b830' },
    { id: 'blue', label: 'Blue', color: '#3a6cc0' },
    { id: 'pink', label: 'Pink', color: '#e27aa0' },
  ],
  mitts: [
    AS_DRAWN,
    { id: 'red', label: 'Red', color: '#c8303a' },
    { id: 'green', label: 'Green', color: '#2f7d4a' },
    { id: 'white', label: 'White', color: '#f2eee6' },
    { id: 'yellow', label: 'Yellow', color: '#e8b830' },
    { id: 'blue', label: 'Blue', color: '#3a6cc0' },
    { id: 'pink', label: 'Pink', color: '#e27aa0' },
  ],
  boots: [
    AS_DRAWN,
    { id: 'black', label: 'Black', color: '#24212a' },
    { id: 'red', label: 'Red', color: '#a82a30' },
    { id: 'white', label: 'White', color: '#ece8e0' },
    { id: 'tan', label: 'Tan', color: '#c49a62' },
    { id: 'green', label: 'Green', color: '#2f6b46' },
  ],
  hat: [
    { id: 'none', label: 'No hat' },
    { id: 'beanie', label: 'Beanie' },
    { id: 'santa', label: 'Santa hat' },
    { id: 'tophat', label: 'Top hat' },
    { id: 'earmuffs', label: 'Earmuffs' },
    { id: 'antlers', label: 'Antlers' },
    { id: 'bow', label: 'Bow' },
  ],
  hatColor: [
    { id: 'red', label: 'Red', color: '#c8303a' },
    { id: 'green', label: 'Green', color: '#2f7d4a' },
    { id: 'cream', label: 'Cream', color: '#f1e6cf' },
    { id: 'blue', label: 'Blue', color: '#2f5fa8' },
    { id: 'pink', label: 'Pink', color: '#e27aa0' },
  ],
  extra: [
    { id: 'none', label: 'Nothing' },
    { id: 'glasses', label: 'Glasses' },
  ],
};

export const DEFAULT_LOOK = { style: 'girl', hair: 'black', coat: 'drawn', scarf: 'drawn', mitts: 'drawn', boots: 'drawn', hat: 'none', hatColor: 'red', extra: 'none' };

export function cleanLook(look) {
  const out = { ...DEFAULT_LOOK };
  // older saves: the bow used to be an "extra"
  if (look && look.extra === 'bow' && (!look.hat || look.hat === 'none')) look = { ...look, hat: 'bow', extra: 'none' };
  for (const key of Object.keys(DEFAULT_LOOK)) {
    if (look && OPTIONS[key].some((o) => o.id === look[key])) out[key] = look[key];
  }
  return out;
}
const colorOf = (key, id) => OPTIONS[key].find((o) => o.id === id)?.color || OPTIONS[key][0].color;

// ---------- clothing parts ----------
// Each vertex is tagged once at load: 1 coat, 2 scarf, 3 mittens, 4 boots, 0 anything else.
// Both models are 1.9 units tall with the same layout, so the regions are shared; the
// reference colours are each model's own (sampled from their textures).
export const PART_REFS = {
  girl: { bootTop: 0.176, bootMax: 0.192, coat: '#c37323', scarf: '#ba5c21', mitts: '#9d511d', boots: '#8c4c08', others: ['#6d4d31', '#614b37', '#f0c8a0', '#e0a471', '#f4efe6'] },
  boy: { bootTop: 0.186, bootMax: 0.2, coat: '#718c81', scarf: '#7a604c', mitts: '#685441', boots: '#795127', others: ['#764e2a', '#685036', '#f0cba2', '#f1e0c0', '#f4efe6'] },
};
function hsv(r, g, b) {
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  const d = mx - mn;
  let h = 0;
  if (d > 1e-5) {
    if (mx === r) h = 60 * (((g - b) / d) % 6);
    else if (mx === g) h = 60 * ((b - r) / d + 2);
    else h = 60 * ((r - g) / d + 4);
  }
  if (h < 0) h += 360;
  return [h, mx > 0 ? d / mx : 0, mx];
}
const hexHsv = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return hsv(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
};
// hue matters most (the scarf and the coat's shadows are both dark orange, but the
// scarf is redder); hue counts for less when a colour is nearly grey
function hsvDist(a, b) {
  let dh = Math.abs(a[0] - b[0]);
  if (dh > 180) dh = 360 - dh;
  const sat = Math.min(a[1], b[1]);
  return Math.hypot((dh / 10) * Math.min(1, sat * 3), (a[1] - b[1]) / 0.22, (a[2] - b[2]) / 0.3);
}
export function tagParts(mesh, style) {
  const ref = PART_REFS[style];
  const img = mesh.material.map?.image;
  const pos = mesh.geometry.attributes.position;
  const uv = mesh.geometry.attributes.uv;
  const parts = new Float32Array(pos.count);
  if (!img || !uv) {
    mesh.geometry.setAttribute('aPart', new THREE.BufferAttribute(parts, 1));
    return;
  }
  const cv = document.createElement('canvas');
  cv.width = img.width;
  cv.height = img.height;
  const g = cv.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0);
  const px = g.getImageData(0, 0, cv.width, cv.height).data;
  const R = { 1: hexHsv(ref.coat), 2: hexHsv(ref.scarf), 3: hexHsv(ref.mitts), 4: hexHsv(ref.boots) };
  const others = ref.others.map(hexHsv);
  for (let i = 0; i < pos.count; i++) {
    const ax = Math.abs(pos.getX(i));
    const y = pos.getY(i);
    const z = pos.getZ(i);
    if (y > 1.16) continue;
    const u = Math.min(cv.width - 1, Math.floor(uv.getX(i) * cv.width));
    const v = Math.min(cv.height - 1, Math.floor(uv.getY(i) * cv.height));
    const o = (v * cv.width + u) * 4;
    const c = hsv(px[o] / 255, px[o + 1] / 255, px[o + 2] / 255);
    // which parts could be here at all
    const cand = [];
    if (y < ref.bootMax) cand.push(4);
    if (y > 0.2) cand.push(1);
    if (y > 0.24 && y < 0.58 && ax > 0.27) cand.push(3);
    if ((y > 0.84 && y < 1.16) || (y > 0.55 && ax < 0.2 && z > 0.3)) cand.push(2);
    let best = 0;
    let bestD = 1.3;
    for (const k of cand) {
      const d = hsvDist(c, R[k]);
      if (d < bestD) {
        bestD = d;
        best = k;
      }
    }
    // dark seams and creases on the coat are still the coat
    if (!best && cand.includes(1)) {
      const dc = hsvDist(c, R[1]);
      if (dc < 2.1) {
        best = 1;
        bestD = dc;
      }
    }
    // dark creases in the scarf are still the scarf
    if (!best && cand.includes(2) && y > 0.84 && hsvDist(c, R[2]) < 2.1 && hsvDist(c, R[2]) < hsvDist(c, R[1])) {
      best = 2;
      bestD = hsvDist(c, R[2]);
    }
    // skin, hair, trousers and so on win if they're a closer match (but trousers can't
    // claim a mitten: Forrest's mittens are nearly the same brown)
    if (best) others.forEach((ot, oi) => {
      if (best === 3 && oi === 1) return;
      // (and hair can't claim the scarf below the hairline)
      if (best === 2 && oi === 0 && y < 1.1) return;
      if (hsvDist(c, ot) < bestD) best = 0;
    });
    // low down it's all boot (no speckles); nearer the cuff, colour decides boot vs trousers
    if (y < ref.bootTop) best = 4;
    if (best === 4 && y > ref.bootMax) best = 0;
    parts[i] = best;
  }
  // tidy up: an untagged vertex inside a small cube that's mostly one part joins that
  // part (fills stray specks, like creases on the boots)
  const cell = 0.03;
  const votes = new Map();
  const keyOf = (i) => `${Math.floor(pos.getX(i) / cell)},${Math.floor(pos.getY(i) / cell)},${Math.floor(pos.getZ(i) / cell)}`;
  const keys = new Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const k = keyOf(i);
    keys[i] = k;
    let v = votes.get(k);
    if (!v) votes.set(k, (v = [0, 0, 0, 0, 0]));
    v[parts[i]] += 1;
  }
  for (let pass = 0; pass < 2; pass++) {
    if (pass) {
      votes.forEach((v) => v.fill(0));
      for (let i = 0; i < pos.count; i++) votes.get(keys[i])[parts[i]] += 1;
    }
  for (let i = 0; i < pos.count; i++) {
    const v = votes.get(keys[i]);
    let best = 0;
    for (let p = 1; p <= 4; p++) if (v[p] > v[best]) best = p;
    const total = v[0] + v[1] + v[2] + v[3] + v[4];
    // only fill gaps; never repaint a vertex already tagged as another part
    if (!parts[i] && best && v[best] / total > 0.28 && !(best === 4 && pos.getY(i) > ref.bootTop)) parts[i] = best;
    // a stray coat speck inside the scarf (or scarf speck on the coat) joins its neighbours
    else if ((parts[i] === 1 || parts[i] === 2) && best && best !== parts[i] && (best === 1 || best === 2) && v[best] / total > 0.6) parts[i] = best;
  }
  }
  mesh.geometry.setAttribute('aPart', new THREE.BufferAttribute(parts, 1));
}

const PART_KEYS = ['coat', 'scarf', 'mitts', 'boots'];
export function makeLookUniforms(style = 'girl') {
  const u = { uHair: { value: new THREE.Color(colorOf('hair', 'black')) } };
  PART_KEYS.forEach((k, i) => {
    u[`uCol${i + 1}`] = { value: new THREE.Color() };
    u[`uOn${i + 1}`] = { value: 0 };
    u[`uRef${i + 1}`] = { value: new THREE.Color(PART_REFS[style][k]) };
  });
  return u;
}
export function applyLookUniforms(u, look) {
  u.uHair.value.set(colorOf('hair', look.hair));
  PART_KEYS.forEach((k, i) => {
    const id = look[k];
    u[`uOn${i + 1}`].value = id === 'drawn' ? 0 : 1;
    if (id !== 'drawn') u[`uCol${i + 1}`].value.set(colorOf(k, id));
  });
}

// onBeforeCompile for the character material (and friends' copies)
export function lookShader(u) {
  return (shader) => {
    Object.assign(shader.uniforms, u);
    shader.vertexShader =
      'attribute float aPart;\nflat varying float vPart;\nvarying float vModelY;\nvarying vec3 vModelPos;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vModelY = position.y;\n vModelPos = position;\n vPart = aPart;');
    const decl = ['uniform vec3 uHair;'];
    for (let i = 1; i <= 4; i++) decl.push(`uniform vec3 uCol${i};`, `uniform vec3 uRef${i};`, `uniform float uOn${i};`);
    shader.fragmentShader =
      'flat varying float vPart;\nvarying float vModelY;\nvarying vec3 vModelPos;\n' +
      decl.join('\n') +
      `
      vec3 rgb2hsvL(vec3 c) {
        float mx = max(c.r, max(c.g, c.b));
        float mn = min(c.r, min(c.g, c.b));
        float d = mx - mn;
        float h = 0.0;
        if (d > 1e-5) {
          if (mx == c.r) h = mod((c.g - c.b) / d, 6.0);
          else if (mx == c.g) h = (c.b - c.r) / d + 2.0;
          else h = (c.r - c.g) / d + 4.0;
        }
        return vec3(h * 60.0, mx > 0.0 ? d / mx : 0.0, mx);
      }
      float hsvDistL(vec3 a, vec3 b) {
        float dh = abs(a.x - b.x);
        if (dh > 180.0) dh = 360.0 - dh;
        float s = min(a.y, b.y);
        return length(vec3(dh / 10.0 * min(1.0, s * 3.0), (a.y - b.y) / 0.22, (a.z - b.z) / 0.3));
      }
      ` +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
      float hairMask = 0.0;
      float partMask = 0.0;
      {
        vec3 sc = pow(max(diffuseColor.rgb, vec3(0.0)), vec3(1.0 / 2.2));
        float mx = max(sc.r, max(sc.g, sc.b));
        float mn = min(sc.r, min(sc.g, sc.b));
        float sat = mx > 0.001 ? (mx - mn) / mx : 0.0;
        float lum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
        float clothes = step(0.5, vPart);
        // hair: the brown texels above the shoulders (not clothes, not the eyes)
        float brown = step(sc.g, sc.r + 0.02) * step(sc.b, sc.g + 0.02);
        brown *= smoothstep(0.12, 0.22, sat) * (1.0 - smoothstep(0.72, 0.8, sat));
        brown *= 1.0 - smoothstep(0.6, 0.7, mx);
        float above = smoothstep(0.7, 0.76, vModelY) * (1.0 - clothes);
        float eyes = step(0.3, vModelPos.z) * step(1.2, vModelY) * (1.0 - step(1.48, vModelY)) * (1.0 - step(0.34, abs(vModelPos.x)));
        hairMask = brown * above * (1.0 - eyes);
        float ink = (1.0 - smoothstep(0.1, 0.18, mx)) * above;
        vec3 hairCol = uHair * (0.55 + 2.6 * lum) + vec3(0.2, 0.2, 0.26) * lum * 0.5;
        diffuseColor.rgb = mix(diffuseColor.rgb, hairCol, hairMask);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012, 0.011, 0.016) + vec3(0.2, 0.2, 0.26) * lum, ink * (1.0 - hairMask));
        hairMask = max(hairMask, ink);
        // where the scarf meets the coat, decide pixel by pixel which one this is, by how
        // close the painted colour is to each (the per-vertex tag is too coarse there)
        float part = vPart;
        bool scarfZone = vModelY > 0.84 || (vModelY > 0.55 && abs(vModelPos.x) < 0.2 && vModelPos.z > 0.3);
        if ((part > 0.5 && part < 2.5) && scarfZone) {
          vec3 h = rgb2hsvL(sc);
          float dCoat = hsvDistL(h, rgb2hsvL(pow(uRef1, vec3(1.0 / 2.2))));
          float dScarf = hsvDistL(h, rgb2hsvL(pow(uRef2, vec3(1.0 / 2.2))));
          part = dScarf < dCoat ? 2.0 : 1.0;
        }
        // clothes: swap the part's drawn colour for the chosen one, keeping the shading
        vec3 col = uCol1; vec3 ref = uRef1; float on = uOn1;
        if (part > 1.5) { col = uCol2; ref = uRef2; on = uOn2; }
        if (part > 2.5) { col = uCol3; ref = uRef3; on = uOn3; }
        if (part > 3.5) { col = uCol4; ref = uRef4; on = uOn4; }
        float refLum = max(dot(ref, vec3(0.299, 0.587, 0.114)), 0.01);
        vec3 recol = col * clamp(lum / refLum, 0.0, 1.6);
        partMask = clothes * on;
        diffuseColor.rgb = mix(diffuseColor.rgb, recol, partMask);
      }`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
      totalEmissiveRadiance = mix(totalEmissiveRadiance, emissive * diffuseColor.rgb, partMask);
      totalEmissiveRadiance = mix(totalEmissiveRadiance, emissive * diffuseColor.rgb * 0.25, hairMask);`,
        )
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.42, hairMask);');
  };
}

// ---------- accessories (in the model's own units; her head spans y 0.9-1.9) ----------
const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, ...extra });
const white = () => mat(0xf6f2ea, { roughness: 0.95 });

// hats are built in model space, then tilted around the middle of the head
const HEAD_C = new THREE.Vector3(0, 1.45, 0.05);
function tilted(g, rx = 0, rz = 0) {
  const pivot = new THREE.Group();
  pivot.position.copy(HEAD_C);
  g.position.sub(HEAD_C);
  pivot.add(g);
  pivot.rotation.set(rx, 0, rz);
  return pivot;
}
// a snug knitted cap that covers the crown and wraps round at the forehead
function cap(material, cuffMaterial) {
  const g = new THREE.Group();
  // sits on the crown: the cuff rings the head just above the fringe
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.52, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.5), material);
  dome.scale.set(1, 0.78, 1);
  dome.position.set(0, 1.6, 0.05);
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.525, 0.535, 0.17, 32, 1, true), cuffMaterial);
  cuff.position.set(0, 1.6, 0.05);
  const lip = new THREE.Mesh(new THREE.TorusGeometry(0.535, 0.03, 8, 32), cuffMaterial);
  lip.rotation.x = Math.PI / 2;
  lip.position.set(0, 1.52, 0.05);
  g.add(dome, cuff, lip);
  return g;
}
function beanie(color) {
  const knit = mat(color, { roughness: 0.95, side: THREE.DoubleSide });
  const g = cap(knit, knit);
  const pom = new THREE.Mesh(new THREE.IcosahedronGeometry(0.15, 2), white());
  pom.position.set(0, 2.06, 0.05);
  g.add(pom);
  // tipped back a little, so the front shows her fringe
  return tilted(g, -0.16);
}
// a tube that narrows from r0 to r1 along a curve: the droopy tip of a Santa hat
function taperedTube(curve, r0, r1, segs = 24, radial = 18) {
  const pts = curve.getSpacedPoints(segs);
  const frames = curve.computeFrenetFrames(segs, false);
  const positions = [];
  const index = [];
  for (let i = 0; i <= segs; i++) {
    const r = r0 + (r1 - r0) * Math.pow(i / segs, 0.85);
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      const n = frames.normals[i].clone().multiplyScalar(Math.cos(a)).add(frames.binormals[i].clone().multiplyScalar(Math.sin(a)));
      positions.push(pts[i].x + n.x * r, pts[i].y + n.y * r, pts[i].z + n.z * r);
    }
  }
  for (let i = 0; i < segs; i++)
    for (let j = 0; j < radial; j++) {
      const a = i * (radial + 1) + j;
      const b = a + radial + 1;
      index.push(a, b, a + 1, b, b + 1, a + 1);
    }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}
function santaHat() {
  const red = mat(0xc8303a, { side: THREE.DoubleSide });
  const fur = white();
  fur.side = THREE.DoubleSide;
  const g = cap(red, fur);
  // the tip rises off the crown, then flops over to one side
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 1.8, 0.04),
    new THREE.Vector3(0.03, 2.12, 0.0),
    new THREE.Vector3(0.24, 2.34, -0.08),
    new THREE.Vector3(0.52, 2.26, -0.14),
    new THREE.Vector3(0.68, 2.04, -0.16),
  ]);
  const tip = new THREE.Mesh(taperedTube(curve, 0.4, 0.05), red);
  const pom = new THREE.Mesh(new THREE.IcosahedronGeometry(0.13, 2), white());
  pom.position.set(0.69, 1.96, -0.16);
  g.add(tip, pom);
  // A miniature hat perched on her anatomical left (+X), rather than a cap
  // pulled over the hair. Pivot at the fur rim so the tilt stays seated on top.
  const perched = new THREE.Group();
  g.position.set(0, -1.52, -0.05);
  perched.add(g);
  perched.scale.setScalar(0.48);
  perched.position.set(0.28, 1.9, 0.05);
  perched.rotation.set(-0.1, 0, -0.22);
  return perched;
}
function topHat(color) {
  const g = new THREE.Group();
  const felt = mat(0x1c1a22, { roughness: 0.6 });
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.31, 0.55, 28), felt);
  crown.position.set(0, 2.12, 0.05);
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.04, 32), felt);
  brim.position.set(0, 1.86, 0.05);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.335, 0.33, 0.1, 28, 1, true), mat(color));
  band.position.set(0, 1.93, 0.05);
  const holly = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), mat(0xd0202e));
  holly.position.set(0.2, 1.95, 0.32);
  g.add(crown, brim, band, holly);
  return tilted(g, 0, 0);
}
function earmuffs(color) {
  const g = new THREE.Group();
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.035, 8, 28, Math.PI), mat(0xd9d4cc, { metalness: 0.3, roughness: 0.4 }));
  band.position.set(0, 1.38, 0.02);
  const fluff = mat(color, { roughness: 1 });
  for (const s of [-1, 1]) {
    const muff = new THREE.Mesh(new THREE.IcosahedronGeometry(0.17, 2), fluff);
    muff.scale.set(0.65, 1, 1);
    muff.position.set(s * 0.56, 1.36, 0.02);
    g.add(muff);
  }
  g.add(band);
  return g;
}
function antlers() {
  const g = new THREE.Group();
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.53, 0.03, 8, 28, Math.PI), mat(0x3a2a20));
  band.position.set(0, 1.4, 0);
  g.add(band);
  const horn = mat(0x8a5a32);
  for (const s of [-1, 1]) {
    const a = new THREE.Group();
    const main = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.42, 6), horn);
    main.position.y = 0.21;
    const t1 = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.035, 0.2, 6), horn);
    t1.position.set(s * 0.07, 0.22, 0);
    t1.rotation.z = -s * 0.9;
    const t2 = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.16, 6), horn);
    t2.position.set(-s * 0.05, 0.36, 0);
    t2.rotation.z = s * 0.7;
    a.add(main, t1, t2);
    a.position.set(s * 0.28, 1.82, 0);
    a.rotation.z = -s * 0.35;
    g.add(a);
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.2, 8), mat(0x8a5a32));
    ear.position.set(s * 0.45, 1.78, 0);
    ear.rotation.z = -s * 1.0;
    g.add(ear);
  }
  return g;
}
function bow(color) {
  const g = new THREE.Group();
  const satin = mat(color, { roughness: 0.4 });
  for (const s of [-1, 1]) {
    const loop = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.26, 12), satin);
    loop.rotation.z = s * Math.PI / 2;
    loop.scale.set(1, 1, 0.5);
    loop.position.x = s * 0.13;
    g.add(loop);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.18, 0.025), satin);
    tail.position.set(s * 0.05, -0.12, 0);
    tail.rotation.z = s * 0.35;
    g.add(tail);
  }
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), satin);
  g.add(knot);
  g.position.set(0.32, 1.78, 0.18);
  g.rotation.set(-0.2, 0.5, -0.55);
  return g;
}
function glasses() {
  const g = new THREE.Group();
  const frame = mat(0x2a1f1a, { roughness: 0.4 });
  for (const s of [-1, 1]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.014, 6, 20), frame);
    rim.position.set(s * 0.2, 1.33, 0.5);
    rim.rotation.y = s * 0.18;
    g.add(rim);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.015, 0.42), frame);
    arm.position.set(s * 0.33, 1.35, 0.28);
    arm.rotation.y = -s * 0.25;
    g.add(arm);
  }
  // the bridge arcs from one rim's inner edge to the other's
  const bridge = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.013, 6, 14, Math.PI), frame);
  bridge.scale.set(1, 0.45, 1);
  bridge.position.set(0, 1.33, 0.515);
  g.add(bridge);
  return g;
}

// everything that sits on her head, ready to add to the head bone
export function buildAccessories(look) {
  const group = new THREE.Group();
  group.position.set(0, -0.7, -0.13); // head bone sits at (0, 0.7, 0.13) in model space
  const hatColor = colorOf('hatColor', look.hatColor);
  const hat = { beanie: () => beanie(hatColor), santa: santaHat, tophat: () => topHat(hatColor), earmuffs: () => earmuffs(hatColor), antlers }[look.hat];
  if (hat) {
    const h = hat();
    // Forrest's spiky hair needs a little more room under knitted hats
    if (look.style === 'boy' && (look.hat === 'beanie' || look.hat === 'santa')) {
      h.scale.setScalar(1.04);
      h.position.y += 0.06;
    }
    group.add(h);
  }
  if (look.hat === 'bow') group.add(bow(look.hatColor === 'cream' ? '#c8303a' : hatColor));
  if (look.extra === 'glasses') group.add(glasses());
  group.traverse((o) => {
    if (o.isMesh) o.castShadow = true;
  });
  return group;
}

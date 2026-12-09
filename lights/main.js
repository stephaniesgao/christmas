import * as THREE from 'three';
import { createKeepsakeCollection } from './keepsakes.js';
import { loadInventory, saveInventory } from './inventory-store.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { buildWorld, CABIN, getGlowTexture } from './world.js';
import { sfx, setMusic, getMusic, isMusicOn } from './audio.js';
import { createVillagers } from './villagers.js';
import { buildLodge, buildInterior, makeMug } from './lodge.js';
import { showIntro } from './intro.js';
import { createNet } from './net.js';
import { createSnowmen } from './snowmen.js';
import { createSanta } from './santa.js';
import { createCelebration } from './celebrate.js';
import { OPTIONS, DEFAULT_LOOK, cleanLook, makeLookUniforms, applyLookUniforms, lookShader, buildAccessories, tagParts } from './avatar.js';

// ---------- tuning ----------
const STRAND_SIZE = 8;
const STRANDS_PER_CABIN = 3;
const GROUND_BULBS = 42;
const REACH = 17;
const PALETTE = ['#ff4d63', '#ffcf4a', '#5ef0a6', '#5aaeff', '#f08cff', '#fff0c0', '#ff9a3c'];

// ---------- renderer / scene ----------
const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
// Keep the original crisp Retina rendering; apply DPR only once in each pass.
const maxRenderRatio = () => Math.min(window.devicePixelRatio || 1, 2);
let renderRatio = maxRenderRatio();
renderer.setPixelRatio(renderRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
// Refresh shadows once per frame, not again for the AO normal-buffer render.
renderer.shadowMap.autoUpdate = false;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.2, 1200);

// ---------- post-processing ----------
// Multisampled HDR targets (the composer otherwise drops the canvas's anti-aliasing),
// ambient occlusion for contact shadows, bloom for the lights, then a colour grade.
const rtSize = new THREE.Vector2();
renderer.getDrawingBufferSize(rtSize);
// a 24-bit depth buffer (the default renderbuffer is 16-bit), so footprints and skate
// marks a few centimetres above the snow don't sink into it
const composer = new EffectComposer(
  renderer,
  new THREE.WebGLRenderTarget(rtSize.x, rtSize.y, { samples: 4, type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(rtSize.x, rtSize.y, THREE.UnsignedIntType) }),
);
// With a supplied target the composer treats its dimensions as CSS pixels.
// Reset them before addPass() applies DPR, otherwise effect buffers get DPR twice.
composer.setSize(window.innerWidth, window.innerHeight);
const renderPass = new RenderPass(scene, camera);
composer.addPass(renderPass);
const gtao = new GTAOPass(scene, camera, rtSize.x, rtSize.y, undefined, {
  radius: 1.1,
  distanceExponent: 1.4,
  thickness: 1.6,
  scale: 1.1,
  samples: 12,
  distanceFallOff: 1,
  screenSpaceRadius: false,
});
gtao.blendIntensity = 0.85;
// glows, sprites and see-through things shouldn't cast ambient shadows
const baseOverride = gtao.overrideVisibility.bind(gtao);
gtao.overrideVisibility = function () {
  baseOverride();
  this.scene.traverse((o) => {
    if (o.isSprite || (o.material && !Array.isArray(o.material) && (o.material.transparent || o.material.isMeshBasicMaterial))) o.visible = false;
  });
};
composer.addPass(gtao);
// ink outlines, like a hand-inked animated film: edges come from jumps in depth and
// surface direction (reusing the depth/normal buffers the ambient occlusion renders)
const outline = new ShaderPass({
  uniforms: {
    tDiffuse: { value: null },
    tNormal: { value: null },
    tDepth: { value: null },
    uTexel: { value: new THREE.Vector2(1 / rtSize.x, 1 / rtSize.y) },
    uNear: { value: camera.near },
    uFar: { value: camera.far },
    uInk: { value: new THREE.Color(0x2a1a14) },
    uStrength: { value: 0.85 },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    #include <packing>
    uniform sampler2D tDiffuse; uniform sampler2D tNormal; uniform sampler2D tDepth;
    uniform vec2 uTexel; uniform float uNear; uniform float uFar; uniform vec3 uInk; uniform float uStrength;
    varying vec2 vUv;
    float viewZ(vec2 uv) { return -perspectiveDepthToViewZ(texture2D(tDepth, uv).x, uNear, uFar); }
    vec3 nrm(vec2 uv) { return texture2D(tNormal, uv).xyz * 2.0 - 1.0; }
    void main() {
      vec4 col = texture2D(tDiffuse, vUv);
      float z = viewZ(vUv);
      vec3 n = nrm(vUv);
      float dEdge = 0.0;
      float nEdge = 0.0;
      vec2 offs[4];
      offs[0] = vec2(uTexel.x, 0.0); offs[1] = vec2(-uTexel.x, 0.0); offs[2] = vec2(0.0, uTexel.y); offs[3] = vec2(0.0, -uTexel.y);
      for (int i = 0; i < 4; i++) {
        vec2 o = offs[i] * 1.4;
        float zn = viewZ(vUv + o);
        dEdge = max(dEdge, abs(z - zn) / max(z, 1.0));
        nEdge = max(nEdge, 1.0 - dot(n, nrm(vUv + o)));
      }
      float edge = max(smoothstep(0.035, 0.09, dEdge), smoothstep(0.32, 0.6, nEdge) * 0.7);
      // ink fades out into the distance, so far-off scenery stays soft and painterly
      edge *= 1.0 - smoothstep(55.0, 130.0, z);
      gl_FragColor = vec4(mix(col.rgb, col.rgb * uInk * 2.2, edge * uStrength), col.a);
    }`,
});
composer.addPass(outline);
const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.6, 0.5, 0.86);
composer.addPass(bloom);
composer.addPass(new OutputPass());
const grade = new ShaderPass({
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uVignette: { value: 0.38 },
    uRes: { value: new THREE.Vector2(rtSize.x, rtSize.y) },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uTime; uniform float uVignette; uniform vec2 uRes; varying vec2 vUv;
    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      c = mix(c, c * c * (3.0 - 2.0 * c), 0.22);                 // gentle S-curve
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      c = mix(vec3(l), c, 1.12);                                  // a touch more colour
      c += vec3(-0.015, 0.0, 0.03) * (1.0 - l) + vec3(0.03, 0.012, -0.02) * l; // cool shadows, warm highlights
      vec2 q = (vUv - 0.5) * vec2(uRes.x / uRes.y, 1.0);
      c *= mix(1.0 - uVignette, 1.0, smoothstep(1.05, 0.3, length(q)));
      float n = fract(sin(dot(vUv * uRes + uTime * 61.0, vec2(12.9898, 78.233))) * 43758.5453);
      c += (n - 0.5) * 0.022;                                     // fine film grain
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
    }`,
});
composer.addPass(grade);
// Full-resolution normals keep the hand-inked edges and contact shadows crisp.
function resizeDetailPass() {
  gtao.setSize(rtSize.x, rtSize.y);
  outline.uniforms.uTexel.value.set(1 / gtao.normalRenderTarget.width, 1 / gtao.normalRenderTarget.height);
}
resizeDetailPass();

const world = buildWorld(scene);
const { cabins, tree, colliders } = world;
const lodge = buildLodge(scene, world.lodgeSpot.position, world.lodgeSpot.rotY);
const interior = buildInterior(renderer);

// image-based lighting: a little blurred copy of the sky (plus warm village glows near
// the horizon) lights every surface, so materials pick up colour instead of looking flat
const pmrem = new THREE.PMREMGenerator(renderer);
const envScene = new THREE.Scene();
const envSkyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  uniforms: { uHorizon: { value: new THREE.Color() }, uTop: { value: new THREE.Color() }, uGround: { value: new THREE.Color(0x2a3050) } },
  vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform vec3 uHorizon; uniform vec3 uTop; uniform vec3 uGround; varying vec3 vP;
    void main(){ float h = vP.y; vec3 c = h > 0.0 ? mix(uHorizon, uTop, smoothstep(0.0, 0.7, h)) : mix(uHorizon, uGround, smoothstep(0.0, 0.3, -h)); gl_FragColor = vec4(c * 1.6, 1.0); }`,
});
envScene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), envSkyMat));
for (let i = 0; i < 6; i++) {
  const glow = new THREE.Mesh(new THREE.SphereGeometry(0.9, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 0.8, 0.35) }));
  const a = (i / 6) * Math.PI * 2;
  glow.position.set(Math.cos(a) * 8, 0.6, Math.sin(a) * 8);
  envScene.add(glow);
}
let envTarget = null;
let envK = -1;
function refreshEnvironment(k) {
  if (Math.abs(k - envK) < 0.06) return;
  envK = k;
  const { horizon, top } = world.skyColors();
  envSkyMat.uniforms.uHorizon.value.copy(horizon);
  envSkyMat.uniforms.uTop.value.copy(top);
  envSkyMat.uniforms.uGround.value.set(0x2a3050).lerp(new THREE.Color(0xb7b2c8), k);
  if (envTarget) envTarget.dispose();
  envTarget = pmrem.fromScene(envScene, 0.04);
  scene.environment = envTarget.texture;
}
refreshEnvironment(0);

// ---------- UI refs ----------
const $ = (id) => document.getElementById(id);
const ui = {
  title: $('title'),
  start: $('start'),
  hud: $('hud'),
  sockets: $('sockets'),
  hint: $('hint'),
  progress: $('progress-dots'),
  progressText: $('progress-text'),
  gifts: $('gift-tag'),
  giftsText: $('gift-text'),
  count: $('strand-count'),
  toast: $('toast'),
  music: $('music-toggle'),
  help: $('help'),
  helpToggle: $('help-toggle'),
  finale: $('finale'),
  finaleClose: $('finale-close'),
  finaleAgain: $('finale-again'),
  celebrateBanner: $('celebrate-banner'),
  loading: $('loading'),
  photoBtn: $('photo-toggle'),
  dressBtn: $('dress-toggle'),
  dress: $('dress'),
  dressBody: $('dress-body'),
  dressClose: $('dress-close'),
  dressDone: $('dress-done'),
  tray: $('ornament-tray'),
  togetherBtn: $('together-btn'),
  together: $('together'),
  togetherClose: $('together-close'),
  togetherName: $('together-name'),
  togetherStart: $('together-start'),
  togetherInvite: $('together-invite'),
  togetherCode: $('together-code'),
  togetherCopy: $('together-copy'),
  togetherJoinRow: $('together-join-row'),
  togetherJoinCode: $('together-join-code'),
  togetherJoin: $('together-join'),
  togetherStatus: $('together-status'),
  spotify: $('spotify'),
  spotifyClose: $('spotify-close'),
  fade: $('fade'),
  prompt: $('prompt'),
  promptText: $('prompt-text'),
  cocoa: $('cocoa'),
  cocoaBody: $('cocoa-body'),
  snap: $('snap'),
  photoDone: $('photo-done'),
  hideSteph: $('hide-steph'),
  flash: $('flash'),
};

// ---- HUD drawings ----
const SVGNS = 'http://www.w3.org/2000/svg';
function svgEl(tag, attrs, parent) {
  const el = document.createElementNS(SVGNS, tag);
  for (const k in attrs) el.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(el);
  return el;
}

// the strand bar: a real scalloped wire with C9 bulbs hanging from it
const strandBulbs = [];
{
  const W = 560;
  const gap = W / STRAND_SIZE;
  const svg = svgEl('svg', { viewBox: `0 -4 ${W} 70`, class: 'strand-svg', 'aria-hidden': 'true' }, ui.sockets);
  let d = 'M -6 8';
  for (let i = 0; i < STRAND_SIZE; i++) d += ` Q ${gap * i + gap / 2} 36 ${gap * (i + 1)} 8`;
  d += ` L ${W + 6} 6`;
  svgEl('path', { d, class: 'wire-shadow' }, svg);
  svgEl('path', { d, class: 'wire' }, svg);
  for (let i = 0; i < STRAND_SIZE; i++) {
    const tilt = ((i * 37) % 11) - 5;
    const g = svgEl('g', { class: 'bulb', transform: `translate(${gap * i + gap / 2} 21) rotate(${tilt})` }, svg);
    svgEl('path', { class: 'glass', d: 'M -8 9 C -12 19 -6 33 0 39 C 6 33 12 19 8 9 Z' }, g);
    svgEl('ellipse', { class: 'shine', cx: -3, cy: 18, rx: 1.8, ry: 5 }, g);
    svgEl('rect', { class: 'cap', x: -5.5, y: 0, width: 11, height: 10, rx: 2 }, g);
    svgEl('path', { class: 'cap-line', d: 'M -5.5 4 H 5.5 M -5.5 7 H 5.5' }, g);
    svgEl('path', { class: 'mark', d: 'M 9 12 l 1.6 3.4 3.4 1.6 -3.4 1.6 -1.6 3.4 -1.6 -3.4 -3.4 -1.6 3.4 -1.6 z' }, g);
    strandBulbs.push(g);
  }
}

// the ornament tray: one button per kind, drawn icon + count
const ORNAMENT_ICONS = {
  red: '<circle cx="12" cy="14" r="7.5" fill="#d62a3a" stroke="#7d1a20" stroke-width="1.5"/><rect x="10" y="4.5" width="4" height="3" rx="1" fill="#d9b24f"/><path d="M5 14h14" stroke="#fff6e0" stroke-width="1.4"/><circle cx="9.5" cy="11.5" r="1.6" fill="#fff" opacity=".6"/>',
  gold: '<circle cx="12" cy="14" r="7.5" fill="#f2c14e" stroke="#9c7a28" stroke-width="1.5"/><rect x="10" y="4.5" width="4" height="3" rx="1" fill="#d9b24f"/><path d="M5 14h14" stroke="#fff6e0" stroke-width="1.4"/><circle cx="9.5" cy="11.5" r="1.6" fill="#fff" opacity=".6"/>',
  blue: '<circle cx="12" cy="14" r="7.5" fill="#3d7be0" stroke="#1f4380" stroke-width="1.5"/><rect x="10" y="4.5" width="4" height="3" rx="1" fill="#d9b24f"/><path d="M5 14h14" stroke="#fff6e0" stroke-width="1.4"/><circle cx="9.5" cy="11.5" r="1.6" fill="#fff" opacity=".6"/>',
  cane: '<path d="M14 21V9a3.5 3.5 0 0 0-7 0" fill="none" stroke="#fbf6ef" stroke-width="3.6" stroke-linecap="round"/><path d="M14 21V9a3.5 3.5 0 0 0-7 0" fill="none" stroke="#d42a36" stroke-width="3.6" stroke-linecap="round" stroke-dasharray="2.2 2.6"/>',
  flake: '<g stroke="#e9f7ff" stroke-width="1.8" stroke-linecap="round"><path d="M12 4v16M5 8l14 8M19 8L5 16"/><path d="M10 6l2 2 2-2M10 18l2-2 2 2"/></g>',
};
const trayButtons = {};
Object.keys(ORNAMENT_ICONS).forEach((kind, i) => {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'tray-slot';
  btn.title = `${kind} (${i + 1})`;
  btn.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ORNAMENT_ICONS[kind]}</svg><span class="n">0</span><span class="key">${i + 1}</span>`;
  btn.addEventListener('click', () => selectOrnament(kind));
  ui.tray.appendChild(btn);
  trayButtons[kind] = btn;
});
// the tray folds away to a little tag on the edge of the screen, and back again
const trayToggle = document.createElement('button');
trayToggle.type = 'button';
trayToggle.className = 'tray-toggle';
trayToggle.setAttribute('aria-label', 'Hide ornaments');
trayToggle.textContent = '✕';
ui.tray.prepend(trayToggle);
trayToggle.addEventListener('click', () => {
  const folding = !ui.tray.classList.contains('folded');
  ui.tray.classList.toggle('folded', folding);
  trayToggle.textContent = folding ? 'Ornaments' : '✕';
  trayToggle.setAttribute('aria-label', folding ? 'Show ornaments' : 'Hide ornaments');
  if (folding && state.selectedOrnament) selectOrnament(state.selectedOrnament);
});
function updateOrnamentUI() {
  for (const kind in trayButtons) {
    const btn = trayButtons[kind];
    const n = state.ornaments[kind];
    btn.querySelector('.n').textContent = n;
    btn.classList.toggle('empty', n <= 0);
    btn.classList.toggle('selected', state.selectedOrnament === kind);
    btn.setAttribute('aria-pressed', String(state.selectedOrnament === kind));
  }
  updateGiftUI();
}

// little cabin sketches whose windows warm up as each cabin is decorated
cabins.forEach((c) => {
  const svg = svgEl('svg', { viewBox: '0 0 34 32', class: 'cabin-icon' }, ui.progress);
  svgEl('title', {}, svg).textContent = c.name;
  svgEl('path', { class: 'roof', d: 'M 2 15 L 17 3 L 32 15 Z' }, svg);
  svgEl('path', { class: 'roof-snow', d: 'M 4 13.5 L 17 3.2 L 30 13.5 L 27 13 L 17 6 L 7 13 Z' }, svg);
  svgEl('rect', { class: 'walls', x: 7, y: 14, width: 20, height: 15 }, svg);
  svgEl('rect', { class: 'door', x: 15, y: 20, width: 4.5, height: 9 }, svg);
  svgEl('rect', { class: 'win', x: 9.5, y: 18, width: 4, height: 4 }, svg);
  svgEl('rect', { class: 'win', x: 21, y: 18, width: 4, height: 4 }, svg);
  const lights = svgEl('g', { class: 'roof-lights' }, svg);
  ['#ff4d63', '#ffcf4a', '#5ef0a6', '#5aaeff', '#f08cff'].forEach((col, k) => {
    svgEl('circle', { cx: 6 + k * 5.5, cy: 15.5 + (k % 2), r: 1.4, fill: col }, lights);
  });
});

let toastTimer;
function toast(msg) {
  ui.toast.textContent = msg;
  ui.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ui.toast.classList.remove('show'), 2600);
}

// ---------- game state ----------
const state = {
  keepsakes: [],
  inside: false,
  cocoaActive: false,
  mug: null,
  ornaments: { red: 0, gold: 0, blue: 0, cane: 0, flake: 0 },
  selectedOrnament: null,
  types: [], // parallel to strand: null, 'glitter' or 'snow'
  timeK: 0,
  photo: false,
  snapRequested: false,
  playing: false,
  strand: [], // colors collected
  firstHook: null, // { cabin, hook }
  usedPairs: new Set(),
  finaleShown: false,
  fullWarned: false,
};

// Personal earned items survive reloads; placed village decorations stay separate.
Object.assign(state, loadInventory());
updateOrnamentUI();

// ---------- player ----------
const player = new THREE.Group();
// spawn on the plaza in a gap between a lamp post and a cabin, so nothing stands
// between her and the camera; she faces the camera with the big tree behind her
const SPAWN_ANGLE = Math.PI * 1.6;
const SPAWN_YAW = Math.atan2(Math.cos(SPAWN_ANGLE), Math.sin(SPAWN_ANGLE));
player.position.set(Math.cos(SPAWN_ANGLE) * 13, 0, Math.sin(SPAWN_ANGLE) * 13);
player.rotation.y = SPAWN_YAW;
scene.add(player);
const body = new THREE.Group();
player.add(body);

// ---- skeleton ----
// Steph's GLB is a single unrigged mesh. We give it a skeleton at load time: bones are
// placed from her measured proportions (model units, 1.9 tall, facing +z, her left at
// +x) and every vertex is skinned by region (feet, arms, head, torso) with soft blends
// at the joints. That lets the limbs be posed and animated like a normal rigged model.
let rig = null;
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function rigModel(mesh) {
  const geo = mesh.geometry;
  const pos = geo.attributes.position;
  const n = pos.count;
  const skinIndex = new Uint16Array(n * 4);
  const skinWeight = new Float32Array(n * 4);
  // bone order: 0 root, 1 hips, 2 chest, 3 head, 4 armL, 5 armR, 6 handL, 7 handR, 8 legL, 9 legR
  for (let i = 0; i < n; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const leg = 1 - smooth(0.2, 0.32, y);
    const arm = smooth(0.33, 0.38, Math.abs(x)) * smooth(0.27, 0.31, y) * (1 - smooth(0.58, 0.65, y));
    const head = smooth(0.66, 0.78, y);
    const torso = Math.max(0, 1 - leg - arm - head);
    const hipShare = 1 - smooth(0.32, 0.55, y);
    const left = x > 0;
    const limbBone = arm >= leg ? (left ? 4 : 5) : left ? 8 : 9;
    const w = [torso * hipShare, torso * (1 - hipShare), Math.max(arm, leg), head];
    const sum = w[0] + w[1] + w[2] + w[3] || 1;
    skinIndex.set([1, 2, limbBone, 3], i * 4);
    skinWeight.set([w[0] / sum, w[1] / sum, w[2] / sum, w[3] / sum], i * 4);
  }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndex, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeight, 4));

  const bone = (x, y, z) => {
    const b = new THREE.Bone();
    b.position.set(x, y, z);
    return b;
  };
  const root = bone(0, 0, 0);
  const hips = bone(0, 0.3, 0.15);
  const chest = bone(0, 0.2, 0); // (0, 0.5, 0.15)
  const head = bone(0, 0.2, -0.02); // neck at (0, 0.7, 0.13)
  const armL = bone(0.38, 0.12, -0.05); // shoulder at (±0.38, 0.62, 0.10)
  const armR = bone(-0.38, 0.12, -0.05);
  const handL = bone(0.025, -0.29, 0.01); // hand at (±0.405, 0.33, 0.11)
  const handR = bone(-0.03, -0.29, 0.01);
  const legL = bone(0.15, -0.02, 0); // hip joint at (±0.15, 0.28, 0.15)
  const legR = bone(-0.16, -0.02, 0);
  root.add(hips);
  hips.add(chest, legL, legR);
  chest.add(head, armL, armR);
  armL.add(handL);
  armR.add(handR);
  const bones = [root, hips, chest, head, armL, armR, handL, handR, legL, legR];
  ['root', 'hips', 'chest', 'head', 'armL', 'armR', 'handL', 'handR', 'legL', 'legR'].forEach((n, i) => (bones[i].name = `rig-${n}`));

  const skinned = new THREE.SkinnedMesh(geo, mesh.material);
  skinned.position.copy(mesh.position);
  skinned.quaternion.copy(mesh.quaternion);
  skinned.scale.copy(mesh.scale);
  skinned.castShadow = true;
  skinned.frustumCulled = false;
  skinned.add(root);
  mesh.parent.add(skinned);
  mesh.parent.remove(mesh);
  skinned.updateWorldMatrix(true, true);
  skinned.bind(new THREE.Skeleton(bones));
  return { root, hips, chest, head, armL, armR, handL, handR, legL, legR };
}

// throw pose: an underhand toss with the right arm, which stays in front of her
// (her arms are short, so an overhead throw would vanish behind her head)
const throwAnim = { t: 99 };
const RELEASE = 0.22;
function throwArmAngle(t) {
  if (t < RELEASE) return THREE.MathUtils.lerp(0, 1.0, smooth(0, RELEASE, t)); // swing back
  if (t < 0.4) return THREE.MathUtils.lerp(1.0, -1.7, smooth(RELEASE, 0.4, t)); // toss forward and up
  return THREE.MathUtils.lerp(-1.7, 0, smooth(0.4, 0.85, t)); // recover
}

function animateRig(dt, t) {
  if (!rig) return;
  const A = walkAmt;
  const sp = Math.hypot(vel.x, vel.z);
  runAmt += ((state.skating ? 0 : THREE.MathUtils.clamp((sp - 9) / 5, 0, 1)) - runAmt) * (1 - Math.exp(-dt * 6));
  const R = runAmt;
  const s = Math.sin(walkPhase);
  const breathe = Math.sin(t * 1.7);
  // legs: a longer stride when running, and the swinging foot lifts off the snow
  const stride = (0.5 + 0.28 * R) * A;
  rig.legL.rotation.x = -s * stride;
  rig.legR.rotation.x = s * stride;
  rig.legL.position.y = -0.02 + Math.max(0, s) * (0.035 + 0.03 * R) * A;
  rig.legR.position.y = -0.02 + Math.max(0, -s) * (0.035 + 0.03 * R) * A;
  rig.hips.rotation.z = s * 0.05 * A;
  rig.hips.rotation.y = -s * (0.08 + 0.05 * R) * A;
  rig.chest.rotation.y = s * (0.12 + 0.06 * R) * A;
  // lean into a run
  rig.chest.rotation.x = 0.05 * A + 0.14 * R + breathe * 0.015;
  // the head steadies itself against the bounce
  rig.head.rotation.y = -s * 0.06 * A + Math.sin(t * 0.5) * 0.06 * (1 - A);
  rig.head.rotation.z = Math.sin(t * 0.8) * 0.035 * (1 - A);
  rig.head.rotation.x = Math.abs(s) * 0.04 * A - 0.08 * R;
  // left arm holds the coil out in front, swinging a little
  rig.armL.rotation.x = -1.05 + s * (0.15 + 0.1 * R) * A + breathe * 0.02;
  rig.armL.rotation.z = 0.38;
  // right arm swings opposite the left leg (bigger when running), or throws
  throwAnim.t += dt;
  const throwing = throwAnim.t < 0.85;
  const swing = -s * (0.55 + 0.35 * R) * A - 0.12 * R + Math.sin(t * 1.3) * 0.04 * (1 - A);
  rig.armR.rotation.x = throwing ? throwArmAngle(throwAnim.t) : swing;
  rig.armR.rotation.z = throwing ? -0.45 * Math.sin(Math.min(1, throwAnim.t / 0.85) * Math.PI) : -0.12 - 0.08 * A;
  // carrying hot chocolate: hold it up in front, and lift it to sip
  const sip = !throwing && sipArmAngle();
  if (sip) {
    rig.armR.rotation.x = sip.x + s * 0.1 * A;
    rig.armR.rotation.z = sip.z;
  }
  if (throwing) rig.chest.rotation.y += (throwAnim.t < RELEASE ? -0.35 : 0.25) * Math.sin(Math.min(1, throwAnim.t / 0.85) * Math.PI);
  // skating: long sideways pushes, a gentle forward lean, free arm out for balance
  // (kept to a modest angle: her shoulder blends into her body and stretches if
  // the arm is raised too far)
  skateBlend += ((state.skating ? 1 : 0) - skateBlend) * (1 - Math.exp(-dt * 6));
  for (const sk of skates) sk.visible = skateBlend > 0.35;
  if (skateBlend > 0.01) {
    const k = skateBlend;
    const push = Math.sin(walkPhase);
    rig.legL.rotation.x *= 1 - k;
    rig.legR.rotation.x *= 1 - k;
    rig.legL.position.y = THREE.MathUtils.lerp(rig.legL.position.y, -0.02, k);
    rig.legR.position.y = THREE.MathUtils.lerp(rig.legR.position.y, -0.02, k);
    rig.legL.rotation.z = k * Math.max(0, push) * 0.4 * A;
    rig.legR.rotation.z = -k * Math.max(0, -push) * 0.4 * A;
    rig.hips.rotation.z = k * push * 0.07 * A;
    rig.chest.rotation.x += k * 0.16;
    if (!throwing && !sip) {
      rig.armR.rotation.x = THREE.MathUtils.lerp(rig.armR.rotation.x, -0.45 + push * 0.12, k);
      rig.armR.rotation.z = THREE.MathUtils.lerp(rig.armR.rotation.z, -0.55, k);
    }
  } else {
    rig.legL.rotation.z = 0;
    rig.legR.rotation.z = 0;
  }
}
let runAmt = 0;
let skateBlend = 0;

// ---- eyelashes ----
// Find her eyes by reading the face texture: dark texels on the front of the head.
// Then attach a few curled lash flicks at the outer top corner of each eye.
function addEyelashes(mesh, rig) {
  const img = mesh.material.map && mesh.material.map.image;
  if (!img) return;
  const cv = document.createElement('canvas');
  cv.width = img.width;
  cv.height = img.height;
  const g = cv.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0);
  const pixels = g.getImageData(0, 0, cv.width, cv.height).data;
  const pos = mesh.geometry.attributes.position;
  const uv = mesh.geometry.attributes.uv;
  const eyes = { L: [], R: [] };
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const x = pos.getX(i);
    // eyes sit around y 1.25-1.44 (brows are just above, the scarf far below)
    if (y < 1.24 || y > 1.44 || z < 0.3 || Math.abs(x) > 0.32 || Math.abs(x) < 0.08) continue;
    const px = Math.min(cv.width - 1, Math.max(0, Math.floor(uv.getX(i) * cv.width)));
    const py = Math.min(cv.height - 1, Math.max(0, Math.floor(uv.getY(i) * cv.height)));
    const o = (py * cv.width + px) * 4;
    const lum = (pixels[o] * 0.299 + pixels[o + 1] * 0.587 + pixels[o + 2] * 0.114) / 255;
    if (lum < 0.24) eyes[x > 0 ? 'L' : 'R'].push([x, y, z]);
  }
  const lashMat = new THREE.MeshStandardMaterial({ color: 0x0a090c, roughness: 0.5 });
  const group = new THREE.Group();
  group.position.set(0, -0.7, -0.13); // head bone sits at (0, 0.7, 0.13) in model space
  // measure each eye, then average the two so the lashes come out as mirror images
  const fits = {};
  for (const side of ['L', 'R']) {
    const pts = eyes[side];
    if (pts.length < 8) continue;
    // the eye's extent: ignore stray dark texels with a trimmed range
    const xs = pts.map((p) => p[0]).sort((a, b) => a - b);
    const ys = pts.map((p) => p[1]).sort((a, b) => a - b);
    const trim = (arr, q) => arr[Math.floor(q * (arr.length - 1))];
    const minX = trim(xs, 0.05);
    const maxX = trim(xs, 0.95);
    const topY = trim(ys, 0.95);
    const cyS = (trim(ys, 0.05) + topY) / 2;
    const halfWS = (maxX - minX) / 2;
    fits[side] = { ax: Math.abs((minX + maxX) / 2), cy: cyS, halfW: halfWS, halfH: topY - cyS || halfWS, zMax: Math.max(...pts.map((p) => p[2])) };
  }
  const both = fits.L && fits.R;
  const avg = both ? Object.fromEntries(Object.keys(fits.L).map((k) => [k, (fits.L[k] + fits.R[k]) / 2])) : fits.L || fits.R;
  for (const side of ['L', 'R']) {
    if (!avg) break;
    const sx = side === 'L' ? 1 : -1; // outward along x
    const cx = sx * avg.ax;
    const { cy, halfW, halfH, zMax } = avg;
    // five lashes fanned round the outer top of the eye, longest at the corner: each
    // grows out of the lid line and lifts into a soft upward flick at the tip
    [0.3, 0.45, 0.6, 0.74, 0.88].forEach((a, k) => {
      const ang = (0.5 - a * 0.5) * Math.PI; // from near the top of the eye toward its outer corner
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const bx = cx + sx * ca * halfW * 1.0;
      const by = cy + sa * halfH * 1.0;
      const nx = sx * ca; // outward from the eye
      const ny = sa;
      const len = 0.02 + k * 0.006;
      const z = zMax + 0.006;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(bx, by, z),
        new THREE.Vector3(bx + nx * len * 0.5, by + ny * len * 0.45, z + 0.01),
        new THREE.Vector3(bx + nx * len * 0.95, by + ny * len * 0.75 + len * 0.3, z + 0.014),
      ]);
      group.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 8, 0.0055 - k * 0.0004, 4, false), lashMat));
    });
    // a soft lash line along the top of the eye
    const arc = new THREE.EllipseCurve(cx, cy, halfW * 1.02, halfH * 1.02, Math.PI * 0.15, Math.PI * 0.85, false);
    const arcPts = arc.getPoints(10).map((p) => new THREE.Vector3(p.x, p.y, zMax + 0.006));
    group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(arcPts), 12, 0.006, 4, false), lashMat));
  }
  group.name = 'lashes';
  rig.head.add(group);
  return group;
}

// ---- ice skates (shown while she's on the rink) ----
const skates = [];
function addSkates(rig) {
  const made = [];
  const blade = new THREE.MeshStandardMaterial({ color: 0xdfe6ee, metalness: 0.9, roughness: 0.2 });
  const sole = new THREE.MeshStandardMaterial({ color: 0x2a2530, roughness: 0.6 });
  for (const leg of [rig.legL, rig.legR]) {
    const g = new THREE.Group();
    g.position.set(0, -0.29, 0.02); // the bottom of her boot, relative to the hip joint
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.015, 0.34), sole);
    for (const z of [-0.11, 0.11]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.045, 0.03), blade);
      post.position.set(0, -0.03, z);
      g.add(post);
    }
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.02, 0.42), blade);
    b.position.set(0, -0.06, 0.01);
    // the curled toe pick
    const toe = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.008, 4, 8, Math.PI), blade);
    toe.rotation.y = Math.PI / 2;
    toe.position.set(0, -0.035, 0.22);
    g.add(plate, b, toe);
    g.visible = false;
    leg.add(g);
    made.push(g);
  }
  return made;
}

function throwHandPosition() {
  if (rig) return rig.handR.getWorldPosition(new THREE.Vector3());
  return player.localToWorld(new THREE.Vector3(-0.7, 1.4, 0.4));
}

// simple stand-in shown while the model loads
const placeholder = new THREE.Group();
{
  const coat = new THREE.Mesh(new THREE.CapsuleGeometry(0.55, 1.3, 8, 16), new THREE.MeshStandardMaterial({ color: 0xd07c30, roughness: 0.6 }));
  coat.position.y = 1.2;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 12), new THREE.MeshStandardMaterial({ color: 0xffe3cf }));
  head.position.y = 2.5;
  coat.castShadow = head.castShadow = true;
  placeholder.add(coat, head);
}
body.add(placeholder);

// Steph is the girl look; Forrest (the boy look) loads the first time someone picks him.
// Both models are unrigged, the same size and layout, so they share the runtime rig.
const characters = {}; // style -> { model, rig, mesh, lashes, skates, scale }
const CHARACTER_FILES = { girl: 'steph.glb', boy: 'forrest.glb' };
const characterLoads = {};
function loadCharacter(style) {
  if (!characterLoads[style]) {
    characterLoads[style] = new Promise((resolve, reject) => {
      new GLTFLoader().load(
        `../src/client/assets/character/${CHARACTER_FILES[style]}`,
        (gltf) => resolve(prepareCharacter(gltf.scene, style)),
        undefined,
        reject,
      );
    });
  }
  return characterLoads[style];
}
function prepareCharacter(model, style) {
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const scale = 3.1 / size.y;
  model.scale.setScalar(scale);
  model.position.y = -box.min.y * scale;
  let mesh = null;
  model.traverse((o) => {
    if (!o.isMesh) return;
    mesh = o;
    const mat = o.material;
    // The GLB is authored fully metallic, which renders black without reflections.
    // Make it a soft, matte, slightly self-lit cartoon material instead.
    mat.metalness = 0;
    mat.metalnessMap = null;
    mat.roughness = 0.85;
    mat.emissive = new THREE.Color(0xffffff);
    mat.emissiveMap = mat.map;
    mat.emissiveIntensity = 0.45;
    tagParts(o, style);
    const u = { ...lookU, ...refUniforms(style) };
    mat.onBeforeCompile = lookShader(u);
    mat.customProgramCacheKey = () => 'character-look';
    mat.needsUpdate = true;
  });
  const r = rigModel(mesh);
  const c = { style, model, rig: r, mesh, scale, lashes: style === 'girl' ? addEyelashes(mesh, r) : null, skates: addSkates(r) };
  characters[style] = c;
  return c;
}
// each model keeps its own drawn colours to recolour from
function refUniforms(style) {
  const ref = makeLookUniforms(style);
  return { uRef1: ref.uRef1, uRef2: ref.uRef2, uRef3: ref.uRef3, uRef4: ref.uRef4 };
}
function wearCharacter(c) {
  if (stephModel === c.model) return;
  if (stephModel) body.remove(stephModel);
  else body.remove(placeholder);
  if (accessories) accessories.parent?.remove(accessories);
  rig = c.rig;
  stephScale = c.scale;
  stephMat = c.mesh.material;
  lashes = c.lashes;
  skates.length = 0;
  skates.push(...c.skates);
  // the coil goes into the left hand
  rig.handL.add(coil);
  coil.position.set(0, 0, 0);
  coil.scale.setScalar(1 / c.scale);
  body.add(c.model);
  stephModel = c.model;
  refreshAccessories();
}
// warm lantern glow that follows the player so she's visible at night
let stephMat = null;
// Her texture paints the hair brown. On her head (model y above the neck), brownish
// texels (red > green > blue, mid saturation, not bright like skin or orange like the
// scarf) are swapped for glossy black, keeping the texture's shading.
let stephScale = 1;
let stephModel = null;

// ---------- dress up ----------
// every visit starts in the default look
let look = { ...DEFAULT_LOOK };
const lookU = makeLookUniforms();
applyLookUniforms(lookU, look);
let lashes = null;
let accessories = null;
function refreshAccessories() {
  if (!rig) return;
  if (accessories) rig.head.remove(accessories);
  accessories = buildAccessories(look);
  accessories.name = 'accessories';
  rig.head.add(accessories);
  if (lashes) lashes.visible = look.style !== 'boy';
}
loadCharacter(look.style)
  .then((c) => {
    wearCharacter(c);
    ui.loading.classList.add('hidden');
  })
  .catch(() => ui.loading.classList.add('hidden'));

function setLook(key, id) {
  look = cleanLook({ ...look, [key]: id });
  applyLookUniforms(lookU, look);
  if (key === 'style') loadCharacter(look.style).then((c) => look.style === c.style && wearCharacter(c));
  refreshAccessories();
  updateDressUI();
  sendMyState(1);
}
const lantern = new THREE.PointLight(0xffd6a0, 5, 16, 1.4);
lantern.position.set(0, 2.2, 2.6); // out in front at chest height: no hot spot on her hair
player.add(lantern);

const move = { f: 0, b: 0, l: 0, r: 0, sprint: false };
const vel = new THREE.Vector3();
let vy = 0;
let walkPhase = 0;
let walkAmt = 0;

// ---------- camera ----------
const orbit = { yaw: SPAWN_YAW, pitch: 0.42, dist: 15 };
const camTarget = new THREE.Vector3();

// is this point inside a tree's branches or a cabin? Cabins use their real shape (walls,
// overhanging roof, chimney) so the camera never ends up inside one.
const camProbe = new THREE.Vector3();
const camLocal = new THREE.Vector3();
const ROOF_HALF = CABIN.W / 2 + CABIN.OVER;
function insideCabin(cab, p, pad) {
  camLocal.copy(p);
  cab.group.worldToLocal(camLocal);
  const ax = Math.abs(camLocal.x);
  const az = Math.abs(camLocal.z);
  const y = camLocal.y;
  // log walls (plus the door step and awning out front)
  if (ax < CABIN.W / 2 + 0.45 + pad && az < CABIN.D / 2 + 0.45 + pad && y < CABIN.H + 0.2) return true;
  // the roof slab and its snow, leaving the open space under the eaves free
  if (ax < ROOF_HALF + pad && az < CABIN.D / 2 + CABIN.OVER + pad) {
    const roofLine = CABIN.H + CABIN.RISE * (1 - Math.min(ax, ROOF_HALF) / ROOF_HALF);
    if (y > roofLine - 0.45 - pad && y < roofLine + 0.95 + pad) return true;
    if (ax < CABIN.W / 2 + 0.45 + pad && y < roofLine) return true; // attic
  }
  // chimney
  return Math.abs(camLocal.x - CABIN.W / 4) < 1 + pad && Math.abs(camLocal.z + CABIN.D / 4) < 1 + pad && y < CABIN.H + CABIN.RISE + 2.4;
}
function cameraBlocked(p, from) {
  for (const c of colliders) {
    // stop at a tree's dense core; brushing through the outer needles is fine and
    // keeps the camera from getting squeezed against Steph in the woods
    const r = c.br * 0.65 + 0.3;
    if (p.y < c.top && Math.hypot(p.x - c.x, p.z - c.z) < r && Math.hypot(from.x - c.x, from.z - c.z) >= r) return true;
  }
  for (const cab of cabins) if (insideCabin(cab, p, 0.15)) return true;
  if (lodge.solid(p, 0.15) && p.y < 13) return true;
  return false;
}

let camDist = orbit.dist;
const cocoaCam = new THREE.Vector3();
const cocoaLook = new THREE.Vector3();
let santaShotBlend = 0;
const santaShotPosition = new THREE.Vector3();
const santaShotTarget = new THREE.Vector3();
function updateCamera(dt) {
  if (!state.playing || state.inside || state.photo || state.dressing ||
      state.cocoaActive || state.fading || state.celebrating) santaShotBlend = 0;
  if (state.celebrating) {
    celebration.flightPose(camera, clock.elapsedTime);
    return;
  }
  // making hot chocolate: a close look at the counter
  if (state.cocoaActive) {
    // aim a little to the right so the stove and mug sit left of the recipe card
    if (COCOA_STEPS[cocoa.step] === 'stir') {
      // bird's-eye over the pot, nudged so the pot sits left of the recipe card
      const top = interior.cocoa.potTop();
      cocoaCam.copy(top).add(new THREE.Vector3(0.55, 2.4, 0.02));
      camera.position.lerp(cocoaCam, 1 - Math.exp(-dt * 5));
      camera.up.set(0, 0, -1);
      camera.lookAt(cocoaLook.copy(top).add(new THREE.Vector3(0.55, 0, 0)));
      camera.up.set(0, 1, 0);
      return;
    }
    const stepName = COCOA_STEPS[cocoa.step];
    if (stepName === 'pour' || stepName === 'toppings') {
      // close on the mug, nudged so it sits left of the recipe card; a touch wider
      // while pouring so the pot tipping in is in the shot too
      const mugAt = interior.cocoa.mug.group.getWorldPosition(new THREE.Vector3());
      if (stepName === 'pour') {
        // frame the mug and the pot tipping into it, both left of the recipe card
        const focus = mugAt.clone().lerp(interior.cocoa.potTop(), 0.5);
        cocoaCam.copy(focus).add(new THREE.Vector3(0.75, 1.35, 2.75));
        camera.position.lerp(cocoaCam, 1 - Math.exp(-dt * 5));
        camera.lookAt(cocoaLook.copy(focus).add(new THREE.Vector3(0.62, -0.05, 0)));
      } else {
        // toppings: look down into the mug so you can see what lands on the cocoa
        cocoaCam.copy(mugAt).add(new THREE.Vector3(0.55, 1.75, 1.35));
        camera.position.lerp(cocoaCam, 1 - Math.exp(-dt * 5));
        camera.lookAt(cocoaLook.copy(mugAt).add(new THREE.Vector3(0.6, 0.05, 0)));
      }
      return;
    }
    cocoaCam.copy(interior.stationLook).add(new THREE.Vector3(0.3, 1.7, 3.2));
    camera.position.lerp(cocoaCam, 1 - Math.exp(-dt * 4));
    camera.lookAt(cocoaLook.copy(interior.stationLook).add(new THREE.Vector3(2.1, -0.15, 0)));
    return;
  }
  const target = player.position.clone().add(new THREE.Vector3(0, 2.4, 0));
  camTarget.lerp(target, 1 - Math.exp(-dt * 10));
  if (orbit.zoomTarget !== undefined) orbit.dist += (orbit.zoomTarget - orbit.dist) * (1 - Math.exp(-dt * 9));
  const cp = Math.cos(orbit.pitch);
  const dir = new THREE.Vector3(Math.sin(orbit.yaw) * cp, Math.sin(orbit.pitch), Math.cos(orbit.yaw) * cp);
  // pull the camera in front of anything between it and Steph
  let allowed = orbit.dist;
  if (state.inside) {
    // indoors the room walls are the limit
    const b = interior.bounds;
    for (let i = 0; i <= 28; i++) {
      const d = 0.3 + ((orbit.dist - 0.3) * i) / 28;
      camProbe.copy(camTarget).addScaledVector(dir, d);
      if (camProbe.x < b.minX - 0.4 || camProbe.x > b.maxX + 0.4 || camProbe.z < b.minZ - 0.4 || camProbe.z > b.maxZ + 0.4 || camProbe.y > b.height - 0.4) {
        allowed = Math.max(0.3, d - 0.3);
        break;
      }
    }
  } else
  {
  const STEPS = 28;
  for (let i = 0; i <= STEPS; i++) {
    const d = 0.3 + ((orbit.dist - 0.3) * i) / STEPS;
    camProbe.copy(camTarget).addScaledVector(dir, d);
    if (cameraBlocked(camProbe, camTarget)) {
      allowed = Math.max(0.3, d - (orbit.dist - 0.3) / STEPS - 0.2);
      break;
    }
  }
  }
  // if the camera is squeezed right up against her, hide her rather than show the inside of her head
  body.visible = camDist > 1.6;
  camDist += (allowed - camDist) * (1 - Math.exp(-dt * (allowed < camDist ? 18 : 4)));
  camera.position.copy(camTarget).addScaledVector(dir, camDist);
  if (camera.position.y < 0.6) camera.position.y = 0.6;
  // Briefly frame the delivery, then return smoothly without changing her orbit.
  const canShowDelivery = state.playing && !state.inside && !state.photo &&
    !state.dressing && !state.fading && !state.celebrating;
  const shot = canShowDelivery ? santa.getDeliveryShot(camera.aspect) : null;
  if (shot) {
    santaShotPosition.copy(shot.position);
    santaShotTarget.copy(shot.target);
  }
  santaShotBlend += ((shot ? 1 : 0) - santaShotBlend) * (1 - Math.exp(-dt * 5));
  if (!canShowDelivery) santaShotBlend = 0;
  if (santaShotBlend > 0.001) {
    camera.position.lerp(santaShotPosition, santaShotBlend);
    cocoaLook.lerpVectors(camTarget, santaShotTarget, santaShotBlend);
    camera.lookAt(cocoaLook);
  } else camera.lookAt(camTarget);
}

// ---------- collisions ----------
const tmp = new THREE.Vector3();
function resolveCollisions(p, pr = 0.8) {
  if (state.inside) {
    interior.resolve(p);
    return;
  }
  lodge.resolve(p);
  for (const c of colliders) {
    const dx = p.x - c.x;
    const dz = p.z - c.z;
    const d = Math.hypot(dx, dz);
    const min = c.r + pr;
    if (d < min && d > 0.0001) {
      p.x = c.x + (dx / d) * min;
      p.z = c.z + (dz / d) * min;
    }
  }
  for (const cab of cabins) {
    tmp.copy(p);
    cab.group.worldToLocal(tmp);
    // a bit wider than the roof overhang so the camera's cabin check never contains her
    const hw = CABIN.W / 2 + CABIN.OVER + pr - 0.5;
    const hd = CABIN.D / 2 + CABIN.OVER + pr - 0.5;
    if (Math.abs(tmp.x) < hw && Math.abs(tmp.z) < hd) {
      const px = hw - Math.abs(tmp.x);
      const pz = hd - Math.abs(tmp.z);
      if (px < pz) tmp.x = Math.sign(tmp.x || 1) * hw;
      else tmp.z = Math.sign(tmp.z || 1) * hd;
      cab.group.localToWorld(tmp);
      p.x = tmp.x;
      p.z = tmp.z;
    }
  }
  const r = Math.hypot(p.x, p.z);
  if (r > world.worldRadius) {
    p.x *= world.worldRadius / r;
    p.z *= world.worldRadius / r;
  }
}

// Peers stay solid without changing their network-owned positions. Remove only
// inward velocity, so walking diagonally past someone slides instead of snagging.
function resolveFriendCollisions(p, previous, radius = 0.8) {
  let collided = false;
  for (const f of friends.values()) {
    const st = f.state;
    if (!st || !f.hasPosition || Boolean(st.inside) !== state.inside) continue;
    const other = f.group.position;
    if (Math.abs(p.y - other.y) >= 2.8) continue;
    let dx = p.x - other.x, dz = p.z - other.z;
    let distance = Math.hypot(dx, dz);
    const separation = radius + (st.angel ? 1.1 : 0.8);
    if (distance >= separation) continue;
    if (distance < 0.0001) {
      dx = previous.x - other.x;
      dz = previous.z - other.z;
      distance = Math.hypot(dx, dz);
      // Exact shared spawns separate in opposite directions on the two clients.
      if (distance < 0.0001) {
        dx = String(net.id || 'local') < String(f.id) ? -1 : 1;
        dz = 0;
        distance = 1;
      }
    }
    collided = true;
    const nx = dx / distance, nz = dz / distance;
    p.x = other.x + nx * separation;
    p.z = other.z + nz * separation;
    const inward = vel.x * nx + vel.z * nz;
    if (inward < 0) {
      vel.x -= inward * nx;
      vel.z -= inward * nz;
    }
  }
  return collided;
}
const previousPlayerPosition = new THREE.Vector3();

function updatePlayer(dt) {
  const fwd = new THREE.Vector3(-Math.sin(orbit.yaw), 0, -Math.cos(orbit.yaw));
  const right = new THREE.Vector3(Math.cos(orbit.yaw), 0, -Math.sin(orbit.yaw));
  const wish = new THREE.Vector3()
    .addScaledVector(fwd, move.f - move.b)
    .addScaledVector(right, move.r - move.l);
  const moving = wish.lengthSq() > 0 && state.playing && !state.photo && !state.cocoaActive && !state.fading && !state.angel && !state.dressing && !state.celebrating;
  const pond = world.pond;
  state.skating = !state.inside && pond.contains(player.position.x, player.position.z, 0.4);
  const speed = state.skating ? 12 : move.sprint ? 15 : 9;
  if (moving) wish.normalize().multiplyScalar(speed);
  else wish.set(0, 0, 0);
  // on ice she glides: speed builds slowly and carries on after you let go
  vel.lerp(wish, 1 - Math.exp(-dt * (state.skating ? 1.4 : 10)));
  if (state.skating && Math.hypot(vel.x, vel.z) > 5 && Math.random() < dt * 14) {
    burst(player.position.clone().add(new THREE.Vector3(0, 0.15, 0)), iceSpray, 2, 1.6);
  }
  previousPlayerPosition.copy(player.position);
  player.position.addScaledVector(vel, dt);

  resolveCollisions(player.position);
  if (state.playing && !state.fading) {
    // Recheck the scenery after a peer collision so a bump cannot push her into a wall.
    for (let pass = 0; pass < 3; pass++) {
      if (!resolveFriendCollisions(player.position, previousPlayerPosition)) break;
      resolveCollisions(player.position);
    }
  }
  if (!state.inside) snowmen.update(dt, player.position, moving, vel);

  // gravity, landing on the ground or the raised lodge porch
  const ground = state.inside ? 0 : Math.max(lodge.groundAt(player.position), world.drifts.heightAt(player.position.x, player.position.z));
  vy -= 30 * dt;
  player.position.y += vy * dt;
  state.onGround = player.position.y <= ground + 0.001;
  if (state.onGround) {
    player.position.y = ground;
    vy = 0;
  }

  const sp = Math.hypot(vel.x, vel.z);
  if (state.dressing) state.faceTarget = camera.position;
  // face the way she's walking, or turn toward the hook she's throwing at
  let targetRot = null;
  if (sp > 0.5) targetRot = Math.atan2(vel.x, vel.z);
  else if (state.faceTarget) targetRot = Math.atan2(state.faceTarget.x - player.position.x, state.faceTarget.z - player.position.z);
  if (targetRot !== null) {
    let dr = targetRot - player.rotation.y;
    dr = Math.atan2(Math.sin(dr), Math.cos(dr));
    player.rotation.y += dr * (1 - Math.exp(-dt * 12));
  }
  // walk cycle: bones are posed in animateRig; the whole body gets a little bounce
  const amtTarget = !state.onGround ? 0 : Math.min(sp / 9, 1);
  walkAmt += (amtTarget - walkAmt) * (1 - Math.exp(-dt * 10));
  walkPhase += dt * Math.max(sp, 0.001) * (state.skating ? 0.45 : 1.15);
  leaveTracks(sp, ground);
  if (walkAmt < 0.02) walkPhase += (Math.round(walkPhase / Math.PI) * Math.PI - walkPhase) * (1 - Math.exp(-dt * 8));
  body.position.y = Math.abs(Math.sin(walkPhase)) * (0.1 + runAmt * 0.12) * walkAmt + skateBlend * 0.11;
  body.rotation.x = 0.04 * walkAmt;
}

// where the wire leaves her hand (the top of the coil, where she grips it)
const iceSpray = new THREE.Color(0.85, 0.93, 1);

function handPosition() {
  return coil.localToWorld(new THREE.Vector3(0, 0, 0));
}

// ---------- bulbs on the ground ----------
const bulbGeo = new THREE.SphereGeometry(0.26, 14, 10);
bulbGeo.scale(1, 1.35, 1);
const capGeo = new THREE.CylinderGeometry(0.12, 0.14, 0.18, 8);
const capMat = new THREE.MeshStandardMaterial({ color: 0x3a6b4a, metalness: 0.4, roughness: 0.5 });
const groundBulbs = [];

// sparkly icons that float around special bulbs
function iconTexture(draw) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.translate(32, 32);
  draw(g);
  return new THREE.CanvasTexture(c);
}
const SPECIALS = {
  glitter: {
    color: '#ffd45e',
    label: 'glitter',
    tex: iconTexture((g) => {
      g.fillStyle = '#fff6c8';
      for (const [x, y, r] of [[0, 0, 18], [-17, -14, 7], [16, 15, 8], [18, -16, 5]]) {
        g.beginPath();
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          const rr = i % 2 ? r * 0.28 : r;
          g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
        }
        g.fill();
      }
    }),
  },
  snow: {
    color: '#bfe9ff',
    label: 'snowflake',
    tex: iconTexture((g) => {
      g.strokeStyle = '#f2fbff';
      g.lineWidth = 3.5;
      g.lineCap = 'round';
      for (let i = 0; i < 6; i++) {
        g.save();
        g.rotate((i / 6) * Math.PI * 2);
        g.beginPath();
        g.moveTo(0, 0);
        g.lineTo(0, -24);
        g.moveTo(0, -13);
        g.lineTo(-7, -19);
        g.moveTo(0, -13);
        g.lineTo(7, -19);
        g.stroke();
        g.restore();
      }
    }),
  },
};

function makeBulbMesh(colorHex, scale = 1, type = null) {
  const g = new THREE.Group();
  const color = new THREE.Color(colorHex);
  const mat = new THREE.MeshBasicMaterial({ color: color.clone().multiplyScalar(2.2) });
  const bulb = new THREE.Mesh(bulbGeo, mat);
  const cap = new THREE.Mesh(capGeo, capMat);
  cap.position.y = 0.38;
  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: getGlowTexture(), color, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  glow.scale.setScalar(1.6);
  g.add(bulb, cap, glow);
  let icon = null;
  if (type) {
    icon = new THREE.Sprite(new THREE.SpriteMaterial({ map: SPECIALS[type].tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.95 }));
    icon.scale.setScalar(1.3);
    g.add(icon);
  }
  g.scale.setScalar(scale);
  g.userData = { color, mat, glow, type, icon };
  return g;
}

function setBulbColor(b, hex) {
  b.userData.color.set(hex);
  b.userData.glow.material.color.set(hex);
}

// ---------- the coil of wire Steph carries ----------
// A bundle of wire loops hanging from her left hand, like a real coiled cord: every
// loop starts and ends at her grip, fanned out a little, and the bundle swings on a
// spring as she walks. Each collected bulb clips onto the next spot along the wire.
const wireMat = new THREE.MeshStandardMaterial({ color: 0x1f3a28, roughness: 0.55 });
const COIL_LOOPS = 4;
const LOOP_R = 0.34;
const coil = new THREE.Group(); // origin = her grip
coil.rotation.order = 'YXZ';
coil.position.set(0.75, 1.15, 0.55); // stand-in spot until her model (and hand bone) loads
body.add(coil);
const swingRig = new THREE.Group(); // the part that swings under the grip
coil.add(swingRig);

function loopFrame(li) {
  const fan = (li - (COIL_LOOPS - 1) / 2) * 0.26;
  return {
    fan,
    ry: LOOP_R * (1.12 + 0.05 * Math.sin(li * 2.1)), // gravity stretches loops a bit
    rz: LOOP_R * (0.95 + 0.06 * Math.cos(li * 1.7)),
    dx: (li - (COIL_LOOPS - 1) / 2) * 0.03,
  };
}
function coilPoint(u, target = new THREE.Vector3()) {
  const f = Math.min(u * COIL_LOOPS, COIL_LOOPS - 1e-6);
  const li = Math.floor(f);
  const a = (f - li) * Math.PI * 2;
  const L = loopFrame(li);
  // a loop hanging from the grip, in her side plane, then fanned around the vertical
  target.set(L.dx * Math.sin(a / 2), -L.ry * (1 - Math.cos(a)), L.rz * Math.sin(a));
  target.applyAxisAngle(new THREE.Vector3(0, 1, 0), L.fan);
  return target;
}
function loopCenter(u) {
  const li = Math.min(Math.floor(u * COIL_LOOPS), COIL_LOOPS - 1);
  const L = loopFrame(li);
  return new THREE.Vector3(0, -L.ry, 0);
}
const coilCurve = new THREE.CatmullRomCurve3(Array.from({ length: 161 }, (_, i) => coilPoint(i / 160)));
swingRig.add(new THREE.Mesh(new THREE.TubeGeometry(coilCurve, 220, 0.028, 5, false), wireMat));
// her fist around the grip: a short wrap of wire
const grip = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.035, 6, 12), wireMat);
grip.rotation.y = Math.PI / 2;
swingRig.add(grip);

const coilSlots = [];
for (let i = 0; i < STRAND_SIZE; i++) {
  const u = (i + 0.5) / STRAND_SIZE;
  const p = coilPoint(u);
  const out = p.clone().sub(loopCenter(u).applyAxisAngle(new THREE.Vector3(0, 1, 0), loopFrame(Math.floor(u * COIL_LOOPS)).fan)).normalize();
  const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), out.clone().negate());
  const socket = new THREE.Mesh(capGeo, capMat);
  socket.position.copy(p).addScaledVector(out, 0.04);
  socket.quaternion.copy(turn);
  socket.scale.setScalar(0.5);
  const bulb = makeBulbMesh('#ffffff', 0.0001);
  bulb.position.copy(p).addScaledVector(out, 0.15);
  bulb.quaternion.copy(turn);
  bulb.userData.glow.scale.setScalar(0.8);
  swingRig.add(socket, bulb);
  coilSlots.push({ bulb, pop: 1, shown: false });
}

// spring-driven swing of the hanging loops
const coilSwing = { x: 0, vx: 0, z: 0, vz: 0, lastYaw: 0 };
const tmpFwd = new THREE.Vector3();
function updateCoil(dt, t) {
  // keep the bundle hanging roughly straight down even as her arm moves
  if (rig) {
    coil.rotation.x = -rig.armL.rotation.x;
    coil.rotation.z = -rig.armL.rotation.z;
  }
  // it lags behind when she speeds up and sways when she turns or steps
  tmpFwd.set(Math.sin(player.rotation.y), 0, Math.cos(player.rotation.y));
  const fwdSpeed = vel.dot(tmpFwd);
  let yawRate = (player.rotation.y - coilSwing.lastYaw) / Math.max(dt, 1e-3);
  yawRate = Math.max(-6, Math.min(6, yawRate));
  coilSwing.lastYaw = player.rotation.y;
  const targetX = fwdSpeed * 0.035 + Math.sin(walkPhase * 2) * 0.06 * walkAmt;
  const targetZ = -yawRate * 0.05 + Math.sin(walkPhase) * 0.08 * walkAmt;
  coilSwing.vx += (-(coilSwing.x - targetX) * 45 - coilSwing.vx * 4.5) * dt;
  coilSwing.vz += (-(coilSwing.z - targetZ) * 45 - coilSwing.vz * 4.5) * dt;
  coilSwing.x += coilSwing.vx * dt;
  coilSwing.z += coilSwing.vz * dt;
  swingRig.rotation.set(coilSwing.x, 0, coilSwing.z);
  coilSlots.forEach((slot, i) => {
    const hex = state.strand[i];
    const show = Boolean(hex) && !live;
    if (show && !slot.shown) {
      setBulbColor(slot.bulb, hex);
      slot.pop = 0;
    }
    slot.shown = show;
    slot.pop = Math.min(1, slot.pop + dt * 4);
    const bounce = 1 + Math.sin(slot.pop * Math.PI) * 0.6;
    slot.bulb.scale.setScalar(show ? 0.45 * slot.pop * bounce : 0.0001);
    const ud = slot.bulb.userData;
    ud.mat.color.copy(ud.color).multiplyScalar((1.7 + 0.1 * Math.sin(t * 1.5 + i)) * night);
    ud.glow.material.opacity = 0.22 * night;
  });
}

function randomSpawn(near) {
  for (let tries = 0; tries < 60; tries++) {
    let x;
    let z;
    if (near && Math.random() < 0.6) {
      const a = Math.random() * Math.PI * 2;
      const d = 6 + Math.random() * 20;
      x = near.x + Math.cos(a) * d;
      z = near.z + Math.sin(a) * d;
    } else {
      const a = Math.random() * Math.PI * 2;
      const d = 9 + Math.random() * 58;
      x = Math.cos(a) * d;
      z = Math.sin(a) * d;
    }
    if (Math.hypot(x, z) > world.worldRadius - 4 || Math.hypot(x, z) < 9) continue;
    if (cabins.some((c) => Math.hypot(c.group.position.x - x, c.group.position.z - z) < 8.5)) continue;
    if (colliders.some((c) => Math.hypot(c.x - x, c.z - z) < c.r + 1)) continue;
    if (world.pond.contains(x, z) || Math.hypot(world.pond.center.x - x, world.pond.center.z - z) < world.pond.radius + 2) continue;
    return new THREE.Vector3(x, 0, z);
  }
  return new THREE.Vector3(0, 0, 12);
}

function rollType() {
  const r = Math.random();
  return r < 0.06 ? 'glitter' : r < 0.12 ? 'snow' : null;
}
function spawnGroundBulb(pos, colorHex, type = rollType(), fallFrom = 0) {
  const color = type ? SPECIALS[type].color : colorHex || PALETTE[Math.floor(Math.random() * PALETTE.length)];
  const mesh = makeBulbMesh(color, 1, type);
  mesh.position.copy(pos || randomSpawn(player.position));
  mesh.userData.hex = color;
  mesh.userData.fall = fallFrom; // height it's dropping from (bulbs shaken out of trees)
  mesh.userData.phase = Math.random() * 6.28;
  mesh.userData.baseY = 0.7;
  mesh.userData.spawn = 0;
  scene.add(mesh);
  groundBulbs.push(mesh);
  return mesh;
}
for (let i = 0; i < GROUND_BULBS; i++) spawnGroundBulb(randomSpawn(null));

function updateGroundBulbs(dt, t) {
  const full = state.strand.length >= STRAND_SIZE;
  for (let i = groundBulbs.length - 1; i >= 0; i--) {
    const b = groundBulbs[i];
    const ud = b.userData;
    ud.spawn = Math.min(1, ud.spawn + dt * 2);
    b.scale.setScalar(ud.spawn);
    b.rotation.y += dt;
    const dx = player.position.x - b.position.x;
    const dz = player.position.z - b.position.z;
    const d = Math.hypot(dx, dz);
    if (!full && state.playing && d < 4.5) {
      // magnet toward the player
      const pull = (1 - d / 4.5) * 16 * dt;
      b.position.x += (dx / d) * pull;
      b.position.z += (dz / d) * pull;
      if (d < 1.4) {
        collectBulb(b, i);
        continue;
      }
    } else if (full && d < 2 && !state.fullWarned && state.playing) {
      state.fullWarned = true;
      toast('Your strand is full. Hang it on a cabin!');
    }
    if (ud.fall > 0) {
      ud.fall = Math.max(0, ud.fall - dt * 9);
      b.position.y = ud.baseY + ud.fall;
    } else {
      b.position.y = ud.baseY + Math.sin(t * 2 + ud.phase) * 0.18;
    }
    ud.glow.material.opacity = (0.42 + Math.sin(t * 1.5 + ud.phase) * 0.05) * night;
    ud.mat.color.copy(ud.color).multiplyScalar(2.2 * night);
    if (ud.icon) {
      ud.icon.material.rotation = t * (ud.type === 'snow' ? 0.6 : -1.2);
      ud.icon.material.opacity = 0.7 + Math.sin(t * 4 + ud.phase) * 0.25;
      if (Math.random() < dt * 3) burst(b.position, ud.color, 1, 1.2);
    }
  }
}

function collectBulb(b, i) {
  scene.remove(b);
  groundBulbs.splice(i, 1);
  addToStrand(b.userData.hex, b.userData.type, b.userData.color);
  // keep the snow stocked
  setTimeout(() => spawnGroundBulb(), 900 + Math.random() * 1500);
}

function addToStrand(hex, type, color) {
  state.strand.push(hex);
  state.types.push(type || null);
  if (type) toast(type === 'glitter' ? 'A glitter bulb! This strand will sparkle.' : 'A snowflake bulb! The lights will chase along this strand.');
  sfx.pickup(state.strand.length - 1);
  burst(coilSlots[state.strand.length - 1].bulb.getWorldPosition(new THREE.Vector3()), color, 10, 2);
  updateStrandUI();
  if (state.strand.length === STRAND_SIZE) {
    toast('Strand full! Walk up to a cabin and click a glowing hook.');
    state.fullWarned = false;
  }
}

function dropBulb() {
  if (!state.strand.length || live) return;
  const hex = state.strand.pop();
  const type = state.types.pop();
  const fwd = new THREE.Vector3(Math.sin(player.rotation.y), 0, Math.cos(player.rotation.y));
  const pos = player.position.clone().addScaledVector(fwd, 5.5);
  pos.y = 0;
  spawnGroundBulb(pos, hex, type);
  updateStrandUI();
}

// ---------- bulbs frozen in the pond ----------
const iceBulbs = [];
function freezeBulb() {
  const { center, radius } = world.pond;
  for (let tries = 0; tries < 80; tries++) {
    const x = center.x + (Math.random() - 0.5) * radius * 2;
    const z = center.z + (Math.random() - 0.5) * radius * 2;
    if (!world.pond.contains(x, z, 1.5)) continue;
    const pos = new THREE.Vector3(x, -0.08, z);
    if (iceBulbs.some((b) => b.position.distanceTo(pos) < 2.5)) continue;
    const b = makeBulbMesh(SPECIALS.snow.color, 0.9, 'snow');
    b.position.copy(pos);
    b.rotation.set(Math.PI / 2 - 0.3, 0, Math.random() * 6.28); // lying in the ice
    b.userData.glow.material.opacity = 0.5;
    scene.add(b);
    iceBulbs.push(b);
    return;
  }
}
for (let i = 0; i < 12; i++) freezeBulb();
let nextFreeze = 0;
function updateIceBulbs(dt, t) {
  const full = state.strand.length >= STRAND_SIZE;
  for (let i = iceBulbs.length - 1; i >= 0; i--) {
    const b = iceBulbs[i];
    const ud = b.userData;
    if (ud.icon) ud.icon.material.rotation = t * 0.5;
    ud.mat.color.copy(ud.color).multiplyScalar((1.4 + Math.sin(t * 2 + i) * 0.3) * night);
    if (!state.playing || full) continue;
    if (Math.hypot(b.position.x - player.position.x, b.position.z - player.position.z) < 1.4) {
      // skate over it and it pops out of the ice
      scene.remove(b);
      iceBulbs.splice(i, 1);
      burst(b.position.clone().setY(0.2), iceSpray, 24, 3.2);
      sfx.crack();
      addToStrand(SPECIALS.snow.color, 'snow', ud.color);
    }
  }
  // the pond slowly freezes new ones in
  if (iceBulbs.length < 12 && t > nextFreeze) {
    nextFreeze = t + 35;
    freezeBulb();
  }
}

// ---------- snowballs ----------
const snowballGeo = new THREE.SphereGeometry(0.24, 12, 10);
const snowballMat = new THREE.MeshStandardMaterial({ color: 0xf6f9ff, roughness: 0.9 });
const snowballs = [];
const snowWhite = new THREE.Color(0.95, 0.97, 1);
let snowballReady = 0;
let pendingSnowball = null;
function throwSnowball(t) {
  if (!state.playing || state.photo || state.inside || t < snowballReady || (live && live.phase !== 'dangling')) return;
  snowballReady = t + 0.45;
  // throw where the camera is looking
  const dir = new THREE.Vector3(-Math.sin(orbit.yaw), 0, -Math.cos(orbit.yaw));
  state.faceTarget = player.position.clone().addScaledVector(dir, 10);
  player.rotation.y = Math.atan2(dir.x, dir.z);
  throwAnim.t = 0;
  pendingSnowball = { at: t + RELEASE, dir };
  sfx.throw();
}
function updateSnowballs(dt, t) {
  if (pendingSnowball && t >= pendingSnowball.at) {
    const m = new THREE.Mesh(snowballGeo, snowballMat);
    m.castShadow = true;
    m.position.copy(throwHandPosition());
    scene.add(m);
    snowballs.push({ m, v: pendingSnowball.dir.clone().multiplyScalar(24).add(new THREE.Vector3(0, 7, 0)), life: 3 });
    pendingSnowball = null;
    if (!live) state.faceTarget = null;
  }
  for (let i = snowballs.length - 1; i >= 0; i--) {
    const sb = snowballs[i];
    sb.v.y -= 20 * dt;
    sb.m.position.addScaledVector(sb.v, dt);
    sb.life -= dt;
    const p = sb.m.position;
    let hit = sb.life <= 0 || p.y < 0.15;
    // trees: shake the snow off, and sometimes a hidden bulb tumbles out
    for (const tree of world.forest.trees) {
      if (hit) break;
      if (p.y < 7.5 * tree.s && Math.hypot(p.x - tree.x, p.z - tree.z) < 2.2 * tree.sx) {
        hit = true;
        world.forest.shake(tree);
        sfx.snowThud();
        for (let k = 0; k < 6; k++) burst(new THREE.Vector3(tree.x + (Math.random() - 0.5) * 3 * tree.sx, (2 + Math.random() * 5) * tree.s, tree.z + (Math.random() - 0.5) * 3 * tree.sx), snowWhite, 10, 2.2);
        if (tree.hasBulb) {
          tree.hasBulb = false;
          const toward = new THREE.Vector3(player.position.x - tree.x, 0, player.position.z - tree.z).normalize();
          const drop = new THREE.Vector3(tree.x, 0, tree.z).addScaledVector(toward, 2.6 * tree.sx + 0.8);
          const type = Math.random() < 0.5 ? 'glitter' : 'snow';
          spawnGroundBulb(drop, null, type, 4.5 * tree.s);
          setTimeout(() => toast(`Something fell out of the tree: a ${SPECIALS[type].label} bulb!`), 350);
        }
      }
    }
    // villagers
    for (const v of villagers.list) {
      if (hit || v.state !== 'porch') continue;
      if (p.distanceTo(v.world) < 1.4 || (Math.hypot(p.x - v.world.x, p.z - v.world.z) < 1 && p.y < 3)) {
        hit = true;
        villagers.react(v, t);
        sfx.snowThud();
      }
    }
    // cabins
    if (!hit) for (const cab of cabins) if (insideCabin(cab, p, 0)) hit = true;
    if (hit) {
      burst(p, snowWhite, 18, 3);
      scene.remove(sb.m);
      snowballs.splice(i, 1);
    }
  }
}

// ---------- villagers ----------
const villagers = createVillagers(scene, cabins, CABIN, colliders);

// ---------- night slowly turning to morning ----------
// 1 at night, easing down to ~0.45 by sunrise: night-time glows fade in daylight
let night = 1;
function updateTimeOfDay(dt) {
  const done = cabins.filter((c) => c.complete).length;
  let target = (done / cabins.length) * 0.8 + (tree.lit ? 0.2 : 0);
  // the fireworks show happens under a dark sky; the sunrise comes after it
  const showOn = celebration.startedAt > 0 && clock.elapsedTime - celebration.startedAt < celebration.length;
  if (showOn) target = 0.12;
  state.timeK += (target - state.timeK) * (1 - Math.exp(-dt * (showOn ? 0.9 : 0.35)));
  world.setTimeOfDay(state.timeK);
  refreshEnvironment(state.timeK);
  renderer.toneMappingExposure = 1.05 - state.timeK * 0.08;
  const day = THREE.MathUtils.smoothstep(state.timeK, 0.35, 1);
  night = 1 - day * 0.55;
  // her self-glow and lantern are for dark snowy nights; indoors the room lights her
  if (stephMat) stephMat.emissiveIntensity = state.inside ? 0.06 : 0.45 * (1 - day * 0.85);
  lantern.intensity = 0; // it left a hot spot in front of her and on her hair
  bloom.strength = 0.6 * (1 - day * 0.6);
  bloom.threshold = 0.86 + day * 0.1;
}

// ---------- photo mode ----------
let photoCount = 0;
function setPhotoMode(on) {
  if (!state.playing) return;
  state.photo = on;
  document.body.classList.toggle('photo-mode', on);
  if (on) {
    cancelLive();
    orbit.prevDist = orbit.dist;
  } else {
    body.visible = true;
    if (orbit.prevDist) orbit.dist = orbit.prevDist;
    orbit.zoomTarget = orbit.dist;
  }
}
function takePhoto() {
  state.snapRequested = true;
}
function savePhoto() {
  state.snapRequested = false;
  const url = canvas.toDataURL('image/png');
  const a = document.createElement('a');
  photoCount += 1;
  a.href = url;
  a.download = `havenfall-${photoCount}.png`;
  a.click();
  sfx.shutter();
  ui.flash.classList.remove('go');
  void ui.flash.offsetWidth;
  ui.flash.classList.add('go');
}



// ---------- footprints in the snow, skate marks on the ice ----------
function bootPrintTexture() {
  // one soft grey oval per boot: a subtle dent in the snow
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const g = c.getContext('2d');
  g.save();
  g.translate(32, 64);
  g.scale(1, 2);
  const grad = g.createRadialGradient(0, 0, 0, 0, 0, 28);
  grad.addColorStop(0, 'rgba(110,122,150,1)');
  grad.addColorStop(0.65, 'rgba(120,132,160,0.85)');
  grad.addColorStop(1, 'rgba(120,132,160,0)');
  g.fillStyle = grad;
  g.beginPath();
  g.arc(0, 0, 28, 0, Math.PI * 2);
  g.fill();
  g.restore();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const PRINTS = 400;
const printGeo = new THREE.PlaneGeometry(0.42, 0.72);
printGeo.rotateX(-Math.PI / 2);
const prints = new THREE.InstancedMesh(
  printGeo,
  new THREE.MeshBasicMaterial({ map: bootPrintTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, opacity: 0.38 }),
  PRINTS,
);
prints.count = 0;
prints.frustumCulled = false;
scene.add(prints);
const printData = []; // { pos, yaw, born }
let printHead = 0;

const markGeo = new THREE.PlaneGeometry(1, 1);
markGeo.rotateX(-Math.PI / 2);
const marks = new THREE.InstancedMesh(
  markGeo,
  new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
  1600,
);
marks.count = 0;
marks.frustumCulled = false;
scene.add(marks);
let markHead = 0;
const lastBlade = [null, null];
const tm = new THREE.Matrix4();
const tq = new THREE.Quaternion();
const tsc = new THREE.Vector3();
const upY = new THREE.Vector3(0, 1, 0);
let lastStepSign = 0;
let lastPrintAt = null;

function footWorld(leg, out) {
  return leg.localToWorld(out.set(0, -0.3, 0.02));
}
function leaveTracks(sp, ground) {
  if (state.inside || !rig) return;
  // skates carve thin lines as she glides
  if (state.skating && sp > 1.5) {
    [rig.legL, rig.legR].forEach((leg, i) => {
      const p = footWorld(leg, new THREE.Vector3());
      p.y = 0.075;
      const last = lastBlade[i];
      if (!last || last.distanceTo(p) > 3) {
        lastBlade[i] = p;
        return;
      }
      const d = last.distanceTo(p);
      if (d < 0.35) return;
      const mid = last.clone().add(p).multiplyScalar(0.5);
      tq.setFromAxisAngle(upY, Math.atan2(p.x - last.x, p.z - last.z));
      tm.compose(mid, tq, tsc.set(0.05, 1, d));
      marks.setMatrixAt(markHead, tm);
      markHead = (markHead + 1) % 1600;
      marks.count = Math.max(marks.count, markHead === 0 ? 1600 : markHead);
      marks.instanceMatrix.needsUpdate = true;
      lastBlade[i] = p;
    });
  } else {
    lastBlade[0] = lastBlade[1] = null;
  }
  // boots press prints into the snow, one per step
  if (state.skating || !state.onGround || sp < 1 || lodge.groundAt(player.position) > 0) {
    lastPrintAt = null;
    return;
  }
  // one print every stride length, alternating left and right of her path
  const here = player.position;
  if (!lastPrintAt) lastPrintAt = here.clone();
  const dx = here.x - lastPrintAt.x;
  const dz = here.z - lastPrintAt.z;
  const d = Math.hypot(dx, dz);
  if (d > 4) {
    lastPrintAt.copy(here);
    return;
  }
  if (d < 0.7) return;
  lastPrintAt.copy(here);
  lastStepSign = lastStepSign > 0 ? -1 : 1;
  const yaw = Math.atan2(dx, dz);
  const p = new THREE.Vector3(here.x + Math.cos(yaw) * 0.22 * lastStepSign, 0, here.z - Math.sin(yaw) * 0.22 * lastStepSign);
  p.y = Math.max(ground, world.drifts.heightAt(p.x, p.z)) + 0.05;
  printData[printHead] = { pos: p, yaw, born: clock.elapsedTime };
  printHead = (printHead + 1) % PRINTS;
  prints.count = Math.max(prints.count, printHead === 0 ? PRINTS : printHead);
  printRefresh = 0; // show it straight away
}
let printRefresh = 0;

// ---------- Santa flies over ----------
// The first flyover comes a minute and a half in, then every ten minutes. He scatters
// presents across the village; walk into one to collect it (and the ornaments inside).
const SANTA_FIRST = 90;
const SANTA_EVERY = 240;
let santaTimer = SANTA_FIRST;
const presents = []; // { p, opened, t }
let lastGiftNote = -99;
const santa = createSanta({
  scene,
  sfx,
  burst,
  onAnnounce: () => toast('🎅 Ho ho ho! Look up, Santa is flying over the village!'),
  onLanded(p) {
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: getGlowTexture(), color: 0xffd27a, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.scale.setScalar(3);
    glow.position.y = 0.6;
    p.add(glow);
    presents.push({ p, glow, opened: false, t: 0 });
    // one note per flyover, not one per present
    if (clock.elapsedTime - lastGiftNote > 8) {
      lastGiftNote = clock.elapsedTime;
      toast('🎁 Santa dropped a special present somewhere in the village! Find it to unwrap a keepsake.');
    }
  },
});
function nearestPresent() {
  return presents.find((pr) => !pr.opened && Math.hypot(pr.p.position.x - player.position.x, pr.p.position.z - player.position.z) < 1.8);
}
// each of Santa's special presents holds one keepsake; find them all
const KEEPSAKES = [
  { icon: '🔮', name: 'Snow Globe' },
  { icon: '🚂', name: 'Toy Train' },
  { icon: '🧸', name: 'Teddy Bear' },
  { icon: '🔔', name: 'Silver Sleigh Bell' },
  { icon: '🧦', name: 'Monogrammed Stocking' },
  { icon: '🍪', name: 'Gingerbread House' },
  { icon: '🎻', name: 'Wind-up Music Box' },
  { icon: '⭐', name: 'Golden Star' },
];
const keepsakeCollection = createKeepsakeCollection({
  items: KEEPSAKES, getUnlocked: () => state.keepsakes,
  getDecorations: () => Object.entries(ORNAMENTS).map(([kind, item]) => ({ kind, name: item.label, count: state.ornaments[kind] })),
  makeDecoration: makeOrnament,
  onEquip(kind) {
    if (state.selectedOrnament !== kind) selectOrnament(kind);
    toast(`Click a nearby tree to hang your ${ORNAMENTS[kind].label}.`);
  },
  onToggle(open) { if (open) { for (const key of Object.keys(move)) move[key] = 0; vel.set(0, 0, 0); } },
});
ui.gifts.addEventListener('click', () => keepsakeCollection.open());
function updateGiftUI() {
  ui.gifts.classList.remove('hidden');
  ui.giftsText.textContent = 'Inventory';
  saveInventory(state);
  ui.gifts.classList.remove('bump');
  void ui.gifts.offsetWidth;
  ui.gifts.classList.add('bump');
}
function openPresent(pr = nearestPresent()) {
  if (!pr) return;
  pr.opened = true;
  pr.t = 0;
  sfx.cabinDone();
  for (let i = 0; i < 8; i++) {
    pendingFireworks.push({ at: clock.elapsedTime + i * 0.1, pos: pr.p.position.clone().add(new THREE.Vector3(0, 1.2, 0)), color: new THREE.Color(PALETTE[i % PALETTE.length]), n: 18, speed: 4.5 });
  }
  const left = KEEPSAKES.map((_, i) => i).filter((i) => !state.keepsakes.includes(i));
  if (!left.length) {
    toast('🎁 Another gift from Santa! You already have every keepsake. Merry Christmas!');
    return;
  }
  const pick = left[Math.floor(Math.random() * left.length)];
  state.keepsakes.push(pick);
  updateGiftUI();
  keepsakeCollection.open(pick);
  const k = KEEPSAKES[pick];
  const done = state.keepsakes.length === KEEPSAKES.length;
  toast(`${k.icon} You found the ${k.name}! (${state.keepsakes.length} of ${KEEPSAKES.length} keepsakes)${done ? ' You found them all!' : ''}`);
}
function updateSanta(dt, t) {
  if (state.playing && !state.inside && !state.photo && !state.dressing && !state.fading) {
    santaTimer -= dt;
    if (santaTimer <= 0) {
      santaTimer = SANTA_EVERY;
      santa.fly();
    }
  }
  santa.update(dt, t);
  for (let i = presents.length - 1; i >= 0; i--) {
    const pr = presents[i];
    pr.glow.material.opacity = 0.35 + Math.sin(t * 3) * 0.15;
    if (!pr.opened) {
      pr.p.position.y = Math.abs(Math.sin(t * 2.5)) * 0.08;
      // walking into a present collects it
      if (state.playing && Math.hypot(pr.p.position.x - player.position.x, pr.p.position.z - player.position.z) < 1.8) openPresent(pr);
      continue;
    }
    // the lid pops off, then the box shrinks away
    pr.t += dt;
    const lid = pr.p.userData.lid;
    lid.position.y = 0.9 + pr.t * 3;
    lid.rotation.x = pr.t * 4;
    if (pr.t > 0.8) pr.p.scale.setScalar(Math.max(0.001, 1 - (pr.t - 0.8) * 2));
    if (pr.t > 1.4) {
      scene.remove(pr.p);
      presents.splice(i, 1);
    }
  }
}

// ---------- rolling snowballs into snowmen ----------
const snowmen = createSnowmen({
  scene,
  world,
  burst,
  snowWhite,
  resolve: (p, r) => resolveCollisions(p, r),
  isFree(x, z) {
    if (Math.hypot(x, z) > world.worldRadius - 6) return false;
    if (world.pond.contains(x, z, 4)) return false;
    if (Math.hypot(x - world.lodgeSpot.position.x, z - world.lodgeSpot.position.z) < 24) return false;
    if (cabins.some((c) => Math.hypot(x - c.group.position.x, z - c.group.position.z) < 10)) return false;
    return !colliders.some((c) => Math.hypot(c.x - x, c.z - z) < c.r + 2.5);
  },
});
snowmen.onHint = (kind) => {
  if (kind === 'stacked') toast('Two down! Push one more snowball onto the top for his head.');
  else toast('Keep rolling! Push one snowball into another to stack them. It packs down to fit.');
};
snowmen.onBuilt = (base) => {
  sfx.cabinDone();
  const kinds = Object.keys(ORNAMENTS);
  const k = kinds[Math.floor(Math.random() * kinds.length)];
  state.ornaments[k] += 1;
  updateOrnamentUI();
  ui.tray.classList.remove('hidden');
  toast(`⛄ You built a snowman! He gave you a ${ORNAMENTS[k].label}. Now give him a face, a nose, a scarf, buttons, arms and a hat.`);
  updateSnowKit();
  const [mid, head] = base.stack;
  net.event({ k: 'snowman', p: [+base.pos.x.toFixed(2), +base.pos.z.toFixed(2)], r: [base.r, mid.r, head.r].map((v) => +v.toFixed(2)) });
};
// the snowman kit: pick a part, then click the snowman to put it on
const SNOW_PARTS = { face: '⚫ Face', nose: '🥕 Nose', scarf: '🧣 Scarf', buttons: '⚫ Buttons', arms: '🌿 Arms', hat: '🎩 Hat' };
const snowKit = document.getElementById('snow-kit');
const snowKitButtons = {};
for (const [kind, label] of Object.entries(SNOW_PARTS)) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'kit-part';
  b.textContent = label;
  b.addEventListener('click', () => {
    state.snowPart = state.snowPart === kind ? null : kind;
    if (state.snowPart && state.selectedOrnament) selectOrnament(state.selectedOrnament);
    updateSnowKit();
  });
  snowKit.append(b);
  snowKitButtons[kind] = b;
}
function nearestWaitingSnowman() {
  let best = null;
  let bestD = 10;
  for (const b of snowmen.waiting()) {
    const d = Math.hypot(b.pos.x - player.position.x, b.pos.z - player.position.z);
    if (d < bestD) {
      bestD = d;
      best = b;
    }
  }
  return best;
}
function updateSnowKit() {
  const near = !state.inside && nearestWaitingSnowman();
  snowKit.classList.toggle('hidden', !near);
  if (!near) {
    if (state.snowPart) state.snowPart = null;
    return;
  }
  for (const [kind, b] of Object.entries(snowKitButtons)) {
    b.classList.toggle('done', !near.needs.has(kind));
    b.disabled = !near.needs.has(kind);
    b.classList.toggle('selected', state.snowPart === kind);
  }
  if (state.snowPart && !near.needs.has(state.snowPart)) state.snowPart = null;
}
function placeSnowPart() {
  raycaster.setFromCamera(mouse, camera);
  const hit = raycaster.intersectObjects(snowmen.pickables(), false)[0];
  if (!hit) return false;
  const base = snowmen.baseOf(hit.object);
  if (!base || !snowmen.placePart(base, state.snowPart, hit.point)) return false;
  sfx.hook();
  // straight on to the next part still needed
  state.snowPart = snowmen.PARTS.find((k) => base.needs.has(k)) || null;
  updateSnowKit();
  return true;
}
snowmen.onDressed = () => {
  sfx.cabinDone();
  const kinds = Object.keys(ORNAMENTS);
  const k = kinds[Math.floor(Math.random() * kinds.length)];
  state.ornaments[k] += 1;
  updateOrnamentUI();
  ui.tray.classList.remove('hidden');
  toast(`⛄ Looking dapper! Your snowman gave you another ${ORNAMENTS[k].label}.`);
  updateSnowKit();
};
let snowKitTimer = 0;

function updatePrints(dt, t) {
  snowKitTimer -= dt;
  if (snowKitTimer <= 0) {
    snowKitTimer = 0.25;
    updateSnowKit();
  }
  printRefresh -= dt;
  if (printRefresh > 0) return;
  printRefresh = 0.1;
  for (let i = 0; i < prints.count; i++) {
    const d = printData[i];
    if (!d) continue;
    // fresh snow slowly fills them back in
    const k = Math.max(0.001, Math.min(1, 1 - (t - d.born - 5) / 5));
    tq.setFromAxisAngle(upY, d.yaw);
    tm.compose(d.pos, tq, tsc.set(k, 1, k));
    prints.setMatrixAt(i, tm);
  }
  prints.instanceMatrix.needsUpdate = true;
}

// ---------- snow angels ----------
function angelTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(95,118,165,0.6)';
  g.filter = 'blur(3px)';
  g.beginPath();
  // wings: two fanned arcs swept by her arms
  g.moveTo(128, 120);
  g.arc(128, 120, 100, Math.PI * 1.08, Math.PI * 1.92);
  g.closePath();
  g.fill();
  // skirt: swept by her legs
  g.beginPath();
  g.moveTo(128, 130);
  g.arc(128, 130, 90, Math.PI * 0.18, Math.PI * 0.82);
  g.closePath();
  g.fill();
  // body and head
  g.beginPath();
  g.ellipse(128, 140, 30, 56, 0, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.arc(128, 64, 30, 0, Math.PI * 2);
  g.fill();
  return new THREE.CanvasTexture(c);
}
const angelMat = new THREE.MeshBasicMaterial({ map: angelTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 });
const angelGeo = new THREE.PlaneGeometry(3.6, 3.6);
angelGeo.rotateX(-Math.PI / 2);
function startSnowAngel() {
  const mound = world.drifts.moundAt(player.position.x, player.position.z, 2.6);
  if (!mound) return;
  state.angel = { t: 0, yaw: player.rotation.y, placed: false };
  vel.set(0, 0, 0);
}
function updateSnowAngel(dt) {
  const a = state.angel;
  if (!a || !rig) {
    if (body.rotation.x < -0.01 && !state.angel) body.rotation.x = 0;
    return;
  }
  a.t += dt;
  // a trust fall: arms out, tip back from the heels with gravity, thump into the
  // snow in a puff, flap, then sit up and stand
  const T_LEAN = 0.35;
  const T_DOWN = 0.85;
  const T_FLAP = 3.4;
  const T_UP = 4.3;
  const easeIn = (k) => k * k * k;
  let lie;
  if (a.t < T_LEAN) lie = smooth(0, T_LEAN, a.t) * 0.08;
  else if (a.t < T_DOWN) lie = 0.08 + 0.92 * easeIn((a.t - T_LEAN) / (T_DOWN - T_LEAN));
  else if (a.t < T_FLAP) lie = 1;
  else lie = 1 - smooth(T_FLAP, T_UP, a.t);
  // a little bounce where her back hits the snow
  const since = a.t - T_DOWN;
  const bounce = since > 0 && since < 0.5 ? Math.sin(since * 14) * Math.exp(-since * 8) * 0.12 : 0;
  body.rotation.x = -lie * Math.PI / 2 + bounce * 0.4;
  body.position.y += lie * 0.42 + Math.max(0, bounce);
  body.position.z = -lie * 0.2;
  if (a.t < T_DOWN) {
    // arms fly up and out as she goes over
    const k = smooth(0, T_LEAN + 0.15, a.t);
    rig.armR.rotation.x = -k * 0.4;
    rig.armL.rotation.x = -k * 0.4;
    rig.armR.rotation.z = -0.2 - k * 1.3;
    rig.armL.rotation.z = 0.2 + k * 1.3;
    rig.legL.rotation.x = -k * 0.15;
    rig.legR.rotation.x = -k * 0.15;
  }
  if (!a.thumped && a.t >= T_DOWN) {
    a.thumped = true;
    sfx.snowThud();
    // a puff of snow all along where she landed
    const back = new THREE.Vector3(-Math.sin(a.yaw), 0, -Math.cos(a.yaw));
    for (let i = 0; i < 9; i++) {
      const at = player.position.clone().addScaledVector(back, 0.2 + i * 0.22);
      at.x += (Math.random() - 0.5) * 1.2;
      at.z += (Math.random() - 0.5) * 1.2;
      at.y += 0.25;
      burst(at, snowWhite, 7, 2.6, 4);
    }
  }
  if (a.t > T_DOWN + 0.1 && a.t < T_FLAP) {
    const flap = Math.sin((a.t - T_DOWN - 0.1) * 5.5);
    const k = 0.5 + 0.5 * flap;
    rig.armR.rotation.x = 0;
    rig.armR.rotation.z = -0.3 - k * 2.2;
    rig.armL.rotation.x = 0;
    rig.armL.rotation.z = 0.3 + k * 2.2;
    rig.legL.rotation.z = k * 0.5;
    rig.legR.rotation.z = -k * 0.5;
    // snow sprays off her mittens and boots as they sweep
    if (Math.random() < dt * 14) {
      for (const part of [rig.handL, rig.handR, rig.legL, rig.legR]) {
        if (!part || Math.random() < 0.5) continue;
        const at = part.getWorldPosition(new THREE.Vector3());
        at.y = Math.max(at.y, player.position.y + 0.3);
        burst(at, snowWhite, 2, 1.4, 4);
      }
    }
  }
  if (a.t > T_FLAP && !a.dusted) {
    a.dusted = true;
    // brushing herself off as she sits up
    for (let i = 0; i < 4; i++) burst(player.position.clone().add(new THREE.Vector3(0, 0.6 + i * 0.25, 0)), snowWhite, 5, 1.6, 4);
  }
  if (!a.placed && a.t > T_FLAP - 0.2) {
    a.placed = true;
    // the angel shape lies where her body was, head pointing back from where she stood
    const back = new THREE.Vector3(-Math.sin(a.yaw), 0, -Math.cos(a.yaw));
    const at = player.position.clone().addScaledVector(back, 1.5);
    at.y = world.drifts.heightAt(at.x, at.z) + 0.04;
    const imprint = new THREE.Mesh(angelGeo, angelMat);
    imprint.position.copy(at);
    imprint.rotation.y = a.yaw;
    scene.add(imprint);
    net.event({ k: 'angel', p: [at.x, at.y, at.z], yaw: a.yaw });
    sfx.cabinDone();
    toast('A perfect snow angel!');
  }
  if (a.t >= T_UP) {
    state.angel = null;
    body.rotation.x = 0;
    body.position.z = 0;
  }
}

// ---------- Havenfall Lodge: going in and out ----------
const farAway = new THREE.Vector3(9999, 0, 9999);
function fadeThrough(midway) {
  state.fading = true;
  ui.fade.classList.add('on');
  setTimeout(() => {
    midway();
    for (let k = 0; k < 60; k++) updateCamera(0.05);
    ui.fade.classList.remove('on');
    setTimeout(() => (state.fading = false), 350);
  }, 380);
}
function setWorldScene(target) {
  renderPass.scene = target;
  gtao.scene = target;
  target.add(player);
}
function enterLodge() {
  sfx.door();
  fadeThrough(() => {
    state.inside = true;
    cancelLive();
    setWorldScene(interior.scene);
    player.position.copy(interior.spawn);
    player.rotation.y = interior.spawnYaw;
    vel.set(0, 0, 0);
    orbit.yaw = 0.35;
    orbit.pitch = 0.6; // look down over the furniture
    orbit.prevOutsideDist = orbit.dist;
    orbit.dist = 6.5;
    orbit.zoomTarget = orbit.dist;
    camTarget.copy(player.position).add(new THREE.Vector3(0, 2.4, 0));
    camDist = orbit.dist;
    toast('Welcome to Havenfall Lodge! The stove is ready for hot chocolate.');
  });
}
function leaveLodge() {
  sfx.door();
  fadeThrough(() => {
    state.inside = false;
    setWorldScene(scene);
    player.position.copy(lodge.exitSpot);
    player.rotation.y = lodge.exitYaw;
    vel.set(0, 0, 0);
    // look from off to one side so the lodge isn't between the camera and her
    orbit.yaw = lodge.exitYaw + Math.PI + 0.6;
    orbit.pitch = 0.38;
    orbit.dist = Math.min(orbit.prevOutsideDist || 12, 12);
    orbit.zoomTarget = orbit.dist;
    camTarget.copy(player.position).add(new THREE.Vector3(0, 2.4, 0));
    camDist = orbit.dist;
  });
}

const wrapRing = new THREE.Mesh(
  new THREE.RingGeometry(0.92, 1, 48),
  new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.25, 0.6), transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }),
);
wrapRing.rotation.x = -Math.PI / 2;
wrapRing.position.y = 0.06;
scene.add(wrapRing);
function nearestWrappable() {
  if (state.inside || live || state.strand.length < STRAND_SIZE) return null;
  let best = null;
  let bestD = Infinity;
  for (const t of pines) {
    if (t.lightStrands >= TREE_STRANDS) continue;
    const d = Math.hypot(t.x - player.position.x, t.z - player.position.z) - treeShape(t).radius;
    if (d < 5 && d < bestD) {
      best = t;
      bestD = d;
    }
  }
  return best;
}
function wrapNearest() {
  const t = nearestWrappable();
  if (t) wrapTree(t, clock.elapsedTime);
}

// the "E" prompt for whatever is nearby
let promptAction = null;
function setPrompt(text, action) {
  promptAction = action;
  if (text) {
    ui.promptText.textContent = text;
    ui.prompt.classList.add('show');
  } else {
    ui.prompt.classList.remove('show');
  }
}
function updateLodgeInteractions(dt, t) {
  if (!state.playing || state.photo || state.fading || state.cocoaActive) {
    setPrompt(null);
  } else if (state.inside) {
    const p = player.position;
    if (p.distanceTo(interior.doorSpot) < 2.4) setPrompt('Go outside', leaveLodge);
    else if (p.distanceTo(interior.stationSpot) < 2.4 && !state.mug) setPrompt('Make hot chocolate', startCocoa);
    else if (state.mug) setPrompt('Sip your hot chocolate', sipMug);
    else setPrompt(null);
  } else {
    const d = Math.hypot(player.position.x - lodge.doorSpot.x, player.position.z - lodge.doorSpot.z);
    if (d < 2.8) setPrompt('Go inside', enterLodge);
    else if (state.angel) setPrompt(null);
    else if (nearestWrappable()) setPrompt('Wrap your lights around this tree', wrapNearest);
    else if (state.mug) setPrompt('Sip your hot chocolate', sipMug);
    else if (!state.skating && world.drifts.moundAt(player.position.x, player.position.z, 2.6)) setPrompt('Make a snow angel', startSnowAngel);
    else setPrompt(null);
  }
  // highlight the tree that E would wrap
  const target = nearestWrappable();
  if (target) {
    const r = treeShape(target).radius + 0.6;
    wrapRing.position.set(target.x, 0.06, target.z);
    wrapRing.scale.setScalar(r * (1 + Math.sin(t * 4) * 0.03));
  }
  wrapRing.material.opacity += ((target ? 0.75 : 0) - wrapRing.material.opacity) * Math.min(1, dt * 6);
  // fire crackles indoors
  if (state.inside && Math.random() < dt * 2.2) sfx.crackle();
  updateCocoa(dt, t);
  updateMug(dt, t);
}

// ---------- hot chocolate ----------
const COCOA_STEPS = ['milk', 'heat', 'cocoa', 'stir', 'pour', 'toppings'];
const cocoa = { step: 0, temp: 0, scoops: 0, stirAngle: 0, stirTurns: 0, toppings: new Set(), potLevel: 0, anim: null, lastPointer: null, needleT: 0 };
const milkColor = new THREE.Color(0xf5f1e8);
const chocColor = new THREE.Color(0x5a2f1a);
const STIR_TURNS = 4; // full circles needed to mix it smooth
function startCocoa() {
  state.cocoaActive = true;
  Object.assign(cocoa, { step: 0, temp: 0, scoops: 0, stirAngle: 0, stirTurns: 0, toppings: new Set(), potLevel: 0, anim: null, lastPointer: null, needleT: 0 });
  interior.cocoa.mug.reset();
  interior.cocoa.setPot(0);
  interior.cocoa.setSpoon(false);
  interior.cocoa.setBurner(false);
  interior.cocoa.setSwirl(0, 0);
  ui.cocoa.classList.add('show');
  document.body.classList.add('cooking');
  player.visible = false; // she'd block the close-up of the stove
  renderCocoa();
}
function closeCocoa() {
  state.cocoaActive = false;
  player.visible = true;
  cocoa.anim = null;
  interior.cocoa.setBurner(false);
  interior.cocoa.setSteam(0);
  interior.cocoa.pourMilk(1);
  interior.cocoa.scoop(1);
  interior.cocoa.setSpoon(false);
  ui.cocoa.classList.remove('show');
  document.body.classList.remove('cooking');
}
function nextStep() {
  cocoa.step += 1;
  sfx.pickup(cocoa.step + 2);
  renderCocoa();
}
function renderCocoa() {
  const step = COCOA_STEPS[cocoa.step];
  const steps = COCOA_STEPS.map((s, i) => `<li class="${i < cocoa.step ? 'done' : i === cocoa.step ? 'now' : ''}">${['Milk', 'Warm', 'Cocoa', 'Stir', 'Pour', 'Toppings'][i]}</li>`).join('');
  const busy = cocoa.anim ? 'disabled' : '';
  let body = '';
  if (step === 'milk') body = `<p>First, pour some milk into the pot.</p><button class="btn" data-act="milk" ${busy}>Pour milk</button>`;
  else if (step === 'heat')
    body = `<p>The needle swings back and forth. Stop it in the cozy zone to get the milk just right.</p>
      <div class="gauge"><span class="zone"></span><span class="needle"></span></div>
      <button class="btn" data-act="stop">Stop!</button><p class="note-line"></p>`;
  else if (step === 'cocoa') body = `<p>Add three big scoops of cocoa.</p><div class="scoops">${[0, 1, 2].map((i) => `<span class="${i < cocoa.scoops ? 'full' : ''}"></span>`).join('')}</div><button class="btn" data-act="scoop" ${busy}>Add a scoop</button>`;
  else if (step === 'stir') body = `<p>Hold and swirl the mouse round and round the pot to stir it smooth.</p><div class="stir-bar"><span style="width:${Math.min(100, (cocoa.stirTurns / STIR_TURNS) * 100)}%"></span></div>`;
  else if (step === 'pour') body = `<p>Pour it into your favourite mug.</p><button class="btn" data-act="pour" ${busy}>Pour</button>`;
  else if (step === 'toppings')
    body = `<p>Pick your toppings.</p><div class="toppings">${[
      ['marshmallows', 'Marshmallows'],
      ['cream', 'Whipped cream'],
      ['cane', 'Candy cane'],
      ['sprinkles', 'Sprinkles'],
    ]
      .map(([k, label]) => `<button class="topping ${cocoa.toppings.has(k) ? 'on' : ''}" data-top="${k}">${label}</button>`)
      .join('')}</div><button class="btn" data-act="serve">Serve!</button>`;
  ui.cocoaBody.innerHTML = `<ol class="cocoa-steps">${steps}</ol>${body}`;
}
function stopNeedle() {
  if (COCOA_STEPS[cocoa.step] !== 'heat') return;
  const line = ui.cocoaBody.querySelector('.note-line');
  if (cocoa.temp >= 0.6 && cocoa.temp <= 0.8) {
    toast('Perfectly warm!');
    nextStep();
  } else {
    sfx.error();
    if (line) line.textContent = cocoa.temp > 0.8 ? 'Whoa, too hot! Try again.' : 'Still a bit cold. Try again!';
  }
}
ui.cocoa.addEventListener('click', (e) => {
  const top = e.target.closest('[data-top]')?.dataset.top;
  if (top) {
    if (cocoa.toppings.has(top)) cocoa.toppings.delete(top);
    else cocoa.toppings.add(top);
    interior.cocoa.mug.setTopping(top, cocoa.toppings.has(top));
    sfx.pickup(cocoa.toppings.size + 3);
    renderCocoa();
    return;
  }
  const act = e.target.closest('[data-act]')?.dataset.act;
  if (!act || cocoa.anim) return;
  if (act === 'milk') {
    cocoa.anim = { type: 'milk', t: 0, dur: 1.8 };
    renderCocoa();
  } else if (act === 'stop') {
    stopNeedle();
  } else if (act === 'scoop') {
    cocoa.anim = { type: 'scoop', t: 0, dur: 1.2 };
    renderCocoa();
  } else if (act === 'pour') {
    cocoa.potLevel = 0;
    interior.cocoa.setPot(0);
    interior.cocoa.mug.setFill(1);
    sfx.hang();
    nextStep();
  } else if (act === 'serve') {
    serveCocoa();
  }
});
function updateCocoa(dt) {
  if (!state.cocoaActive) return;
  const step = COCOA_STEPS[cocoa.step];
  // little animations: milk pouring in, scoops of cocoa going in
  if (cocoa.anim) {
    const a = cocoa.anim;
    a.t += dt;
    const k = Math.min(1, a.t / a.dur);
    if (a.type === 'milk') {
      interior.cocoa.pourMilk(k);
      const fill = THREE.MathUtils.clamp((k - 0.3) / 0.6, 0, 1);
      cocoa.potLevel = 0.75 * fill;
      interior.cocoa.setPot(cocoa.potLevel, milkColor);
      if (k >= 1) {
        cocoa.anim = null;
        sfx.snowThud();
        nextStep();
      }
    } else if (a.type === 'scoop') {
      interior.cocoa.scoop(k);
      if (k > 0.8 && !a.added) {
        a.added = true;
        cocoa.scoops += 1;
        interior.cocoa.setPot(cocoa.potLevel, milkColor.clone().lerp(chocColor, cocoa.scoops / 3));
        interior.cocoa.setSwirl(cocoa.stirAngle, Math.min(0.9, cocoa.scoops * 0.3));
        sfx.snowThud();
      }
      if (k >= 1) {
        cocoa.anim = null;
        if (cocoa.scoops >= 3) nextStep();
        else renderCocoa();
      }
    }
  }
  // warming: the needle swings across the gauge; stop it in the cozy zone
  if (step === 'heat') {
    cocoa.needleT += dt;
    cocoa.temp = 0.5 - 0.5 * Math.cos(cocoa.needleT * 2.4);
    interior.cocoa.setBurner(true);
    const needle = ui.cocoaBody.querySelector('.needle');
    if (needle) needle.style.left = `${(cocoa.temp * 100).toFixed(1)}%`;
  } else if (cocoa.step > 1) {
    interior.cocoa.setBurner(false);
  }
  // stirring: swirl the pointer round the pot (seen from above)
  if (step === 'stir') {
    if (drag.down) {
      // angle of the pointer around the pot as it appears on screen
      const c = interior.cocoa.potTop().project(camera);
      const ang = Math.atan2(mouse.y - c.y, (mouse.x - c.x) * camera.aspect);
      if (cocoa.lastPointer !== null) {
        let d = ang - cocoa.lastPointer;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        cocoa.stirAngle += d;
        cocoa.stirTurns += Math.abs(d) / (Math.PI * 2);
      }
      cocoa.lastPointer = ang;
    } else {
      cocoa.lastPointer = null;
    }
    const mix = Math.min(1, cocoa.stirTurns / STIR_TURNS);
    interior.cocoa.setSpoon(true, -cocoa.stirAngle);
    interior.cocoa.setSwirl(-cocoa.stirAngle, 0.9 * (1 - mix));
    const bar = ui.cocoaBody.querySelector('.stir-bar span');
    if (bar) bar.style.width = `${(mix * 100).toFixed(0)}%`;
    if (mix >= 1) {
      interior.cocoa.setSpoon(false);
      interior.cocoa.setSwirl(0, 0);
      toast('Smooth and silky!');
      nextStep();
    }
  }
  interior.cocoa.setSteam(cocoa.step >= 2 ? 0.8 : 0);
}
function serveCocoa() {
  closeCocoa();
  // Steph picks up a copy of the finished mug, held out in front of her mitten
  const carried = interior.cocoa.mug.clone();
  carried.scale.setScalar(rig ? 1 / stephScale : 1);
  if (rig) {
    rig.handR.add(carried);
    carried.position.copy(MUG_HOLD);
  } else {
    body.add(carried);
    carried.position.set(-0.8, 1.2, 0.5);
  }
  state.mug = { mesh: carried, sips: 3, sipT: 99 };
  interior.cocoa.mug.reset();
  sfx.cabinDone();
  const n = cocoa.toppings.size;
  toast(n >= 3 ? 'The fanciest hot chocolate in Havenfall! Press E to sip.' : 'Mmm, hot chocolate! Press E to sip.');
}
// Mug geometry is in world metres (makeMug): the back of its rim meets her lips.
const MUG_HOLD = new THREE.Vector3(-0.04, -0.1, 0.17);
const SIP_DURATION = 1.8;
const MUG_LIP = new THREE.Vector3(0, 0.42, -0.22);
const mugTmp = new THREE.Vector3();
const mugRimOffset = new THREE.Vector3();
const mugHandQ = new THREE.Quaternion();
const mugBodyQ = new THREE.Quaternion();
const mugTiltQ = new THREE.Quaternion();
const mugTiltAxis = new THREE.Vector3(1, 0, 0);
function sipPose(time) {
  // Raise upright, settle at the lips, take a small sip, straighten, then lower.
  const lift = smooth(0, 0.45, time) * (1 - smooth(1.15, SIP_DURATION, time));
  const tilt = smooth(0.48, 0.7, time) * (1 - smooth(0.95, 1.12, time));
  return { lift, tilt };
}
function sipMug() {
  if (!state.mug || state.mug.sipT < SIP_DURATION) return;
  state.mug.sipT = 0;
  state.mug.sips -= 1;
  setTimeout(() => sfx.sip(), 700);
}
function updateMug(dt) {
  const m = state.mug;
  if (!m) return;
  m.sipT += dt;
  if (rig) {
    const { lift, tilt } = sipPose(m.sipT);
    // Cancel the hand/arm rotation first: a raised arm must not invert the mug.
    // Body orientation supplies her facing direction, independent of head bob.
    body.getWorldQuaternion(mugBodyQ);
    mugTiltQ.setFromAxisAngle(mugTiltAxis, -tilt * 0.28);
    mugBodyQ.multiply(mugTiltQ);
    rig.handR.getWorldQuaternion(mugHandQ);
    m.mesh.quaternion.copy(mugHandQ.invert()).multiply(mugBodyQ);
    m.mesh.position.copy(MUG_HOLD);
    if (lift > 0) {
      rig.head.localToWorld(mugTmp.set(0, 0.42, 0.49));
      rig.handR.worldToLocal(mugTmp);
      // Solve the base position from the rotated rim. The rim stays at her lips
      // throughout the drinking hold, rather than tipping across her chest.
      mugRimOffset.copy(MUG_LIP).multiply(m.mesh.scale).applyQuaternion(m.mesh.quaternion);
      mugTmp.sub(mugRimOffset);
      m.mesh.position.lerpVectors(MUG_HOLD, mugTmp, lift);
    }
  }
  if (m.sipT > SIP_DURATION && m.sips <= 0) {
    if (m.mesh.parent) m.mesh.parent.remove(m.mesh);
    state.mug = null;
    toast('All gone. Toasty warm inside and out!');
  }
}
function sipArmAngle() {
  const m = state.mug;
  if (!m) return null;
  const { lift } = sipPose(m.sipT);
  return { x: -0.6 - lift * 1.1, z: -0.12 + lift * 0.3 };
}

// ---------- hooks ----------
const hookGeo = new THREE.SphereGeometry(0.22, 12, 10);
const hookHitGeo = new THREE.SphereGeometry(0.85, 8, 6);
const hitMat = new THREE.MeshBasicMaterial({ visible: false });
const hookTargets = [];
cabins.forEach((cabin) => {
  cabin.hooks.forEach((hook) => {
    const mat = new THREE.MeshBasicMaterial({ color: 0xfff2c8, transparent: true, opacity: 0 });
    const mesh = new THREE.Mesh(hookGeo, mat);
    mesh.position.copy(hook.world);
    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: getGlowTexture(), color: 0xffe2a0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    halo.scale.setScalar(1.6);
    mesh.add(halo);
    const hit = new THREE.Mesh(hookHitGeo, hitMat);
    hit.userData = { cabin, hook };
    mesh.add(hit);
    scene.add(mesh);
    hook.mesh = mesh;
    hook.mat = mat;
    hook.halo = halo;
    hookTargets.push(hit);
  });
});

function hookReachable(hook) {
  return Math.hypot(hook.world.x - player.position.x, hook.world.z - player.position.z) < REACH;
}

function hookValidAsSecond(cabin, hook) {
  const f = state.firstHook;
  if (!f) return false;
  if (f.cabin !== cabin || f.hook === hook || f.hook.face !== hook.face) return false;
  if (f.hook.world.distanceTo(hook.world) < 1.5) return false;
  return !state.usedPairs.has(pairKey(f.hook, hook));
}

function pairKey(a, b) {
  return [a.id, b.id].sort().join('|');
}

let hovered = null;
function updateHooks(t) {
  const ready = state.strand.length >= STRAND_SIZE || state.firstHook;
  for (const cabin of cabins) {
    for (const hook of cabin.hooks) {
      let target = 0;
      if (ready) {
        const near = Math.hypot(hook.world.x - player.position.x, hook.world.z - player.position.z);
        if (state.firstHook) {
          if (hook === state.firstHook.hook) target = 1;
          else if (hookValidAsSecond(cabin, hook)) target = near < REACH ? 0.9 : 0.25;
        } else if (near < REACH + 10) {
          target = near < REACH ? 0.85 : 0.25;
        }
      }
      const isHover = hovered && hovered.hook === hook && target > 0;
      const pulse = 0.75 + Math.sin(t * 4 + hook.world.x) * 0.25;
      hook.mat.opacity += (target - hook.mat.opacity) * 0.2;
      hook.halo.material.opacity = hook.mat.opacity * pulse * (isHover ? 1 : 0.6);
      const s = isHover ? 1.6 : 1;
      hook.mesh.scale.lerp(new THREE.Vector3(s, s, s), 0.25);
      hook.mesh.visible = hook.mat.opacity > 0.02;
    }
  }
}

// ---------- strands ----------
class SagCurve extends THREE.Curve {
  constructor(a, b, sag) {
    super();
    this.a = a;
    this.b = b;
    this.sag = sag;
  }
  getPoint(t, target = new THREE.Vector3()) {
    target.lerpVectors(this.a, this.b, t);
    target.y -= this.sag * 4 * t * (1 - t);
    return target;
  }
}

function sagFor(a, b) {
  const horiz = Math.hypot(b.x - a.x, b.z - a.z);
  return 0.15 + horiz * 0.09;
}

const strands = [];

function bulbCountFor(a, b, colors) {
  return Math.max(colors.length, Math.round(a.distanceTo(b) / 0.8));
}

function placeBulbsOnCurve(bulbs, curve) {
  bulbs.forEach((b, i) => {
    curve.getPoint((i + 0.5) / bulbs.length, b.position);
    b.position.y -= 0.22;
  });
}

function hangStrand(cabin, h1, h2, colors, types = [], fromNet = false) {
  if (!fromNet) net.event({ k: 'cabin', cabin: cabin.index, a: cabin.hooks.indexOf(h1), b: cabin.hooks.indexOf(h2), colors, types });
  const curve = new SagCurve(h1.world.clone(), h2.world.clone(), sagFor(h1.world, h2.world));
  const group = new THREE.Group();
  const wire = new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 0.04, 5, false), wireMat);
  group.add(wire);
  const count = bulbCountFor(h1.world, h2.world, colors);
  const bulbs = [];
  for (let i = 0; i < count; i++) {
    const b = makeBulbMesh(colors[i % colors.length], 0.85, types[i % colors.length] || null);
    b.userData.glow.scale.setScalar(1.3);
    b.userData.phase = Math.random() * 6.28;
    b.userData.delay = i * 0.05;
    group.add(b);
    bulbs.push(b);
  }
  placeBulbsOnCurve(bulbs, curve);
  scene.add(group);
  const glitter = types.includes('glitter');
  const chase = types.includes('snow');
  strands.push({ group, bulbs, born: clock.elapsedTime, cabin, curve, wave: count * 0.05, glitter, chase, wire });
  if (glitter || chase) setTimeout(() => toast(glitter && chase ? 'Glitter and snowflake bulbs: this one sparkles AND chases!' : glitter ? 'This strand sparkles!' : 'Look, the lights chase along this strand!'), 1400);

  state.usedPairs.add(pairKey(h1, h2));
  cabin.strands += 1;
  cabin.pulseAt = clock.elapsedTime;
  cabin.pulseStrength = 1;
  if (!cabin.complete && cabin.strands >= STRANDS_PER_CABIN) {
    cabin.complete = true;
    cabin.completedAt = clock.elapsedTime;
    cabin.wreath.visible = true;
    cabin.pulseStrength = 2.2;
    goldenShower(cabin);
    villagers.appear(cabin, clock.elapsedTime + 1.2);
    sfx.cabinDone();
    toast(`✨ ${cabin.name} is glowing!`);
    fireworks(cabin.group.position.clone().add(new THREE.Vector3(0, 10, 0)), 2);
  } else {
    sfx.hang();
    const left = STRANDS_PER_CABIN - cabin.strands;
    toast(left > 0 ? `Strand hung! ${left} more to light up ${cabin.name}.` : 'Strand hung! Extra sparkle ✨');
  }
  updateProgressUI();
  if (cabins.every((c) => c.complete) && !tree.lit) lightTheTree();
}

const sparkGold = new THREE.Color(1, 0.86, 0.55);
function updateStrands(t) {
  for (const s of strands) {
    const age = t - s.born;
    // a spark runs along the wire just ahead of the light-up wave
    const front = age / s.wave;
    if (front <= 1.05) {
      const p = s.curve.getPoint(Math.min(1, front));
      burst(p, sparkGold, 3, 1.8);
    }
    // wrapped strands grow their wire around the tree as the lights come on
    if (s.reveal) {
      const total = s.wire.geometry.index.count;
      s.wire.geometry.setDrawRange(0, Math.min(total, Math.ceil((Math.min(1, front + 0.03) * total) / 6) * 6));
      if (front > 1.05) s.reveal = false;
    }
    for (const b of s.bulbs) {
      const ud = b.userData;
      const since = age - ud.delay;
      const k = THREE.MathUtils.clamp(since / 0.3, 0, 1);
      if (k > 0 && !ud.sparked) {
        ud.sparked = true;
        burst(b.position, ud.color, 7, 2.6);
      }
      // a one-time pop and flare as each bulb switches on, then a soft shimmer
      const flare = since > 0 ? Math.exp(-since * 3.5) : 0;
      const pop = since > 0 && since < 0.3 ? Math.sin((since / 0.3) * Math.PI) * 0.45 : 0;
      b.scale.setScalar(0.85 * (1 + pop));
      let tw = 0.93 + 0.07 * Math.sin(t * 1.4 + ud.phase);
      // snowflake bulbs: a soft pulse travels down the strand
      if (s.chase && k >= 1) tw *= 0.55 + 0.75 * Math.pow(Math.max(0, Math.sin(t * 4 - s.bulbs.indexOf(b) * 0.7)), 2);
      // glitter bulbs: random bulbs catch a glint
      if (s.glitter && k >= 1 && Math.random() < 0.012) {
        ud.glint = 1;
        burst(b.position, sparkGold, 3, 1.4);
      }
      ud.glint = Math.max(0, (ud.glint || 0) - 0.06);
      const level = 0.75 + k * 0.45;
      const boost = flare * 1.3 + ud.glint * 1.1;
      ud.mat.color.copy(ud.color).multiplyScalar(1.9 * level * tw * (1 + boost) * night);
      ud.glow.material.opacity = Math.min(1, (0.25 + 0.2 * k) * tw + 0.65 * flare + 0.4 * ud.glint) * night;
      ud.glow.scale.setScalar(1.3 + 1.4 * flare + 0.8 * ud.glint);
      if (ud.icon) ud.icon.material.rotation = t * 0.8;
    }
  }
}

// finishing a cabin: golden sparkles burst up around the roofline, a few at a time
function goldenShower(cabin) {
  const t0 = clock.elapsedTime;
  for (let i = 0; i < 14; i++) {
    const hook = cabin.hooks[Math.floor(Math.random() * cabin.hooks.length)];
    pendingFireworks.push({
      at: t0 + 0.15 + i * 0.09,
      pos: hook.world.clone().add(new THREE.Vector3(0, 0.5, 0)),
      color: i % 3 ? sparkGold : new THREE.Color(PALETTE[i % PALETTE.length]),
      n: 22,
      speed: 4,
    });
  }
}

function updateCabinGlow(dt, t) {
  for (const c of cabins) {
    const level = Math.min(1, c.strands / STRANDS_PER_CABIN);
    const flicker = 0.97 + Math.sin(t * 2.1 + c.index) * 0.015 + Math.sin(t * 3.3 + c.index * 2) * 0.015;
    // a warm swell right after each strand goes up, easing back to the steady glow
    const swell = c.pulseAt !== undefined ? Math.exp(-(t - c.pulseAt) * 1.6) * c.pulseStrength : 0;
    const targetWin = (0.05 + level * 2.4 * flicker + swell * 2.2) * night;
    c.windowMat.emissiveIntensity += (targetWin - c.windowMat.emissiveIntensity) * (1 - Math.exp(-dt * 3));
    for (const a of c.atticWindows) a.emissiveIntensity = 0.15 + c.windowMat.emissiveIntensity * 0.8;
    const targetLight = ((c.strands > 0 ? 6 + Math.min(c.strands, 4) * 9 : 0) * flicker + swell * 35) * night;
    c.light.intensity += (targetLight - c.light.intensity) * (1 - Math.exp(-dt * 3));
    const haloTarget = Math.min(0.6, level * 0.45 * flicker + swell * 0.25) * night * night;
    for (const halo of c.windowGlows) halo.material.opacity += (haloTarget - halo.material.opacity) * (1 - Math.exp(-dt * 3));
    if (c.wreath.visible) {
      const k = Math.min(1, (t - c.completedAt) / 0.6);
      c.wreath.scale.setScalar(Math.max(0.001, k * (1 + Math.sin(k * Math.PI) * 0.3)));
    }
  }
}

// ---------- the strand in flight ----------
// Phases: throwA (first end flies to hook A, unspooling from the coil) → dangling
// (strand hangs from hook A back to her hand as she walks) → throwB (other end flies
// to hook B) → settle (strand bounces into place) → hung for good.
const THROW_TIME = 0.5;
const SETTLE_TIME = 0.9;
let live = null;

function arc(from, to, k, height) {
  return new THREE.Vector3().lerpVectors(from, to, k).add(new THREE.Vector3(0, Math.sin(k * Math.PI) * height, 0));
}

function setLiveBulbs(n) {
  live.bulbs.forEach((b) => live.group.remove(b));
  live.bulbs = [];
  for (let i = 0; i < n; i++) {
    const b = makeBulbMesh(live.colors[i % live.colors.length], 0.7);
    b.userData.glow.scale.setScalar(1.2);
    // match the strand's "not yet lit" level so the hand-off is seamless
    b.userData.mat.color.copy(b.userData.color).multiplyScalar(1.9 * 0.75);
    b.userData.glow.material.opacity = 0.25;
    live.group.add(b);
    live.bulbs.push(b);
  }
}

function startThrowA(cabin, hook) {
  const group = new THREE.Group();
  scene.add(group);
  live = { cabin, hookA: hook, hookB: null, colors: [...state.strand], types: [...state.types], phase: 'throwA', t: 0, from: throwHandPosition(), group, wire: null, bulbs: [], sag: 0.5 };
  throwAnim.t = 0;
  state.faceTarget = hook.world;
  setLiveBulbs(live.colors.length);
  state.firstHook = { cabin, hook };
  sfx.throw();
  updateHint();
}

function startThrowB(hook) {
  live.hookB = hook;
  live.phase = 'throwB';
  live.t = 0;
  live.from = throwHandPosition();
  live.startSag = live.sag;
  throwAnim.t = 0;
  state.faceTarget = hook.world;
  setLiveBulbs(bulbCountFor(live.hookA.world, hook.world, live.colors));
  sfx.throw();
}

function cancelLive(message) {
  if (!live) return;
  scene.remove(live.group);
  if (live.wire) live.wire.geometry.dispose();
  live = null;
  state.firstHook = null;
  state.faceTarget = null;
  if (message) toast(message);
  updateHint();
}

function updateLive(dt) {
  if (!live) return;
  live.t += dt;
  const hand = handPosition();
  let a;
  let b;
  if (live.phase === 'throwA') {
    // the end stays in her throwing hand through the wind-up, then flies
    if (live.t < RELEASE) live.from = throwHandPosition();
    const k = THREE.MathUtils.clamp((live.t - RELEASE) / THROW_TIME, 0, 1);
    a = arc(live.from, live.hookA.world, 1 - Math.pow(1 - k, 2), 2.4);
    b = hand;
    live.sag = 0.3 + 0.4 * k;
    if (k >= 1) {
      live.phase = 'dangling';
      state.faceTarget = null;
      burst(live.hookA.world, new THREE.Color(0xffe2a0), 14, 2.5);
      sfx.hook();
    }
  } else if (live.phase === 'dangling') {
    a = live.hookA.world;
    b = hand;
    const target = 0.6 + a.distanceTo(b) * 0.07;
    live.sag += (target - live.sag) * (1 - Math.exp(-dt * 6));
    if (Math.hypot(a.x - player.position.x, a.z - player.position.z) > REACH + 10) {
      cancelLive('You walked too far. The strand slipped back into your coil.');
      return;
    }
  } else if (live.phase === 'throwB') {
    if (live.t < RELEASE) live.from = throwHandPosition();
    const k = THREE.MathUtils.clamp((live.t - RELEASE) / THROW_TIME, 0, 1);
    a = live.hookA.world;
    b = arc(live.from, live.hookB.world, 1 - Math.pow(1 - k, 2), 2);
    live.sag = THREE.MathUtils.lerp(live.startSag, sagFor(a, live.hookB.world), k);
    if (k >= 1) {
      live.phase = 'settle';
      state.faceTarget = null;
      live.t = 0;
      burst(live.hookB.world, new THREE.Color(0xffe2a0), 14, 2.5);
      sfx.hook();
    }
  } else {
    // settle: a damped bounce, then hand off to a permanent strand
    a = live.hookA.world;
    b = live.hookB.world;
    const s = live.t;
    live.sag = sagFor(a, b) * (1 + 0.7 * Math.exp(-s * 5) * Math.cos(s * 17));
    if (s >= SETTLE_TIME) {
      const { cabin, hookA, hookB, colors, types } = live;
      cancelLive();
      state.strand = [];
      state.types = [];
      hangStrand(cabin, hookA, hookB, colors, types);
      updateStrandUI();
      return;
    }
  }
  const curve = new SagCurve(a.clone(), b.clone(), live.sag);
  if (live.wire) {
    live.group.remove(live.wire);
    live.wire.geometry.dispose();
  }
  live.wire = new THREE.Mesh(new THREE.TubeGeometry(curve, 32, 0.035, 4, false), wireMat);
  live.group.add(live.wire);
  placeBulbsOnCurve(live.bulbs, curve);
}

// ---------- preview of where the strand will hang ----------
const previewGeo = new THREE.BufferGeometry().setFromPoints(new Array(32).fill(0).map(() => new THREE.Vector3()));
const previewMat = new THREE.LineDashedMaterial({ color: 0xffe0a0, dashSize: 0.35, gapSize: 0.2, transparent: true, opacity: 0.9 });
const preview = new THREE.Line(previewGeo, previewMat);
preview.frustumCulled = false;
preview.visible = false;
scene.add(preview);

function updatePreview() {
  const valid = live && live.phase === 'dangling' && hovered && hookValidAsSecond(hovered.cabin, hovered.hook);
  if (!valid) {
    preview.visible = false;
    return;
  }
  const a = live.hookA.world;
  const b = hovered.hook.world;
  const curve = new SagCurve(a, b, sagFor(a, b));
  const pts = curve.getPoints(31);
  const arr = previewGeo.attributes.position.array;
  pts.forEach((p, i) => {
    arr[i * 3] = p.x;
    arr[i * 3 + 1] = p.y;
    arr[i * 3 + 2] = p.z;
  });
  previewGeo.attributes.position.needsUpdate = true;
  preview.computeLineDistances();
  previewMat.opacity = 0.7;
  preview.visible = true;
}

// ---------- sparkle particles ----------
const SPARKS = 1600;
const sparkPos = new Float32Array(SPARKS * 3);
const sparkCol = new Float32Array(SPARKS * 3);
const sparkVel = new Float32Array(SPARKS * 3);
const sparkLife = new Float32Array(SPARKS);
let sparkHead = 0;
const sparkGeo = new THREE.BufferGeometry();
sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
sparkGeo.setAttribute('color', new THREE.BufferAttribute(sparkCol, 3));
const sparks = new THREE.Points(
  sparkGeo,
  new THREE.PointsMaterial({ size: 0.45, map: getGlowTexture(), vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
);
sparks.frustumCulled = false;
scene.add(sparks);
for (let i = 0; i < SPARKS; i++) sparkPos[i * 3 + 1] = -999;

function burst(pos, color, n, speed, gravity = 6) {
  for (let k = 0; k < n; k++) {
    const i = sparkHead;
    sparkHead = (sparkHead + 1) % SPARKS;
    sparkPos[i * 3] = pos.x;
    sparkPos[i * 3 + 1] = pos.y;
    sparkPos[i * 3 + 2] = pos.z;
    const v = new THREE.Vector3().randomDirection().multiplyScalar(speed * (0.4 + Math.random() * 0.6));
    sparkVel[i * 3] = v.x;
    sparkVel[i * 3 + 1] = v.y + speed * 0.3;
    sparkVel[i * 3 + 2] = v.z;
    sparkLife[i] = 1;
    sparkCol[i * 3] = color.r * 1.5;
    sparkCol[i * 3 + 1] = color.g * 1.5;
    sparkCol[i * 3 + 2] = color.b * 1.5;
  }
  sparks.userData.gravity = gravity;
}
function updateSparks(dt) {
  for (let i = 0; i < SPARKS; i++) {
    if (sparkLife[i] <= 0) continue;
    sparkLife[i] -= dt * 0.9;
    sparkVel[i * 3 + 1] -= 6 * dt;
    sparkPos[i * 3] += sparkVel[i * 3] * dt;
    sparkPos[i * 3 + 1] += sparkVel[i * 3 + 1] * dt;
    sparkPos[i * 3 + 2] += sparkVel[i * 3 + 2] * dt;
    const fade = Math.max(0, sparkLife[i]);
    sparkCol[i * 3] *= 0.985;
    sparkCol[i * 3 + 1] *= 0.985;
    sparkCol[i * 3 + 2] *= 0.985;
    if (fade <= 0) sparkPos[i * 3 + 1] = -999;
  }
  sparkGeo.attributes.position.needsUpdate = true;
  sparkGeo.attributes.color.needsUpdate = true;
}

const pendingFireworks = [];
function fireworks(center, rounds) {
  for (let r = 0; r < rounds * 3; r++) {
    pendingFireworks.push({
      at: clock.elapsedTime + r * 0.45,
      pos: center.clone().add(new THREE.Vector3((Math.random() - 0.5) * 12, Math.random() * 5, (Math.random() - 0.5) * 12)),
      color: new THREE.Color(PALETTE[Math.floor(Math.random() * PALETTE.length)]),
    });
  }
}
function updateFireworks(t) {
  for (let i = pendingFireworks.length - 1; i >= 0; i--) {
    if (pendingFireworks[i].at <= t) {
      const f = pendingFireworks[i];
      burst(f.pos, f.color, f.n || 70, f.speed || 9);
      pendingFireworks.splice(i, 1);
    }
  }
}

// ---------- the grand tree finale ----------
function lightTheTree() {
  tree.lit = true;
  tree.litAt = clock.elapsedTime;
  sfx.finale();
  fireworks(new THREE.Vector3(0, 22, 0), 5);
  setTimeout(celebrate, 1800);
}

// ---------- the big celebration once every cabin is lit ----------
const celebration = createCelebration({ scene, glowTexture: getGlowTexture(), sfx, camera });
let celebrationTimers = [];
function celebrate() {
  // only take over the camera when she's outside and free to watch
  const watch = state.playing && !state.inside && !state.cocoaActive && !state.dressing && !state.angel;
  const t = clock.elapsedTime;
  celebrationTimers.forEach(clearTimeout);
  celebrationTimers = [];
  ui.finale.classList.add('hidden');
  celebration.start(t, cabins.map((c) => c.group.position.clone()));
  villagers.cheer(t, celebration.length);
  celebrationTimers.push(setTimeout(() => santa.fly(), 8000));
  if (watch) {
    state.celebrating = true;
    celebration.beginFlight(camera, camTarget);
    document.body.classList.add('celebrating');
    ui.celebrateBanner.classList.remove('show');
    void ui.celebrateBanner.offsetWidth;
    ui.celebrateBanner.classList.add('show');
  }
  celebrationTimers.push(setTimeout(endCelebration, (celebration.length - 1.5) * 1000));
}
function endCelebration() {
  celebrationTimers.forEach(clearTimeout);
  celebrationTimers = [];
  if (state.celebrating) {
    state.celebrating = false;
    document.body.classList.remove('celebrating');
    ui.celebrateBanner.classList.remove('show');
    camDist = 0.3; // ease back out to her from close in, past anything in the way
  }
  state.finaleShown = true;
  ui.finale.classList.remove('hidden');
}
// any key or click skips the fly-around; the fireworks keep going
function skipCelebration(e) {
  if (!state.celebrating) return;
  e.preventDefault?.();
  e.stopPropagation?.();
  endCelebration();
}
window.addEventListener('keydown', skipCelebration, true);
window.addEventListener('pointerdown', skipCelebration, true);
// the cabins' lights swell one after another, round and round the village
function updateCelebration(dt, t) {
  celebration.update(dt, t);
  const local = t - celebration.startedAt;
  if (local > 0 && local < celebration.length && celebration.startedAt > 0) {
    const step = Math.floor(local / 0.45);
    if (step !== updateCelebration.step) {
      updateCelebration.step = step;
      const c = cabins[step % cabins.length];
      c.pulseAt = t;
      c.pulseStrength = 1.6;
    }
  }
}
// the great tree's lights glow softly from the start, then blaze for the finale
for (const b of tree.bulbs) {
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: getGlowTexture(), color: b.userData.color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  glow.scale.setScalar(1.5);
  b.add(glow);
  b.userData.glow = glow;
}
// the great tree's star glows brightly all the time, with a big soft halo
const greatHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: getGlowTexture(), color: 0xffd27a, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
greatHalo.scale.setScalar(9);
tree.star.add(greatHalo);
const greatStarLight = new THREE.PointLight(0xffd8a0, 30, 30, 1.4);
tree.star.add(greatStarLight);
// (deferred: the ornament makers are defined further down the file)
queueMicrotask(() => {
  const kinds = ['red', 'gold', 'blue', 'cane', 'flake'];
  for (let i = 0; i < 34; i++) {
    const h = 0.08 + (i / 34) * 0.78;
    const y = 2.2 + 15.6 * h;
    const a = i * 2.39996;
    const r = 6.4 * (1 - h) * 0.95 + 0.2;
    const o = makeOrnament(kinds[i % kinds.length]);
    o.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
    o.rotation.y = Math.atan2(Math.cos(a), Math.sin(a));
    o.scale.setScalar(ORN_SCALE * 1.25);
    scene.add(o);
  }
});
function updateTree(t) {
  const age = tree.lit ? t - tree.litAt : -1;
  tree.bulbs.forEach((b, i) => {
    const tw = 0.9 + 0.1 * Math.sin(t * 1.4 + b.userData.phase);
    const blazing = tree.lit && age > i * 0.03;
    const level = blazing ? 2.4 : 1.25;
    b.material.color.copy(b.userData.color).multiplyScalar(level * tw * night);
    b.userData.glow.material.opacity = (blazing ? 0.6 : 0.32) * tw * night;
    b.userData.glow.scale.setScalar(blazing ? 1.9 : 1.4);
  });
  greatHalo.material.opacity = 0.75 + Math.sin(t * 1.8) * 0.15;
  greatStarLight.intensity = 30 * night;
  if (!tree.lit) {
    tree.starMat.color.setRGB(3.2, 2.5, 0.9); // the star is always shining
    tree.star.rotation.y = t * 0.6;
    return;
  }
  const k = Math.min(1, Math.max(0, age - 2.5));
  tree.starMat.color.setRGB(3.2 + k, 2.5 + k * 0.6, 0.9 + k * 0.2);
  tree.star.rotation.y = t * 0.6;
  tree.light.intensity = 40 * Math.min(1, age / 3) * night;
}

// ---------- HUD ----------
function updateStrandUI() {
  strandBulbs.forEach((g, i) => {
    const c = state.strand[i];
    g.style.setProperty('--c', c || 'transparent');
    g.classList.toggle('lit', Boolean(c));
    g.classList.toggle('special', Boolean(state.types[i]));
  });
  ui.count.textContent = `${state.strand.length}/${STRAND_SIZE}`;
  updateHint();
}
function updateHint() {
  const n = state.strand.length;
  let text;
  if (state.selectedOrnament) text = `Click a tree to hang a ${ORNAMENTS[state.selectedOrnament].label} (Esc to put it away)`;
  else if (state.firstHook) text = 'Now click a second hook on the same side (Esc to reel it back in)';
  else if (n >= STRAND_SIZE) text = "Strand's full! Click a cabin hook, or walk up to a pine and press E to wrap it";
  else if (n === 0) text = 'Walk over the glowing bulbs in the snow';
  else text = `${STRAND_SIZE - n} more bulb${STRAND_SIZE - n === 1 ? '' : 's'} to fill your strand`;
  ui.hint.textContent = text;
}
function updateProgressUI() {
  const done = cabins.filter((c) => c.complete).length;
  ui.progressText.textContent = `${done} of ${cabins.length} cabins lit`;
  [...ui.progress.children].forEach((icon, i) => {
    const c = cabins[i];
    icon.style.setProperty('--glow', Math.min(1, c.strands / STRANDS_PER_CABIN));
    icon.classList.toggle('done', c.complete);
  });
}
updateStrandUI();
updateProgressUI();


// ---------- decorating pine trees ----------
// Any pine can be wrapped with lights (two strands: lower half, then upper half). A fully
// wrapped tree gets a star on top and rewards a handful of ornaments, which can then be
// stuck onto any tree, the great tree included.
const TREE_STRANDS = 1;
const pines = world.forest.trees;
const grandPine = { grand: true, x: 0, z: 0, s: 1, sx: 1 };
const treeProxyGeo = new THREE.ConeGeometry(1, 1, 12, 1, true);
const treeTargets = [];
function treeShape(t) {
  return t.grand ? { baseY: 2.2, height: 15.6, radius: 6.4 } : { baseY: 0.85 * t.s, height: 6.05 * t.s, radius: 2.75 * t.sx };
}
// how far the boughs reach out at height y. Pines are stacked tiers that each flare
// out at their bottom edge, so follow the tiers (plus their ragged tips) rather than
// a smooth cone, or lights and ornaments end up buried in the branches.
function radiusAt(t, y) {
  const sh = treeShape(t);
  if (t.grand) return Math.max(0.15, sh.radius * (1 - (y - sh.baseY) / sh.height));
  const yy = y / t.s;
  let r = 0.12;
  for (const tier of world.forest.tiers) {
    const k = (yy - (tier.y - tier.h / 2)) / tier.h;
    if (k >= 0 && k <= 1) r = Math.max(r, tier.r * (1 - k));
  }
  return r * 1.1 * t.sx;
}
for (const t of [...pines, grandPine]) {
  t.lightStrands = 0;
  t.decorated = false;
  const sh = treeShape(t);
  const proxy = new THREE.Mesh(treeProxyGeo, hitMat);
  proxy.scale.set(sh.radius, sh.height, sh.radius);
  proxy.position.set(t.x, sh.baseY + sh.height / 2, t.z);
  proxy.userData.tree = t;
  scene.add(proxy);
  treeTargets.push(proxy);
}

function pickTree() {
  raycaster.setFromCamera(mouse, camera);
  const hit = raycaster.intersectObjects(treeTargets, false)[0];
  return hit ? { tree: hit.object.userData.tree, point: hit.point } : null;
}
function treeReachable(t) {
  return Math.hypot(t.x - player.position.x, t.z - player.position.z) - treeShape(t).radius < REACH - 4;
}

// a spiral that winds up one band of the tree, starting on Steph's side
class WrapCurve extends THREE.Curve {
  constructor(tree, band, startAngle) {
    super();
    const sh = treeShape(tree);
    this.tree = tree;
    // every strand winds from the bottom boughs right up to the tip; the second one
    // starts half a turn round so the two spirals interleave
    this.y0 = sh.baseY + sh.height * 0.05;
    this.y1 = sh.baseY + sh.height * 0.9;
    this.a0 = startAngle + band * Math.PI;
    this.turns = 5;
    this.lift = band * 0.06;
  }
  getPoint(u, target = new THREE.Vector3()) {
    const y = this.y0 + (this.y1 - this.y0) * u + this.lift;
    const r = radiusAt(this.tree, y) + 0.1;
    const a = this.a0 + u * this.turns * Math.PI * 2;
    return target.set(this.tree.x + Math.cos(a) * r, y, this.tree.z + Math.sin(a) * r);
  }
}

const wraps = []; // strand ends in flight toward a tree
function wrapTree(tree, t) {
  if (tree.grand) {
    toast('The great tree has its own lights. Try one of the pines!');
    sfx.error();
    return;
  }
  if (tree.lightStrands >= TREE_STRANDS) {
    toast('This tree is all wrapped up. Hang some ornaments on it!');
    sfx.error();
    return;
  }
  if (!treeReachable(tree)) {
    toast('Walk a little closer to that tree.');
    sfx.error();
    return;
  }
  const startAngle = Math.atan2(player.position.z - tree.z, player.position.x - tree.x);
  const curve = new WrapCurve(tree, tree.lightStrands, startAngle);
  tree.lightStrands += 1; // reserve the band now so double-clicks don't stack
  const colors = [...state.strand];
  const types = [...state.types];
  state.strand = [];
  state.types = [];
  updateStrandUI();
  throwAnim.t = 0;
  state.faceTarget = new THREE.Vector3(tree.x, 0, tree.z);
  sfx.throw();
  const flyer = makeBulbMesh(colors[0], 0.75, types[0] || null);
  flyer.visible = false;
  scene.add(flyer);
  wraps.push({ tree, curve, colors, types, flyer, at: t + RELEASE, from: null, t: 0 });
  net.event({ k: 'tree', tree: pines.indexOf(tree), band: tree.lightStrands - 1, a0: startAngle, colors, types });
}
function updateWraps(dt, t) {
  for (let i = wraps.length - 1; i >= 0; i--) {
    const w = wraps[i];
    if (t < w.at) continue;
    if (!w.from) {
      w.from = throwHandPosition();
      w.flyer.visible = true;
    }
    w.t += dt;
    const k = Math.min(1, w.t / 0.45);
    w.flyer.position.copy(arc(w.from, w.curve.getPoint(0), 1 - Math.pow(1 - k, 2), 2));
    if (k >= 1) {
      scene.remove(w.flyer);
      wraps.splice(i, 1);
      state.faceTarget = null;
      sfx.hook();
      hangTreeStrand(w.tree, w.curve, w.colors, w.types);
    }
  }
}

function hangTreeStrand(tree, curve, colors, types, fromNet = false) {
  const group = new THREE.Group();
  const wire = new THREE.Mesh(new THREE.TubeGeometry(curve, 160, 0.04, 5, false), wireMat);
  wire.geometry.setDrawRange(0, 0);
  group.add(wire);
  const count = Math.max(colors.length, Math.round(curve.getLength() / 0.75));
  const bulbs = [];
  const wave = 1.6;
  for (let i = 0; i < count; i++) {
    const b = makeBulbMesh(colors[i % colors.length], 0.8, types[i % colors.length] || null);
    b.userData.glow.scale.setScalar(1.3);
    b.userData.phase = Math.random() * 6.28;
    b.userData.delay = ((i + 0.5) / count) * wave;
    group.add(b);
    bulbs.push(b);
  }
  placeBulbsOnCurve(bulbs, curve);
  scene.add(group);
  const glitter = types.includes('glitter');
  const chase = types.includes('snow');
  strands.push({ group, bulbs, born: clock.elapsedTime, curve, wave, glitter, chase, wire, reveal: true });
  sfx.hang();
  if (tree.lightStrands >= TREE_STRANDS) {
    setTimeout(() => finishTree(tree, !fromNet), wave * 1000);
  } else {
    toast('Lights wrapped!');
  }
}

const starShape = new THREE.Shape();
for (let i = 0; i < 10; i++) {
  const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
  const rr = i % 2 === 0 ? 0.55 : 0.24;
  if (i === 0) starShape.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
  else starShape.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
}
const treeStarGeo = new THREE.ExtrudeGeometry(starShape, { depth: 0.14, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 1 });
treeStarGeo.center();
const toppers = [];

function finishTree(tree, reward = true) {
  tree.decorated = true;
  const sh = treeShape(tree);
  const star = new THREE.Mesh(treeStarGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.9, 0.7) }));
  star.position.set(tree.x, sh.baseY + sh.height + 0.3, tree.z);
  star.scale.setScalar(0.001);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: getGlowTexture(), color: 0xffd27a, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
  halo.scale.setScalar(4.2);
  star.add(halo);
  scene.add(star);
  toppers.push({ star, halo, born: clock.elapsedTime });
  // the tree comes with a first handful of ornaments already hung
  const kindsAuto = Object.keys(ORNAMENTS);
  for (let i = 0; i < 7; i++) {
    const h = 0.15 + (i / 7) * 0.65;
    const y = sh.baseY + sh.height * h;
    const a = i * 2.4 + Math.random() * 0.5;
    const r = radiusAt(tree, y);
    const o = makeOrnament(kindsAuto[i % kindsAuto.length]);
    ornamentSpot({ tree, point: new THREE.Vector3(tree.x + Math.cos(a) * r, y, tree.z + Math.sin(a) * r) }, o);
    scene.add(o);
    placed.push({ o, born: clock.elapsedTime + 0.4 + i * 0.15, swing: 1 });
  }
  // sparkles spiral up the tree
  for (let i = 0; i < 16; i++) {
    const y = sh.baseY + (sh.height * i) / 16;
    const a = i * 1.3;
    const r = radiusAt(tree, y);
    pendingFireworks.push({
      at: clock.elapsedTime + i * 0.06,
      pos: new THREE.Vector3(tree.x + Math.cos(a) * r, y, tree.z + Math.sin(a) * r),
      color: i % 3 ? sparkGold : new THREE.Color(PALETTE[i % PALETTE.length]),
      n: 14,
      speed: 3,
    });
  }
  sfx.cabinDone();
  if (!reward) {
    toast('Your friend finished decorating a tree!');
    return;
  }
  // reward: a handful of ornaments
  const kinds = Object.keys(ORNAMENTS);
  const got = {};
  for (let i = 0; i < 5; i++) {
    const k = kinds[Math.floor(Math.random() * kinds.length)];
    state.ornaments[k] += 1;
    got[k] = (got[k] || 0) + 1;
  }
  updateOrnamentUI();
  ui.tray.classList.remove('hidden');
  toast(`🌲 Tree decorated! You got ${Object.entries(got).map(([k, n]) => `${n} ${ORNAMENTS[k].label}${n > 1 ? 's' : ''}`).join(', ')}.`);
  if (!state.selectedOrnament) setTimeout(() => toast('Open your inventory (I), choose a decoration, then click a tree to hang it.'), 3200);
}

function updateToppers(t) {
  for (const tp of toppers) {
    const k = Math.min(1, (t - tp.born) / 0.5);
    tp.star.scale.setScalar(Math.max(0.001, k * (1 + Math.sin(k * Math.PI) * 0.4)));
    tp.star.rotation.y = t * 0.8;
    tp.star.material.color.setRGB(2.6 * night + 0.8, 2.1 * night + 0.6, 0.8 * night + 0.25);
    tp.halo.material.opacity = (0.55 + Math.sin(t * 2.2) * 0.12) * (0.5 + night * 0.5);
  }
}

// ---------- ornaments ----------
function stripeTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#fbf6ef';
  g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#d42a36';
  for (let i = -64; i < 128; i += 22) {
    g.beginPath();
    g.moveTo(i, 0);
    g.lineTo(i + 11, 0);
    g.lineTo(i + 11 + 64, 64);
    g.lineTo(i + 64, 64);
    g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 1);
  return tex;
}
const caneTex = stripeTexture();
const capGold = new THREE.MeshStandardMaterial({ color: 0xd9b24f, metalness: 0.8, roughness: 0.3 });
const ORNAMENTS = {
  red: { label: 'red bauble', color: 0xd62a3a },
  gold: { label: 'gold bauble', color: 0xf2c14e },
  blue: { label: 'blue bauble', color: 0x3d7be0 },
  cane: { label: 'candy cane' },
  flake: { label: 'snowflake' },
};
function makeOrnament(kind) {
  const g = new THREE.Group(); // origin = where it hooks onto the branch
  if (ORNAMENTS[kind].color) {
    const ball = new THREE.Mesh(
      new THREE.SphereGeometry(0.3, 20, 16),
      new THREE.MeshStandardMaterial({ color: ORNAMENTS[kind].color, metalness: 0.55, roughness: 0.18 }),
    );
    ball.position.y = -0.42;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.1, 10), capGold);
    cap.position.y = -0.1;
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.015, 6, 12), capGold);
    loop.position.y = -0.02;
    // a painted band around the middle
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.025, 6, 24), new THREE.MeshStandardMaterial({ color: 0xfff6e0, metalness: 0.3, roughness: 0.4 }));
    band.rotation.x = Math.PI / 2;
    band.position.y = -0.42;
    g.add(ball, cap, loop, band);
  } else if (kind === 'cane') {
    const pts = [];
    for (let i = 0; i <= 12; i++) {
      const a = (i / 12) * Math.PI;
      pts.push(new THREE.Vector3(0.14 - Math.cos(a) * 0.14, Math.sin(a) * 0.14, 0));
    }
    pts.reverse();
    pts.push(new THREE.Vector3(0.28, -0.75, 0));
    const curve = new THREE.CatmullRomCurve3(pts);
    const cane = new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 0.055, 8, false), new THREE.MeshStandardMaterial({ map: caneTex, roughness: 0.35 }));
    cane.position.set(-0.14, -0.12, 0);
    g.add(cane);
  } else {
    const ice = new THREE.MeshStandardMaterial({ color: 0xf2faff, emissive: 0x9fd8ff, emissiveIntensity: 0.5, roughness: 0.3, metalness: 0.2 });
    const flake = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.7, 0.04), ice);
      arm.rotation.z = (i / 3) * Math.PI;
      flake.add(arm);
      for (const s of [-1, 1]) {
        const tip = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), ice);
        tip.position.set(-Math.sin(arm.rotation.z) * 0.35 * s, Math.cos(arm.rotation.z) * 0.35 * s, 0);
        flake.add(tip);
      }
    }
    flake.position.y = -0.42;
    g.add(flake);
  }
  g.traverse((o) => {
    if (o.isMesh) o.castShadow = true;
  });
  return g;
}

const ORN_SCALE = 1.7; // big enough to read next to the glowing bulbs
const placed = [];
let ghost = null;
let ghostKind = null;
function setGhost(kind) {
  if (ghost) scene.remove(ghost);
  ghost = null;
  ghostKind = kind;
  if (!kind) return;
  ghost = makeOrnament(kind);
  ghost.traverse((o) => {
    if (o.isMesh) {
      o.material = o.material.clone();
      o.material.transparent = true;
      o.material.opacity = 0.55;
      o.castShadow = false;
    }
  });
  ghost.visible = false;
  ghost.scale.setScalar(ORN_SCALE);
  scene.add(ghost);
}
function ornamentSpot(hit, target) {
  // hang it on the outside of the boughs at that height, facing outward
  const out = new THREE.Vector3(hit.point.x - hit.tree.x, 0, hit.point.z - hit.tree.z).normalize();
  const r = hit.tree.grand ? Math.hypot(hit.point.x - hit.tree.x, hit.point.z - hit.tree.z) + 0.05 : radiusAt(hit.tree, hit.point.y) + 0.05;
  target.position.set(hit.tree.x + out.x * r, hit.point.y, hit.tree.z + out.z * r);
  target.rotation.set(0, Math.atan2(out.x, out.z), 0);
}
function selectOrnament(kind) {
  if (kind && state.ornaments[kind] <= 0) {
    toast(`You don't have any ${ORNAMENTS[kind].label}s yet. Decorate a tree to earn more.`);
    return;
  }
  state.selectedOrnament = state.selectedOrnament === kind ? null : kind;
  if (state.selectedOrnament) state.snowPart = null;
  setGhost(state.selectedOrnament);
  updateOrnamentUI();
  updateHint();
}
function placeOrnament(hit) {
  const kind = state.selectedOrnament;
  if (!kind || state.ornaments[kind] <= 0) return;
  if (!treeReachable(hit.tree)) {
    toast('Walk a little closer to that tree.');
    sfx.error();
    return;
  }
  const o = makeOrnament(kind);
  ornamentSpot(hit, o);
  scene.add(o);
  placed.push({ o, born: clock.elapsedTime, swing: 1 });
  net.event({ k: 'ornament', kind, tree: hit.tree.grand ? -1 : pines.indexOf(hit.tree), p: [hit.point.x, hit.point.y, hit.point.z] });
  state.ornaments[kind] -= 1;
  sfx.pickup(placed.length % 8);
  burst(o.position, sparkGold, 8, 1.6);
  if (state.ornaments[kind] <= 0) {
    state.selectedOrnament = null;
    setGhost(null);
  }
  updateOrnamentUI();
  updateHint();
}
function updateOrnaments(t, hit) {
  for (const p of placed) {
    const age = t - p.born;
    const k = Math.max(0, Math.min(1, age / 0.3));
    p.o.scale.setScalar(Math.max(0.001, ORN_SCALE * k * (1 + Math.sin(k * Math.PI) * 0.35)));
    p.o.rotation.z = Math.sin(age * 6) * 0.35 * Math.exp(-age * 1.6); // settles from a little swing
  }
  if (ghost) {
    ghost.visible = Boolean(hit);
    if (hit) ornamentSpot(hit, ghost);
  }
}

// ---------- input ----------
const raycaster = new THREE.Raycaster();
const mouse = new THREE.Vector2(-10, -10);
const drag = { down: false, moved: false, x: 0, y: 0, id: null };

function pickHook() {
  raycaster.setFromCamera(mouse, camera);
  const visibleTargets = hookTargets.filter((h) => h.parent.visible);
  const hit = raycaster.intersectObjects(visibleTargets, false)[0];
  return hit ? hit.object.userData : null;
}

function onClick() {
  if (!state.playing || state.photo || keepsakeCollection.isOpen) return;
  if (state.snowPart) {
    if (!placeSnowPart()) toast('Click on your snowman to put it on him.');
    return;
  }
  if (state.selectedOrnament) {
    const hit = pickTree();
    if (hit) placeOrnament(hit);
    return;
  }
  const target = pickHook();
  if (!target) {
    const hit = !live && state.strand.length >= STRAND_SIZE ? pickTree() : null;
    if (hit) wrapTree(hit.tree, clock.elapsedTime);
    return;
  }
  const { cabin, hook } = target;
  if (!hookReachable(hook)) {
    toast('Walk a little closer to reach that hook.');
    sfx.error();
    return;
  }
  if (!live) {
    if (state.strand.length < STRAND_SIZE) {
      toast(`Fill your strand first (${state.strand.length}/${STRAND_SIZE}).`);
      sfx.error();
      return;
    }
    startThrowA(cabin, hook);
    return;
  }
  if (live.phase !== 'dangling') return; // a throw is already in the air
  if (hook === live.hookA) {
    cancelHang();
    return;
  }
  if (!hookValidAsSecond(cabin, hook)) {
    sfx.error();
    if (cabin !== state.firstHook.cabin) toast('Both ends need to be on the same cabin.');
    else if (hook.face !== state.firstHook.hook.face) toast('Pick a hook on the same side of the cabin.');
    else toast('A strand already hangs there. Try another pair of hooks.');
    return;
  }
  startThrowB(hook);
}

function cancelHang() {
  if (!live || (live.phase !== 'dangling' && live.phase !== 'throwA')) return;
  cancelLive('Strand reeled back into your coil.');
}

function setMouse(e) {
  mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
  mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
}

canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerdown', (e) => {
  sfx.unlock();
  setMouse(e);
  if (e.button === 2) {
    cancelHang();
    return;
  }
  drag.down = true;
  drag.moved = false;
  drag.x = e.clientX;
  drag.y = e.clientY;
  drag.id = e.pointerId;
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
  setMouse(e);
  if (!drag.down || e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.x;
  const dy = e.clientY - drag.y;
  if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
  if (drag.moved) {
    orbit.yaw -= dx * 0.005;
    orbit.pitch = THREE.MathUtils.clamp(orbit.pitch + dy * 0.004, 0.06, 1.25);
  }
  drag.x = e.clientX;
  drag.y = e.clientY;
});
canvas.addEventListener('pointerup', (e) => {
  if (e.pointerId !== drag.id) return;
  canvas.releasePointerCapture(e.pointerId);
  drag.down = false;
  setMouse(e);
  if (!drag.moved) onClick();
});
canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    const maxD = state.photo ? 48 : state.inside ? 12 : 32;
    // multiplicative steps feel even at every distance, for mouse wheels and trackpads alike
    const step = Math.exp(THREE.MathUtils.clamp(e.deltaY, -120, 120) * 0.0022);
    orbit.zoomTarget = THREE.MathUtils.clamp((orbit.zoomTarget ?? orbit.dist) * step, state.photo ? 2 : 2.5, maxD);
  },
  { passive: false },
);

const keyMap = { w: 'f', arrowup: 'f', s: 'b', arrowdown: 'b', a: 'l', arrowleft: 'l', d: 'r', arrowright: 'r' };
window.addEventListener('keydown', (e) => {
  if (keepsakeCollection.isOpen) return;
  const k = e.key.toLowerCase();
  if (k === 'i' && state.playing && !state.cocoaActive && !state.dressing) {
    e.preventDefault(); keepsakeCollection.open(); return;
  }
  if (keyMap[k]) {
    move[keyMap[k]] = 1;
    e.preventDefault();
  } else if (k === 'shift') move.sprint = true;
  else if (k === ' ' && state.playing) {
    if (state.cocoaActive) stopNeedle();
    else if (state.onGround) vy = 10;
    e.preventDefault();
  } else if (k === 'q' && state.playing) dropBulb();
  else if (k === 'escape') {
    if (state.cocoaActive) closeCocoa();
    else if (state.photo) setPhotoMode(false);
    else if (state.selectedOrnament) selectOrnament(state.selectedOrnament);
    else cancelHang();
  } else if (k === 'm') toggleMusic();
  else if (k === 'f') throwSnowball(clock.elapsedTime);
  else if ((k === 'e' || k === ' ') && state.cocoaActive && COCOA_STEPS[cocoa.step] === 'heat') stopNeedle();
  else if (k === 'e' && promptAction && state.playing) promptAction();
  else if (k === 'p') setPhotoMode(!state.photo);
  else if (k === 'enter' && state.photo) takePhoto();
  else if (['1', '2', '3', '4', '5'].includes(k) && state.playing && !state.photo) {
    const kind = Object.keys(ORNAMENTS)[Number(k) - 1];
    if (state.ornaments[kind] > 0 || state.selectedOrnament === kind) selectOrnament(kind);
  }
});
window.addEventListener('keyup', (e) => {
  const k = e.key.toLowerCase();
  if (keyMap[k]) move[keyMap[k]] = 0;
  else if (k === 'shift') move.sprint = false;
});
window.addEventListener('blur', () => Object.assign(move, { f: 0, b: 0, l: 0, r: 0, sprint: false }));

// the music: one long Christmas mix, played from the music ornament's little card
const villageTune = document.getElementById('village-tune');
const musicSeek = document.getElementById('music-seek');
const musicPos = document.getElementById('music-pos');
const musicLen = document.getElementById('music-len');
const fmtTime = (s) => (Number.isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '--:--');
function setVillageTune(on) {
  const playing = setMusic(on);
  villageTune.dataset.on = playing ? '1' : '0';
  villageTune.textContent = playing ? '❚❚' : '▶';
  villageTune.setAttribute('aria-label', playing ? 'Pause the music' : 'Play the music');
  paintMusicButton();
}
{
  const el = getMusic();
  const tick = () => {
    musicLen.textContent = fmtTime(el.duration);
    musicPos.textContent = fmtTime(el.currentTime);
    if (el.duration && !musicSeek.matches(':active')) musicSeek.value = String(Math.round((el.currentTime / el.duration) * 1000));
  };
  el.addEventListener('timeupdate', tick);
  el.addEventListener('loadedmetadata', tick);
  musicSeek.addEventListener('input', () => {
    if (el.duration) el.currentTime = (Number(musicSeek.value) / 1000) * el.duration;
    tick();
  });
  // keyboard focus on the slider shouldn't walk Steph around
  musicSeek.addEventListener('keydown', (e) => e.stopPropagation());
}
villageTune.addEventListener('click', () => setVillageTune(villageTune.dataset.on !== '1'));
function autoStartMusic() {
  setMusicMode('open');
}
// the music ornament has three modes: 'open' (card showing, music on),
// 'playing' (card tucked away, music still on) and 'stop' (silence)
let musicMode = 'stop';
function paintMusicButton() {
  const on = isMusicOn();
  const shown = on ? musicMode : 'stop';
  ui.music.classList.toggle('off', !on);
  ui.music.classList.toggle('playing', shown === 'playing');
  ui.music.setAttribute('aria-pressed', String(on));
  const label = !on ? 'Music off: play it (M)' : musicMode === 'open' ? 'Music on: hide the player (M)' : 'Music playing: stop it (M)';
  ui.music.setAttribute('aria-label', label);
  ui.music.title = label;
}
function setMusicMode(mode) {
  musicMode = mode;
  ui.spotify.classList.toggle('hidden', mode !== 'open');
  setVillageTune(mode !== 'stop');
}
// click cycles: open → playing → stop → open
function toggleMusic(force) {
  if (force === false) return setMusicMode(isMusicOn() ? 'playing' : 'stop');
  if (force === true) return setMusicMode('open');
  if (musicMode !== 'stop' && !isMusicOn()) return setMusicMode('open');
  setMusicMode({ open: 'playing', playing: 'stop', stop: 'open' }[musicMode]);
}
ui.music.addEventListener('click', () => toggleMusic());
ui.togetherBtn.addEventListener('click', () => ui.together.classList.toggle('hidden'));
ui.togetherClose.addEventListener('click', () => ui.together.classList.add('hidden'));
ui.togetherStart.addEventListener('click', hostRoom);
ui.togetherJoin.addEventListener('click', () => joinRoom(ui.togetherJoinCode.value));
for (const field of [ui.togetherJoinCode, ui.togetherName]) {
  // typing a name or code shouldn't walk Steph around
  field.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter' && field === ui.togetherJoinCode) joinRoom(field.value);
  });
}
ui.togetherCopy.addEventListener('click', async () => {
  const link = `${location.origin}/lights/?join=${net.code}`;
  try {
    await navigator.clipboard.writeText(link);
    ui.togetherCopy.textContent = 'Link copied!';
  } catch {
    ui.togetherCopy.textContent = link;
  }
  setTimeout(() => (ui.togetherCopy.textContent = 'Copy invite link'), 2500);
});
ui.spotifyClose.addEventListener('click', () => toggleMusic(false));
ui.prompt.addEventListener('click', () => promptAction && promptAction());
ui.photoBtn.addEventListener('click', () => setPhotoMode(true));

// the dress-up card: Steph turns to face you while you pick
const DRESS_ROWS = [
  ['style', 'Character', 'chip'],
  ['hair', 'Hair', 'swatch'],
  ['coat', 'Coat', 'swatch'],
  ['scarf', 'Scarf', 'swatch'],
  ['mitts', 'Mittens', 'swatch'],
  ['boots', 'Boots', 'swatch'],
  ['hat', 'On your head', 'chip'],
  ['hatColor', 'Hat colour', 'swatch'],
  ['extra', 'Extra', 'chip'],
];
for (const [key, title, kind] of DRESS_ROWS) {
  const h = document.createElement('h4');
  h.textContent = title;
  const row = document.createElement('div');
  row.className = 'row';
  for (const o of OPTIONS[key]) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = kind;
    b.dataset.key = key;
    b.dataset.id = o.id;
    b.title = o.label;
    b.setAttribute('aria-label', `${title}: ${o.label}`);
    if (kind === 'swatch' && o.color === 'drawn') b.classList.add('drawn');
    else if (kind === 'swatch') b.style.background = o.color;
    else b.textContent = o.label;
    b.addEventListener('click', () => {
      setLook(key, o.id);
      sfx.pickup(Math.floor(Math.random() * 8));
    });
    row.append(b);
  }
  ui.dressBody.append(h, row);
}
function updateDressUI() {
  for (const b of ui.dressBody.querySelectorAll('button')) b.classList.toggle('sel', look[b.dataset.key] === b.dataset.id);
}
updateDressUI();
let dressSaved = null;
function openDress() {
  if (state.dressing || !state.playing || state.photo || state.cocoaActive) return;
  state.dressing = true;
  dressSaved = { zoom: orbit.zoomTarget ?? orbit.dist, pitch: orbit.pitch };
  orbit.zoomTarget = 6.5;
  orbit.pitch = 0.16;
  ui.dress.classList.remove('hidden');
  ui.together.classList.add('hidden');
}
function closeDress() {
  if (!state.dressing) return;
  state.dressing = false;
  state.faceTarget = null;
  if (dressSaved) {
    orbit.zoomTarget = dressSaved.zoom;
    orbit.pitch = dressSaved.pitch;
  }
  ui.dress.classList.add('hidden');
}
ui.dressBtn.addEventListener('click', () => (state.dressing ? closeDress() : openDress()));
// while the card is open, slide the picture so the character stands in the open space
// to the left of it instead of underneath it
let dressShift = 0;
function updateDressCamera(dt) {
  const W = window.innerWidth;
  const H = window.innerHeight;
  const card = state.dressing ? ui.dress.getBoundingClientRect() : null;
  // (on a narrow phone screen the card covers everything anyway)
  const want = card && card.width < W * 0.6 ? (W - card.left) / 2 : 0;
  dressShift += (want - dressShift) * (1 - Math.exp(-dt * 6));
  if (dressShift > 0.5) camera.setViewOffset(W, H, dressShift, 0, W, H);
  else if (camera.view?.enabled) camera.clearViewOffset();
}
ui.dressClose.addEventListener('click', closeDress);
ui.dressDone.addEventListener('click', () => {
  closeDress();
  toast('Looking festive! ✨');
});
ui.snap.addEventListener('click', takePhoto);
ui.photoDone.addEventListener('click', () => setPhotoMode(false));
ui.hideSteph.addEventListener('click', () => {
  state.hideSteph = !state.hideSteph;
  ui.hideSteph.textContent = state.hideSteph ? 'Show Steph' : 'Hide Steph';
});
ui.helpToggle.addEventListener('click', () => ui.help.classList.toggle('collapsed'));
ui.finaleClose.addEventListener('click', () => ui.finale.classList.add('hidden'));
ui.finaleAgain.addEventListener('click', () => celebrate());

ui.start.addEventListener('click', () => {
  sfx.unlock();
  ui.title.classList.add('hidden');
  ui.hud.classList.remove('hidden');
  state.playing = true;
  autoStartMusic();
  toast('Collect glowing bulbs to fill your strand. (The music ornament opens the music.)');
  const joinCode = new URLSearchParams(location.search).get('join');
  if (joinCode) setTimeout(() => joinRoom(joinCode), 1500);
});

function resizeRendering() {
  renderRatio = maxRenderRatio();
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(renderRatio);
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setPixelRatio(renderRatio);
  composer.setSize(window.innerWidth, window.innerHeight);
  renderer.getDrawingBufferSize(rtSize);
  grade.uniforms.uRes.value.copy(rtSize);
  resizeDetailPass();
}
window.addEventListener('resize', resizeRendering);


// ---------- play together ----------
// Friends appear as their own Steph-shaped avatar (in a teal coat) with a name tag.
// Decorations anyone makes show up for everyone in the room.
const friends = new Map(); // id -> { group, body, rig, target, state, name }
// each friend gets their own copy of the look shader, so they wear what they picked
function friendMaterial(base, uniforms) {
  const mat = base.clone();
  mat.onBeforeCompile = lookShader(uniforms);
  mat.customProgramCacheKey = () => 'character-look';
  return mat;
}
function dressFriend(f, lk) {
  const l = cleanLook(lk);
  const key = JSON.stringify(l);
  if (key === f.lookKey) return;
  if (l.style !== f.style) {
    // they switched character: rebuild them as the other model once it's loaded
    loadCharacter(l.style).then(() => {
      const cur = friends.get(f.id);
      if (!cur || cur.style === l.style) return;
      const st = cur.state;
      cur.group.parent?.remove(cur.group);
      friends.delete(f.id);
      addFriend(f.id, cur.name, l.style, true);
      const nf = friends.get(f.id);
      if (nf) {
        nf.state = st;
        nf.group.position.copy(cur.group.position);
        dressFriend(nf, l);
      }
    });
    return;
  }
  f.lookKey = key;
  applyLookUniforms(f.uniforms, l);
  if (f.acc) f.acc.parent?.remove(f.acc);
  f.acc = buildAccessories(l);
  f.rig.head?.add(f.acc);
  if (f.lashes) f.lashes.visible = l.style !== 'boy';
}
function nameTag(text) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 72;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(35,49,42,0.9)';
  g.beginPath();
  g.roundRect(4, 8, 248, 56, 18);
  g.fill();
  g.fillStyle = '#dfd1b9';
  g.font = '34px "Patrick Hand", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 128, 38);
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({
    map: texture, color: 0xbab2a1, depthWrite: false, transparent: true,
  }));
  sp.scale.set(2.2, 0.62, 1);
  sp.position.y = 3.9;
  return sp;
}
function addFriend(id, name, style = 'girl', quiet = false) {
  const src = characters[style]?.model || stephModel;
  if (friends.has(id) || !src) return;
  if (!characters[style]) style = Object.values(characters).find((c) => c.model === src)?.style || 'girl';
  const group = new THREE.Group();
  // the coil lives on her hand bone; take it off while cloning so the friend
  // doesn't carry a copy
  const coilParent = coil.parent;
  coilParent?.remove(coil);
  accessories?.parent?.remove(accessories);
  const model = cloneSkinned(src);
  coilParent?.add(coil);
  if (accessories) rig.head.add(accessories);
  const uniforms = makeLookUniforms(style);
  model.traverse((o) => {
    if (o.isSkinnedMesh) o.material = friendMaterial(o.material, uniforms);
  });
  const bodyF = new THREE.Group();
  bodyF.add(model);
  group.add(bodyF, nameTag(name || 'Friend'));
  const r = {};
  for (const n of ['chest', 'head', 'armL', 'armR', 'legL', 'legR']) r[n] = model.getObjectByName(`rig-${n}`);
  scene.add(group);
  const f = { id, style, group, body: bodyF, rig: r, target: new THREE.Vector3(), hasPosition: false, state: null, name, uniforms, lashes: model.getObjectByName('lashes'), acc: null, lookKey: null };
  friends.set(id, f);
  dressFriend(f, { ...DEFAULT_LOOK, style });
  if (!quiet) toast(`${name || 'A friend'} joined the village!`);
  updateTogetherUI();
}
function removeFriend(id) {
  const f = friends.get(id);
  if (!f) return;
  f.group.parent?.remove(f.group);
  friends.delete(id);
  toast(`${f.name || 'Your friend'} headed home.`);
  updateTogetherUI();
}
function updateFriends(dt) {
  for (const f of friends.values()) {
    const st = f.state;
    // hidden until their first position arrives, so they don't pop up in the middle of the village
    f.group.visible = Boolean(st);
    if (!st) continue;
    if (st.lk) dressFriend(f, st.lk);
    // only show friends who are in the same place (both outside, or both in the lodge)
    const wantScene = state.inside ? interior.scene : scene;
    if (f.group.parent !== wantScene) wantScene.add(f.group);
    f.group.visible = Boolean(st.inside) === state.inside;
    f.target.set(st.p[0], st.p[1], st.p[2]);
    if (!f.hasPosition || f.group.position.distanceTo(f.target) > 8) f.group.position.copy(f.target);
    f.hasPosition = true;
    f.group.position.lerp(f.target, 1 - Math.exp(-dt * 10));
    let dy = st.yaw - f.group.rotation.y;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    f.group.rotation.y += dy * (1 - Math.exp(-dt * 10));
    // a simple walk cycle from their phase and speed
    const s = Math.sin(st.ph);
    const A = st.amt;
    const r = f.rig;
    if (r.legL) {
      r.legL.rotation.x = -s * 0.55 * A;
      r.legR.rotation.x = s * 0.55 * A;
      r.armL.rotation.x = s * 0.5 * A;
      r.armR.rotation.x = -s * 0.5 * A;
      r.armL.rotation.z = 0.12;
      r.armR.rotation.z = -0.12;
      r.chest.rotation.y = s * 0.1 * A;
    }
    f.body.position.y = Math.abs(s) * 0.1 * A + (st.sk ? 0.11 : 0);
    f.body.rotation.x = st.angel ? -Math.PI / 2 : 0;
  }
}
let netTimer = 0;
function sendMyState(dt) {
  if (!net.online) return;
  netTimer -= dt;
  if (netTimer > 0) return;
  netTimer = 0.1;
  net.state({
    p: [+player.position.x.toFixed(2), +player.position.y.toFixed(2), +player.position.z.toFixed(2)],
    yaw: +player.rotation.y.toFixed(3),
    ph: +walkPhase.toFixed(3),
    amt: +walkAmt.toFixed(2),
    sk: state.skating ? 1 : 0,
    inside: state.inside ? 1 : 0,
    angel: state.angel ? 1 : 0,
    lk: look,
  });
}
// decorations made by someone else
function applyEvent(ev) {
  if (ev.k === 'cabin') {
    const cabin = cabins[ev.cabin];
    const h1 = cabin?.hooks[ev.a];
    const h2 = cabin?.hooks[ev.b];
    if (!h1 || !h2 || state.usedPairs.has(pairKey(h1, h2))) return;
    hangStrand(cabin, h1, h2, ev.colors, ev.types || [], true);
  } else if (ev.k === 'tree') {
    const tree = pines[ev.tree];
    if (!tree || tree.lightStrands >= TREE_STRANDS) return;
    tree.lightStrands += 1;
    hangTreeStrand(tree, new WrapCurve(tree, ev.band, ev.a0), ev.colors, ev.types || [], true);
  } else if (ev.k === 'ornament') {
    const tree = ev.tree === -1 ? grandPine : pines[ev.tree];
    if (!tree) return;
    const o = makeOrnament(ev.kind);
    ornamentSpot({ tree, point: new THREE.Vector3(...ev.p) }, o);
    scene.add(o);
    placed.push({ o, born: clock.elapsedTime, swing: 1 });
  } else if (ev.k === 'snowman') {
    snowmen.buildAt(ev.p[0], ev.p[1], ev.r);
  } else if (ev.k === 'angel') {
    const imprint = new THREE.Mesh(angelGeo, angelMat);
    imprint.position.set(...ev.p);
    imprint.rotation.y = ev.yaw;
    scene.add(imprint);
  }
}
const net = createNet({
  onRoom(msg) {
    for (const ev of msg.log) applyEvent(ev);
    for (const p of msg.players) {
      if (p.id === msg.id) continue;
      addFriend(p.id, p.name);
      const f = friends.get(p.id);
      if (f) f.state = p.state;
    }
    updateTogetherUI();
  },
  onHello: (id, name) => addFriend(id, name),
  onState(id, st) {
    if (!friends.has(id)) addFriend(id, 'Friend');
    const f = friends.get(id);
    if (f) f.state = st;
  },
  onEvent: (ev) => applyEvent(ev),
  onLeave: (id) => removeFriend(id),
  onError: (m) => {
    ui.togetherStatus.textContent = m;
    sfx.error();
  },
  onDisconnect: () => {
    for (const id of [...friends.keys()]) removeFriend(id);
    toast('Lost the connection to the village server.');
    updateTogetherUI();
  },
});
function myName() {
  return (ui.togetherName.value || '').trim() || 'Steph';
}
function updateTogetherUI() {
  ui.togetherCode.textContent = net.code || '------';
  ui.togetherInvite.classList.toggle('hidden', !net.code);
  ui.togetherStart.classList.toggle('hidden', Boolean(net.code));
  ui.togetherJoinRow.classList.toggle('hidden', Boolean(net.code));
  const n = friends.size + 1;
  ui.togetherStatus.textContent = net.code ? (n > 1 ? `${n} of you in the village` : 'Waiting for your friend to join...') : '';
  ui.togetherBtn.textContent = net.code ? `Together (${n})` : 'Play together';
}
async function hostRoom() {
  try {
    ui.togetherStatus.textContent = 'Opening the village...';
    await net.create(myName());
  } catch (e) {
    ui.togetherStatus.textContent = e.message;
  }
  updateTogetherUI();
}
async function joinRoom(code) {
  try {
    ui.togetherStatus.textContent = 'Knocking on the village gate...';
    await net.join(code, myName());
    toast(`You're in! Decorate together.`);
  } catch (e) {
    ui.togetherStatus.textContent = e.message;
  }
  updateTogetherUI();
}

// ---------- the opening story ----------
// it always plays before the title card; ?skipintro jumps straight in for testing
const params = new URLSearchParams(location.search);
let introActive = !params.has('skipintro');
if (!introActive) ui.title.classList.remove('hidden');
else showIntro(() => {
  introActive = false;
  ui.title.classList.remove('hidden');
});

// ---------- loop ----------
const clock = new THREE.Clock();
camTarget.copy(player.position).add(new THREE.Vector3(0, 2.4, 0));

let perfTime = 0, perfFrames = 0;
let perfUpdate = 0, perfRender = 0;
const debugPerformance = params.has('debug');
function frame() {
  const elapsed = clock.getDelta();
  // The story has its own canvas/animation. Don't run a second 3D game beneath it,
  // or advance gameplay while the tab is hidden. Drain the clock to avoid a jump.
  if (introActive || document.hidden || keepsakeCollection.isOpen) {
    perfTime = perfFrames = 0;
    requestAnimationFrame(frame);
    return;
  }
  const dt = Math.min(elapsed, 0.05);
  const t = clock.elapsedTime;
  const frameStarted = debugPerformance ? performance.now() : 0;

  if (!state.playing) orbit.yaw += dt * 0.06; // slow drift behind the title screen
  updateFriends(dt);
  updatePlayer(dt);
  updateCamera(dt);
  hovered = state.playing && !state.selectedOrnament && !state.inside ? pickHook() : null;
  const wantTree = state.playing && !state.photo && !state.inside && !hovered && (state.selectedOrnament || (!live && state.strand.length >= STRAND_SIZE));
  const treeHit = wantTree ? pickTree() : null;
  canvas.style.cursor = (hovered && hovered.hook.mesh.visible) || treeHit ? 'pointer' : drag.moved ? 'grabbing' : 'grab';
  updateOrnaments(t, state.selectedOrnament ? treeHit : null);
  updateWraps(dt, t);
  updateToppers(t);

  if (!state.inside) updateGroundBulbs(dt, t);
  updateHooks(t);
  updatePreview();
  updateStrands(t);
  updateCabinGlow(dt, t);
  updateLive(dt);
  animateRig(dt, t);
  updateSnowAngel(dt);
  updateCoil(dt, t);
  updatePrints(dt, t);
  updateSanta(dt, t);
  updateDressCamera(dt);
  updateFireworks(t);
  updateCelebration(dt, t);
  if (!state.inside) updateIceBulbs(dt, t);
  updateSnowballs(dt, t);
  villagers.update(dt, t, state.inside ? farAway : player.position, camera, state.photo || state.inside);
  updateTimeOfDay(dt);
  updateSparks(dt);
  updateTree(t);
  sendMyState(dt);
  if (state.inside) interior.update(dt, t);
  else {
    world.update(dt, t, player.position);
    lodge.update(dt, t);
  }
  updateLodgeInteractions(dt, t);
  if (state.photo && state.hideSteph) body.visible = false;

  grade.uniforms.uTime.value = t % 100;
  outline.uniforms.tNormal.value = gtao.normalRenderTarget.texture;
  outline.uniforms.tDepth.value = gtao.normalRenderTarget.depthTexture;
  const renderStarted = debugPerformance ? performance.now() : 0;
  if (debugPerformance) { renderer.info.autoReset = false; renderer.info.reset(); }
  renderer.shadowMap.needsUpdate = true;
  composer.render();
  if (debugPerformance) {
    perfUpdate += renderStarted - frameStarted;
    perfRender += performance.now() - renderStarted;
  }
  // Debug measurements never change image quality or disable effects.
  perfTime += Math.min(elapsed, 0.25);
  perfFrames++;
  if (perfTime >= 3) {
    const fps = perfFrames / perfTime;
    if (debugPerformance) document.documentElement.dataset.performance = JSON.stringify({
      fps: Math.round(fps), ratio: renderRatio,
      canvas: [canvas.width, canvas.height],
      effects: [composer.readBuffer.width, composer.readBuffer.height],
      ao: [gtao.normalRenderTarget.width, gtao.normalRenderTarget.height],
      detail: gtao.enabled, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles,
      updateMs: Math.round(perfUpdate / perfFrames), renderMs: Math.round(perfRender / perfFrames),
    });
    perfTime = perfFrames = 0;
    perfUpdate = perfRender = 0;
  }
  if (state.snapRequested) savePhoto(); // read the canvas right after drawing it
  requestAnimationFrame(frame);
}
frame();

// testing helper: open with ?debug to poke at the game from the console
if (new URLSearchParams(location.search).has('debug')) {
  window.__music = { get mode() { return musicMode; }, get on() { return isMusicOn(); }, get el() { return getMusic(); } };
  window.__lights = { state, cabins, player, orbit, camera, renderer, composer, scene, world, updateCamera, updatePlayer, updateHooks, updateGroundBulbs, updateStrands, updateCabinGlow, updateSparks, updateCoil, pickHook, updateStrandUI, hangStrand, get live() { return live; }, get rig() { return rig; }, throwAnim, throwArmAngle, villagers, throwSnowball, setPhotoMode, gtao, grade, bloom, iceBulbs, clock, pines, wrapTree, selectOrnament, placeOrnament, treeShape, finishTree, grandPine, wraps, strands, lodge, interior, enterLodge, leaveLodge, startCocoa, get cocoaState() { return cocoa; }, marks, prints, skates, startSnowAngel, snowmen, santa, presents, openPresent, setLook, get look() { return look; }, celebrate, lightTheTree, endCelebration, tree };
}

import * as THREE from 'three';

const material = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...extra });
const mesh = (geometry, mat, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(geometry, mat); m.position.set(x, y, z); return m;
};
const sphere = (r, mat, x, y, z) => mesh(new THREE.SphereGeometry(r, 20, 14), mat, x, y, z);
const box = (x, y, z, mat, px = 0, py = 0, pz = 0) => mesh(new THREE.BoxGeometry(x, y, z), mat, px, py, pz);
const DESCRIPTIONS = [
  'A tiny snow-covered fir, safe inside its own little winter.',
  'A red wooden engine, ready for a Christmas morning adventure.',
  'A small, soft friend with a bright winter scarf.',
  'A silver sleigh bell, tied with a ribbon from Santa’s sack.',
  'A cosy stocking with your initial stitched into the cuff.',
  'Icing, gumdrops, and a little gingerbread door.',
  'A wind-up music box with a tiny dancing Christmas tree.',
  'A golden star to remember the night you lit Havenfall.',
];

// Small, inspectable keepsakes rather than an emoji-only reward.
export function makeKeepsake(index) {
  const g = new THREE.Group();
  const red = material(0xb52e3b), green = material(0x27583c), cream = material(0xffefd4);
  const gold = material(0xe1b451, { metalness: 0.65, roughness: 0.3 });
  const brown = material(0x9b603a), dark = material(0x30281f), white = material(0xf8f3e7);
  function tree(x = 0, y = 0, z = 0, size = 1) {
    const t = new THREE.Group();
    for (let i = 0; i < 3; i++) t.add(mesh(new THREE.ConeGeometry((0.46 - i * 0.1) * size, 0.65 * size, 12), green, 0, (0.38 + i * 0.3) * size, 0));
    t.add(mesh(new THREE.CylinderGeometry(0.07 * size, 0.08 * size, 0.25 * size, 10), brown, 0, 0.1 * size, 0));
    t.position.set(x, y, z); g.add(t); return t;
  }
  function bow(x, y, z, size = 1) {
    for (const side of [-1, 1]) {
      const loop = mesh(new THREE.TorusGeometry(0.13 * size, 0.035 * size, 6, 16), red, x + side * 0.13 * size, y, z);
      loop.scale.set(1.2, 0.65, 1); loop.rotation.z = side * 0.3; g.add(loop);
    }
    g.add(sphere(0.06 * size, red, x, y, z));
  }
  if (index === 0) {
    g.add(mesh(new THREE.CylinderGeometry(0.78, 0.85, 0.25, 32), brown, 0, 0.12, 0));
    g.add(mesh(new THREE.CylinderGeometry(0.69, 0.69, 0.07, 32), white, 0, 0.28, 0));
    tree(0, 0.3, 0, 0.8);
    for (let i = 0; i < 22; i++) { const a = i * 2.4, h = 0.42 + (i % 7) * 0.16, r = 0.32 + (i % 3) * 0.1; g.add(sphere(0.022, white, Math.cos(a) * r, h, Math.sin(a) * r)); }
    g.add(sphere(0.78, material(0xd5e8ee, { transparent: true, opacity: 0.19, roughness: 0.05, depthWrite: false }), 0, 1, 0));
  } else if (index === 1) {
    g.add(box(0.85, 0.18, 1.7, green, 0, 0.34));
    const boiler = mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.9, 20), red, 0, 0.7, 0.25); boiler.rotation.x = Math.PI / 2; g.add(boiler);
    g.add(box(0.78, 0.8, 0.65, red, 0, 0.85, -0.5), box(0.96, 0.12, 0.82, dark, 0, 1.3, -0.5));
    g.add(box(0.4, 0.36, 0.035, cream, 0, 1, -0.84));
    g.add(mesh(new THREE.CylinderGeometry(0.13, 0.1, 0.4, 12), dark, 0, 1.15, 0.4));
    for (const x of [-0.48, 0.48]) for (const z of [-0.55, 0.05, 0.6]) { const w = mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.13, 18), gold, x, 0.25, z); w.rotation.z = Math.PI / 2; g.add(w); }
  } else if (index === 2) {
    const fur = material(0x98633f), tan = material(0xd8b48b);
    const belly = sphere(0.52, fur, 0, 0.72, 0); belly.scale.y = 1.1; g.add(belly, sphere(0.45, fur, 0, 1.52, 0));
    for (const side of [-1, 1]) g.add(sphere(0.19, fur, side * 0.34, 1.85, 0), sphere(0.18, tan, side * 0.28, 0.2, 0.18), sphere(0.22, fur, side * 0.55, 0.87, 0));
    g.add(sphere(0.24, tan, 0, 1.37, 0.34), sphere(0.07, dark, 0, 1.46, 0.54));
    for (const side of [-1, 1]) g.add(sphere(0.045, dark, side * 0.15, 1.6, 0.4));
    const scarf = mesh(new THREE.TorusGeometry(0.32, 0.09, 8, 24), red, 0, 1.15, 0); scarf.rotation.x = Math.PI / 2; g.add(scarf);
  } else if (index === 3) {
    const silver = material(0xbcc7d0, { metalness: 0.8, roughness: 0.25 });
    g.add(sphere(0.65, silver, 0, 0.85, 0), mesh(new THREE.TorusGeometry(0.16, 0.045, 8, 20), silver, 0, 1.6, 0));
    g.add(box(0.045, 0.37, 0.035, dark, 0, 0.58, 0.61), sphere(0.1, dark, 0, 0.78, 0.65)); bow(0, 1.55, 0.12, 1.3);
  } else if (index === 4) {
    const shape = new THREE.Shape(); shape.moveTo(-0.4, 1.7); shape.lineTo(0.35, 1.7); shape.lineTo(0.35, 0.65); shape.quadraticCurveTo(0.95, 0.65, 0.9, 0.25); shape.quadraticCurveTo(0.8, -0.05, -0.35, 0.15); shape.closePath();
    const stocking = mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.35, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 3, steps: 1 }), red, -0.2, 0, -0.17); g.add(stocking);
    g.add(box(1, 0.27, 0.56, white, -0.22, 1.58, 0));
    const c = document.createElement('canvas'); c.width = c.height = 128; const p = c.getContext('2d'); p.fillStyle = '#ffefd4'; p.font = 'bold 100px serif'; p.textAlign = 'center'; p.fillText('S', 64, 100); const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace;
    g.add(mesh(new THREE.PlaneGeometry(0.5, 0.5), new THREE.MeshBasicMaterial({ map: tx, transparent: true }), -0.2, 1.02, 0.28));
  } else if (index === 5) {
    g.add(box(1.4, 0.95, 1.1, brown, 0, 0.6));
    for (const side of [-1, 1]) { const roof = box(0.98, 0.18, 1.4, white, side * 0.39, 1.3); roof.rotation.z = side * -0.63; g.add(roof); }
    g.add(box(0.4, 0.62, 0.06, dark, 0, 0.42, 0.58));
    for (const x of [-0.47, 0.47]) g.add(box(0.26, 0.3, 0.07, gold, x, 0.75, 0.58));
    for (let i = 0; i < 7; i++) g.add(sphere(0.085, i % 2 ? red : green, -0.68 + i * 0.23, 0.16, 0.69));
  } else if (index === 6) {
    g.add(box(1.5, 0.58, 1.05, brown, 0, 0.4), box(1.6, 0.11, 1.15, gold, 0, 0.75)); tree(0, 0.8, 0, 0.65);
    const key = mesh(new THREE.TorusGeometry(0.15, 0.035, 6, 18), gold, 0.88, 0.4, 0); key.rotation.y = Math.PI / 2; g.add(key, box(0.3, 0.06, 0.06, gold, 0.8, 0.4));
  } else {
    const shape = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 0.45 : 1; const x = Math.cos(a) * r, y = 1.1 + Math.sin(a) * r; if (!i) shape.moveTo(x, y); else shape.lineTo(x, y); } shape.closePath();
    g.add(mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.22, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2, steps: 1 }), gold, 0, 0, -0.11));
  }
  const bounds = new THREE.Box3().setFromObject(g); g.position.y -= bounds.min.y; return g;
}

export function createKeepsakeCollection({ items, getUnlocked, onToggle, getDecorations = () => [], makeDecoration, onEquip }) {
  const dialog = document.createElement('dialog'); dialog.className = 'keepsake-dialog inventory-dialog'; dialog.setAttribute('aria-labelledby', 'keepsake-heading');
  dialog.innerHTML = '<button class="keepsake-close" aria-label="Close inventory">×</button><div class="sack-cinch" aria-hidden="true"><span></span></div><h2 id="keepsake-heading">Inventory</h2><div class="inventory-tabs" role="tablist" aria-label="Inventory categories"><button role="tab" id="inventory-decorations-tab" data-tab="decorations" aria-controls="inventory-items">Decorations</button><button role="tab" id="inventory-keepsakes-tab" data-tab="keepsakes" aria-controls="inventory-items">Keepsakes</button></div><div class="keepsake-stage"><canvas aria-label="Three-dimensional item. Drag to turn it."></canvas></div><h3 class="keepsake-name"></h3><p class="keepsake-description" aria-live="polite"></p><button class="btn inventory-equip hidden" type="button">Decorate with this</button><p class="keepsake-help">Drag to turn · choose an item below</p><div class="keepsake-grid" id="inventory-items" role="tabpanel"></div>';
  document.body.append(dialog);
  const canvas = dialog.querySelector('canvas'), grid = dialog.querySelector('.keepsake-grid'), stage = dialog.querySelector('.keepsake-stage'), equip = dialog.querySelector('.inventory-equip');
  const tabs = [...dialog.querySelectorAll('[role="tab"]')];
  let renderer, scene, camera, current, animation, last = 0, dragX = null, selected = null, category = 'decorations', returnFocus;
  function setup() {
    if (renderer) return;
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true }); renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5)); renderer.toneMapping = THREE.ACESFilmicToneMapping;
    scene = new THREE.Scene(); scene.add(new THREE.HemisphereLight(0xffefd4, 0x425467, 2));
    const light = new THREE.DirectionalLight(0xffe9c7, 3); light.position.set(3, 5, 4); scene.add(light);
    const fill = new THREE.DirectionalLight(0xbfd6ed, 1.5); fill.position.set(-3, 2, -2); scene.add(fill);
    camera = new THREE.PerspectiveCamera(36, 1, 0.1, 30); camera.position.set(2.8, 2.1, 3.8); camera.lookAt(0, 0.95, 0);
  }
  function render(time) {
    if (!dialog.open) return;
    if (!stage.classList.contains('hidden')) {
      const width = Math.max(1, canvas.clientWidth), height = Math.max(1, canvas.clientHeight);
      if (canvas.width !== Math.floor(width * renderer.getPixelRatio()) || canvas.height !== Math.floor(height * renderer.getPixelRatio())) { renderer.setSize(width, height, false); camera.aspect = width / height; camera.updateProjectionMatrix(); }
      if (current && dragX === null) current.rotation.y += Math.min((time - last) / 1000, 0.05) * 0.25;
      renderer.render(scene, camera);
    }
    last = time; animation = requestAnimationFrame(render);
  }
  function clearModel() {
    if (!current) return;
    scene.remove(current); const geometries = new Set(), materials = new Set(), textures = new Set();
    current.traverse(o => { if (o.geometry) geometries.add(o.geometry); if (o.material) for (const m of Array.isArray(o.material) ? o.material : [o.material]) { materials.add(m); if (m.map) textures.add(m.map); } });
    geometries.forEach(x => x.dispose()); materials.forEach(x => x.dispose()); textures.forEach(x => x.dispose()); current = null;
  }
  function showModel(model, shared = false) {
    clearModel();
    // Ornament materials/textures are also used in the village. Give the preview
    // its own copies so changing items never disposes the live tree materials.
    if (shared) model.traverse(o => {
      if (o.geometry) o.geometry = o.geometry.clone();
      if (o.material) { const clone = m => { const copy = m.clone(); if (m.map) copy.map = m.map.clone(); return copy; }; o.material = Array.isArray(o.material) ? o.material.map(clone) : clone(o.material); }
    });
    const bounds = new THREE.Box3().setFromObject(model), center = bounds.getCenter(new THREE.Vector3()), size = bounds.getSize(new THREE.Vector3());
    const scale = 1.8 / Math.max(size.x, size.y, size.z, 0.01); model.scale.multiplyScalar(scale);
    model.position.sub(center).multiplyScalar(scale); model.position.y += 0.95;
    current = new THREE.Group(); current.add(model); current.rotation.y = -0.25; scene.add(current); stage.classList.remove('hidden');
  }
  function select(key) {
    let title, description, model;
    if (category === 'decorations') {
      const item = getDecorations().find(x => x.kind === key); if (!item || item.count <= 0) return;
      title = item.name; description = `${item.count} available. Choose “Decorate with this”, then click a nearby tree to hang one.`; model = makeDecoration(key); equip.classList.remove('hidden');
    } else {
      if (!getUnlocked().includes(key)) return;
      title = items[key].name; description = DESCRIPTIONS[key]; model = makeKeepsake(key); equip.classList.add('hidden');
    }
    selected = key; showModel(model, category === 'decorations');
    dialog.querySelector('.keepsake-name').textContent = title; dialog.querySelector('.keepsake-description').textContent = description;
    for (const b of grid.children) b.setAttribute('aria-pressed', String(b.dataset.key === String(key)));
  }
  function populate(preferred) {
    grid.replaceChildren(); selected = null; equip.classList.add('hidden');
    for (const tab of tabs) { const active = tab.dataset.tab === category; tab.setAttribute('aria-selected', String(active)); tab.tabIndex = active ? 0 : -1; }
    grid.setAttribute('aria-labelledby', `inventory-${category}-tab`);
    const entries = category === 'decorations' ? getDecorations().map(x => ({ key: x.kind, title: x.name, count: x.count, owned: x.count > 0 })) : items.map((x, i) => ({ key: i, title: x.name, owned: getUnlocked().includes(i) }));
    for (const item of entries) {
      const b = document.createElement('button'); b.type = 'button'; b.dataset.key = String(item.key); b.disabled = !item.owned;
      b.textContent = category === 'decorations' ? `${item.title} ×${item.count}` : item.owned ? item.title : 'Still wrapped';
      b.addEventListener('click', () => select(item.key)); grid.append(b);
    }
    const first = entries.find(x => x.owned && x.key === preferred) || entries.find(x => x.owned);
    if (first) select(first.key);
    else {
      clearModel(); stage.classList.add('hidden');
      dialog.querySelector('.keepsake-name').textContent = category === 'decorations' ? 'Room for Christmas treasures' : 'Santa’s gifts are still wrapped';
      dialog.querySelector('.keepsake-description').textContent = category === 'decorations' ? 'Decorate a pine tree or finish a snowman to earn decorations. They will appear here.' : 'Find a present from Santa to unlock a keepsake you can inspect here.';
    }
  }
  function open(index) {
    setup(); category = Number.isInteger(index) ? 'keepsakes' : 'decorations'; populate(index);
    if (!dialog.open) { returnFocus = document.activeElement; dialog.showModal(); onToggle?.(true); last = performance.now(); animation = requestAnimationFrame(render); tabs.find(t => t.dataset.tab === category).focus(); }
  }
  for (const [i, tab] of tabs.entries()) {
    tab.addEventListener('click', () => { category = tab.dataset.tab; populate(); });
    tab.addEventListener('keydown', e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); const next = tabs[1 - i]; next.click(); next.focus(); } });
  }
  equip.addEventListener('click', () => {
    const item = getDecorations().find(x => x.kind === selected);
    if (category !== 'decorations' || !item || item.count <= 0) return;
    const kind = selected; dialog.close(); onEquip?.(kind);
  });
  dialog.querySelector('.keepsake-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => { cancelAnimationFrame(animation); dragX = null; onToggle?.(false); returnFocus?.focus?.(); });
  dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
  dialog.addEventListener('keydown', e => { if (e.key.toLowerCase() === 'i') { e.preventDefault(); dialog.close(); } e.stopPropagation(); });
  canvas.addEventListener('pointerdown', e => { dragX = e.clientX; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => { if (dragX === null || !current) return; current.rotation.y += (e.clientX - dragX) * 0.015; dragX = e.clientX; });
  const release = () => { dragX = null; }; canvas.addEventListener('pointerup', release); canvas.addEventListener('pointercancel', release);
  return { open, close: () => dialog.close(), get isOpen() { return dialog.open; } };
}

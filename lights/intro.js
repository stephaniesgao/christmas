// The opening story, told like an old hand-painted Christmas special. It's one
// continuous scroll: a sticky screen shows painted backgrounds with the characters
// cut out and layered on top. As you scroll, the camera drifts through each scene,
// the characters move through it (walking, sledding, popping up), and each scene
// dissolves into the next. Snow, sparkles and glows are drawn live on top.

const ART = './art/';

// Positions are in % of the 16:9 painting: x is the character's centre, y their feet.
// cam is [zoom, panX %, panY %] at the start and end of the scene.
const SCENES = [
  {
    bg: 'title',
    cam: [[1.0, 0, 0], [1.14, -2, -3]],
    fx: { snow: 1, glow: [{ x: 69, y: 13, r: 16, color: '255,244,214', pulse: 0.15 }] },
    big: true,
    kicker: 'A Havenfall Christmas',
    title: 'Havenfall Lights',
    text: 'The story of a girl who loved Christmas more than anything.',
  },
  {
    bg: 'street',
    cam: [[1.06, 2, 0], [1.14, -3, -1]],
    capTop: true,
    chars: [{ frames: ['walk-1', 'walk-2', 'walk-3', 'walk-4', 'walk-5'], fps: 4, h: 52, from: [6, 98], to: [34, 97] }],
    fx: { snow: 0.8 },
    kicker: 'Once upon a December',
    title: 'This is Steph.',
    text: 'For as long as she can remember, Christmas has been her favourite time of year.',
  },
  {
    bg: 'home',
    cam: [[1.12, 3, 1], [1.04, -2, 0]],
    capTop: true,
    chars: [{ frames: ['wrap-1', 'wrap-2', 'wrap-3', 'wrap-4', 'wrap-5'], fps: 2.5, h: 50, from: [42, 100], to: [46, 96] }],
    fx: { glow: [{ x: 24, y: 33, r: 14, color: '255,150,60', pulse: 0.35 }], sparkle: { x: 90, y: 30, w: 14, h: 30 }, confetti: { x: 46, y: 80, w: 34 } },
    kicker: 'Growing up',
    title: 'Wrapping presents',
    text: 'Every December was full of traditions. Steph and her big sister spread ribbons and paper across the living-room floor...',
  },
  {
    bg: 'kitchen',
    cam: [[1.04, -2, 0], [1.13, 2, -2]],
    capTop: true,
    chars: [{ frames: ['bake-1', 'bake-2', 'bake-3', 'bake-4', 'bake-5'], fps: 2.5, h: 64, from: [44, 110], to: [44, 97] }],
    fx: { flour: { x: 31, y: 74 }, glow: [{ x: 8, y: 52, r: 10, color: '255,140,60', pulse: 0.3 }] },
    kicker: 'Growing up',
    title: 'Baking cookies',
    text: '...rolling dough and cutting stars together, with flour on everyone\'s nose...',
  },
  {
    bg: 'hill',
    cam: [[1.08, 3, 2], [1.08, -3, -1]],
    chars: [{ frames: ['sleddad-1', 'sleddad-2', 'sleddad-3', 'sleddad-4', 'sleddad-5'], fps: 3, h: 34, from: [20, 44], to: [96, 104], rot: [16, 22], ease: 'in', spray: true }],
    fx: { snow: 0.6 },
    kicker: 'Growing up',
    title: 'Sledding',
    text: '...flying down the big hill on Dad\'s toboggan until their cheeks went pink...',
  },
  {
    bg: 'fort',
    cam: [[1.03, 0, 0], [1.12, -3, -1]],
    capTop: true,
    chars: [{ frames: ['movie-1', 'movie-2', 'movie-3', 'movie-4', 'movie-5'], fps: 2, h: 50, from: [30, 100], to: [33, 96] }],
    fx: { tv: { x: 85, y: 52, r: 12 }, popcorn: { x: 30, y: 68 } },
    kicker: 'Growing up',
    title: 'Movie nights',
    text: '...and Christmas movies, watched from the best blanket fort in the world.',
  },
  {
    bg: 'station',
    cam: [[1.12, -3, 0], [1.04, 3, 0]],
    capTop: true,
    chars: [{ frames: ['trip-1', 'trip-2', 'trip-3', 'trip-4', 'trip-5'], fps: 4, h: 68, from: [22, 99], to: [52, 98] }],
    fx: { snow: 0.5, steam: { x: 15, y: 28 } },
    kicker: 'Then',
    title: 'Steph grew up',
    text: 'She packed her suitcase and moved far away, to a big city with tall buildings and a little apartment.',
  },
  {
    bg: 'apartment',
    cam: [[1.04, 0, 0], [1.16, -6, -3]],
    fx: { steam: { x: 68, y: 78 }, glow: [{ x: 93, y: 47, r: 12, color: '255,210,140', pulse: 0.12 }] },
    kicker: 'Every year',
    title: 'She counts the days',
    text: 'All year long she waits for the one thing she loves most...',
  },
  {
    bg: 'home',
    cam: [[1.16, -4, 0], [1.06, 0, 0]],
    capTop: true,
    chars: [{ frames: ['hug-1', 'hug-2', 'hug-3', 'hug-4', 'hug-5'], fps: 1.6, h: 62, from: [50, 97], to: [50, 92] }],
    fx: { glow: [{ x: 24, y: 33, r: 14, color: '255,150,60', pulse: 0.35 }], hearts: { x: 50, y: 12 } },
    kicker: 'Coming home',
    title: 'Together for Christmas',
    text: '...when everyone she loves comes home, all together, for Christmas.',
  },
  {
    bg: 'village',
    cam: [[1.02, 0, 2], [1.12, -2, -1]],
    capTop: true,
    chars: [{ frames: ['coil-1', 'coil-2', 'coil-3', 'coil-4', 'coil-5'], fps: 4, h: 64, from: [12, 98], to: [42, 97] }],
    fx: { snow: 1 },
    final: true,
    kicker: 'This year',
    title: 'Havenfall has gone dark',
    text: "The village lights are out, just before everyone arrives. Steph's got a coil of lights and a plan. Let's light it up!",
  },
];

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const lerp = (a, b, t) => a + (b - a) * t;

export function showIntro(onDone) {
  const root = document.getElementById('intro');
  const n = SCENES.length;
  root.innerHTML = `
    <div class="intro-scroll">
      <div class="reel" style="height:${n * 115 + 40}vh">
        <div class="stage">
          ${SCENES.map(
            (sc, i) => `<div class="shot" data-i="${i}">
              <div class="frame">
                <img class="bg" src="${ART}bg-${sc.bg}.webp" alt="" decoding="async" />
                ${(sc.chars || [])
                  .map((c) =>
                    // a cel with `frames` flips through hand-drawn poses like real cel
                    // animation; the frames share one canvas size, so they stack exactly
                    c.frames
                      ? `<div class="cel anim" style="height:${c.h}%">
                      ${c.frames.map((fr, k) => `<img class="${k ? 'off' : ''}" src="${ART}char-${fr}.webp" alt="" decoding="async" />`).join('')}
                    </div>`
                      : `<div class="cel ${c.walk ? 'walk' : ''} ${c.bob ? 'bob' : ''} ${c.hug ? 'hug' : ''} ${c.busy ? 'busy' : ''}" style="height:${c.h}%">
                      <img src="${ART}char-${c.src}.webp" alt="" decoding="async" />
                    </div>`,
                  )
                  .join('')}
              </div>
            </div>`,
          ).join('')}
          <canvas class="fx"></canvas>
          <div class="grain"></div>
          <div class="vignette"></div>
          <div class="bars"></div>
          ${SCENES.map(
            (sc, i) => `<div class="caption ${sc.big ? 'big' : ''} ${sc.capTop ? 'top' : ''}" data-i="${i}">
              <p class="kicker">${sc.kicker}</p>
              <h2>${sc.title}</h2>
              <p class="line">${sc.text}</p>
              ${i === 0 ? '<p class="cue">scroll gently ↓</p>' : ''}
              ${sc.final ? '<button class="btn intro-go" type="button">Light up the village</button>' : ''}
            </div>`,
          ).join('')}
          <div class="progress"><span></span></div>
        </div>
      </div>
    </div>
    <button class="intro-skip" type="button">Skip story</button>
    <button class="intro-sound" type="button">♪ Play the song</button>`;
  root.classList.remove('hidden');

  // "What Christmas Means to Me" plays under the story. Browsers only allow sound after
  // you've clicked or pressed a key, so it starts on the first one (or the button).
  const song = new Audio('./media/intro-song.mp4');
  song.volume = 0.7;
  const soundBtn = root.querySelector('.intro-sound');
  let songOn = false;
  const startSong = () => {
    if (songOn) return;
    song.play().then(() => {
      songOn = true;
      soundBtn.textContent = '♪ Pause the song';
    }).catch(() => {});
  };
  soundBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (songOn) {
      song.pause();
      songOn = false;
      soundBtn.textContent = '♪ Play the song';
      soundBtn.dataset.muted = '1';
    } else {
      delete soundBtn.dataset.muted;
      startSong();
    }
  });
  const firstGesture = () => {
    if (!soundBtn.dataset.muted) startSong();
  };
  root.addEventListener('pointerdown', firstGesture);
  window.addEventListener('keydown', firstGesture);
  // try straight away too, in case this browser allows it
  startSong();

  const scroller = root.querySelector('.intro-scroll');
  const shots = [...root.querySelectorAll('.shot')];
  const frames = shots.map((s) => s.querySelector('.frame'));
  const cels = shots.map((s) => [...s.querySelectorAll('.cel')]);
  const caps = [...root.querySelectorAll('.caption')];
  const bar = root.querySelector('.progress span');
  const canvas = root.querySelector('.fx');
  const g = canvas.getContext('2d');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Decode hidden drawings up front. Never retire a pose for an undecoded image.
  const celStates = new WeakMap();
  cels.flat().forEach((cel) => {
    const imgs = [...cel.children];
    const weights = imgs.map((_, i) => i === 0 ? 1 : 0);
    const state = { ready: imgs.map(() => false), weights, from: [...weights], target: 0, started: 0 };
    celStates.set(cel, state);
    cel.style.isolation = 'isolate';
    imgs.forEach((img, i) => {
      img.classList.remove('off');
      img.style.opacity = String(weights[i]);
      // Additive blending makes the two transparent cels a true crossfade,
      // instead of dimming their shared silhouette halfway through the blend.
      img.style.mixBlendMode = 'plus-lighter';
      img.decode().then(() => { state.ready[i] = true; }).catch(() => {});
    });
  });

  let target = 0;
  let pos = 0;
  const readScroll = () => {
    const max = scroller.scrollHeight - scroller.clientHeight;
    target = max > 0 ? scroller.scrollTop / max : 0;
  };
  scroller.addEventListener('scroll', readScroll, { passive: true });

  // ---- live effects: snow, sled spray, flour, steam, sparkles, hearts, glows ----
  let W = 0;
  let H = 0;
  const DPR = Math.min(2, window.devicePixelRatio || 1);
  function resize() {
    W = canvas.clientWidth;
    H = canvas.clientHeight;
    canvas.width = W * DPR;
    canvas.height = H * DPR;
    g.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  resize();
  window.addEventListener('resize', resize);

  const flakes = Array.from({ length: 220 }, () => ({
    x: Math.random(),
    y: Math.random(),
    z: 0.3 + Math.random() * 0.7, // depth: near flakes are bigger and faster
    w: Math.random() * Math.PI * 2,
  }));
  const bits = []; // short-lived particles: { x, y, vx, vy, life, max, kind, size }
  const spawn = (b) => bits.length < 500 && bits.push(b);

  // where a point in a shot's painting lands on screen right now
  function toScreen(i, px, py) {
    const r = frames[i].getBoundingClientRect();
    return [r.left + (px / 100) * r.width, r.top + (py / 100) * r.height, r.width / 100];
  }

  let last = performance.now();
  let alive = true;
  function frame(now) {
    if (!alive) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const t = now / 1000;
    pos += (target - pos) * (1 - Math.exp(-dt * 7));
    const moving = Math.abs(target - pos) > 0.0005;
    const f = pos * (n - 1);
    let snowAmt = 0;
    const active = [];

    const sceneWeights = shots.map((_, i) => {
      const d = f - i;
      return smooth(-0.8, -0.2, d) * (1 - smooth(0.2, 0.8, d));
    });
    let coveredWeight = 0;
    shots.forEach((shot, i) => {
      const sc = SCENES[i];
      const d = f - i; // <0 coming up, 0 centred, >0 going past
      const op = sceneWeights[i];
      coveredWeight += op;
      // Incoming scenes dissolve over an opaque outgoing painting. Fading
      // both layers independently would expose black and dim the characters.
      const compositeOpacity = coveredWeight > 0 ? op / coveredWeight : 0;
      shot.style.opacity = compositeOpacity.toFixed(5);
      shot.style.visibility = op > 0.003 ? 'visible' : 'hidden';
      if (op <= 0.003) return;
      active.push([i, op, d]);
      // the camera glides from its start framing to its end framing across the scene
      const k = smooth(-0.9, 0.9, d);
      const [a, b] = sc.cam;
      const m = reduce ? 0.3 : 1;
      const zoom = lerp(a[0], b[0], k);
      const px = lerp(a[1], b[1], k) * m;
      const py = lerp(a[2], b[2], k) * m;
      frames[i].style.transform = `translate(-50%, -50%) translate(${px}%, ${py}%) scale(${zoom.toFixed(4)})`;
      // characters move through the scene as you scroll
      (sc.chars || []).forEach((c, j) => {
        let p = smooth(-0.7, 0.55, d);
        if (c.ease === 'in') p = Math.pow(Math.min(1, Math.max(0, (d + 0.75) / 1.25)), 1.6);
        // on narrow or tall windows the painting is cropped at the sides, so pull the
        // character's path in toward the middle to keep them in view
        const vis = Math.min(1, window.innerWidth / frames[i].offsetWidth);
        const x = 50 + (lerp(c.from[0], c.to[0], p) - 50) * vis;
        const y = lerp(c.from[1], c.to[1], p);
        const rot = c.rot ? lerp(c.rot[0], c.rot[1], p) : 0;
        // a little extra parallax: characters sit nearer the camera than the painting
        const par = (k - 0.5) * -3 * m;
        const el = cels[i][j];
        el.style.left = `${x + par}%`;
        el.style.top = `${y}%`;
        el.style.transform = `translate(-50%, -100%) rotate(${rot}deg)`;
        if (c.frames) {
          // the drawings are a story told in order: each one is the next moment of the
          // scene, and scrolling through the scene steps through them like a flip book
          // (they hold still whenever the page does)
          const imgs = el.children;
          const sp = Math.min(0.999, Math.max(0, (d + 0.6) / 1.2));
          const fi = reduce ? 0 : Math.floor(sp * imgs.length);
          const state = celStates.get(el);
          if (state.ready[fi] && fi !== state.target) {
            state.from = [...state.weights];
            state.target = fi;
            state.started = now;
          }
          const blend = reduce ? 1 : Math.min(1, (now - state.started) / 110);
          for (let q = 0; q < imgs.length; q++) {
            const weight = lerp(state.from[q], q === state.target ? 1 : 0, blend);
            state.weights[q] = weight;
            imgs[q].style.opacity = weight.toFixed(5);
          }
        }
        if (c.spray && moving && op > 0.3 && p > 0.02 && p < 0.98) {
          const [sx, sy, u] = toScreen(i, x - 8, y - 6);
          for (let q = 0; q < 3; q++)
            spawn({ x: sx, y: sy, vx: -40 - Math.random() * 90, vy: -50 - Math.random() * 80, life: 0, max: 0.9, kind: 'snow', size: (1.5 + Math.random() * 3) * u * 0.12 });
        }
      });
      const fx = sc.fx || {};
      snowAmt = Math.max(snowAmt, (fx.snow || 0) * op);
      if (fx.flour && Math.random() < dt * 14 * op) {
        const [sx, sy, u] = toScreen(i, 50 + (fx.flour.x - 50) * Math.min(1, window.innerWidth / frames[i].offsetWidth) + (Math.random() - 0.5) * 8, fx.flour.y);
        spawn({ x: sx, y: sy, vx: (Math.random() - 0.5) * 20, vy: -10 - Math.random() * 20, life: 0, max: 2.4, kind: 'flour', size: (0.8 + Math.random() * 1.6) * u * 0.14 });
      }
      if (fx.confetti && Math.random() < dt * 16 * op) {
        const cf = fx.confetti;
        const [sx, sy, u] = toScreen(i, cf.x + (Math.random() - 0.5) * cf.w, cf.y);
        const cols = ['#d8343c', '#2f7d4a', '#f3d36b', '#f6f2ea', '#3a6cc0'];
        spawn({ x: sx, y: sy, vx: (Math.random() - 0.5) * 60, vy: -60 - Math.random() * 70, life: 0, max: 2.2, kind: 'confetti', size: (0.5 + Math.random() * 0.6) * u * 0.5, color: cols[Math.floor(Math.random() * cols.length)], spin: Math.random() * 6 });
      }
      if (fx.popcorn && Math.random() < dt * 6 * op) {
        const [sx, sy, u] = toScreen(i, fx.popcorn.x + (Math.random() - 0.5) * 4, fx.popcorn.y);
        spawn({ x: sx, y: sy, vx: (Math.random() - 0.5) * 70, vy: -110 - Math.random() * 60, life: 0, max: 1.3, kind: 'popcorn', size: (0.6 + Math.random() * 0.4) * u * 0.45 });
      }
      if (fx.steam && Math.random() < dt * 5 * op) {
        const [sx, sy, u] = toScreen(i, fx.steam.x + (Math.random() - 0.5) * 2, fx.steam.y);
        spawn({ x: sx, y: sy, vx: (Math.random() - 0.5) * 6, vy: -18 - Math.random() * 10, life: 0, max: 3, kind: 'steam', size: (2 + Math.random() * 2) * u * 0.5 });
      }
      if (fx.sparkle && Math.random() < dt * 9 * op) {
        const s = fx.sparkle;
        const [sx, sy, u] = toScreen(i, s.x + (Math.random() - 0.5) * s.w, s.y + (Math.random() - 0.5) * s.h);
        spawn({ x: sx, y: sy, vx: 0, vy: 0, life: 0, max: 1.1, kind: 'sparkle', size: (1 + Math.random()) * u * 0.3 });
      }
      if (fx.hearts && Math.random() < dt * 2.2 * op && smooth(-0.3, 0.1, d) > 0.5) {
        const [sx, sy, u] = toScreen(i, fx.hearts.x + (Math.random() < 0.5 ? -1 : 1) * (14 + Math.random() * 18), fx.hearts.y + Math.random() * 8);
        spawn({ x: sx, y: sy, vx: (Math.random() - 0.5) * 10, vy: -22 - Math.random() * 14, life: 0, max: 2.6, kind: 'heart', size: (1.4 + Math.random()) * u * 0.55 });
      }
    });

    g.clearRect(0, 0, W, H);
    // warm glows breathing gently in firelit and lamplit scenes
    g.globalCompositeOperation = 'lighter';
    for (const [i, op] of active) {
      const fx = SCENES[i].fx || {};
      for (const gl of fx.glow || []) {
        const [sx, sy, u] = toScreen(i, gl.x, gl.y);
        const breathe = 1 - gl.pulse + gl.pulse * (0.5 + 0.5 * Math.sin(t * 2.3 + gl.x)) * (0.85 + 0.15 * Math.sin(t * 7.1));
        const r = gl.r * u;
        const grad = g.createRadialGradient(sx, sy, 0, sx, sy, r);
        grad.addColorStop(0, `rgba(${gl.color},${0.38 * op * breathe})`);
        grad.addColorStop(1, `rgba(${gl.color},0)`);
        g.fillStyle = grad;
        g.fillRect(sx - r, sy - r, r * 2, r * 2);
      }
      if (fx.tv) {
        // the TV's blue glow washing over the fort, changing as the picture changes
        const [sx, sy, u] = toScreen(i, fx.tv.x, fx.tv.y);
        const flick = 0.75 + 0.25 * Math.sin(t * 3.1) * Math.sin(t * 1.7 + 1);
        const r = fx.tv.r * u * 3;
        const grad = g.createRadialGradient(sx, sy, 0, sx, sy, r);
        grad.addColorStop(0, `rgba(140,190,255,${0.3 * op * flick})`);
        grad.addColorStop(1, 'rgba(140,190,255,0)');
        g.fillStyle = grad;
        g.fillRect(sx - r, sy - r, r * 2, r * 2);
      }
    }
    g.globalCompositeOperation = 'source-over';

    // falling snow, at a range of depths
    if (snowAmt > 0.01) {
      for (const fl of flakes) {
        fl.y += dt * (0.03 + fl.z * 0.07);
        fl.w += dt * (0.6 + fl.z);
        fl.x += dt * 0.008 * Math.sin(fl.w);
        if (fl.y > 1.02) {
          fl.y = -0.02;
          fl.x = Math.random();
        }
        g.fillStyle = `rgba(255,255,255,${(0.35 + fl.z * 0.55) * snowAmt})`;
        g.beginPath();
        g.arc(fl.x * W, fl.y * H, 0.8 + fl.z * 2.4, 0, Math.PI * 2);
        g.fill();
      }
    }
    for (let i = bits.length - 1; i >= 0; i--) {
      const b = bits[i];
      b.life += dt;
      if (b.life > b.max) {
        bits.splice(i, 1);
        continue;
      }
      const lk = b.life / b.max;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.kind === 'snow' || b.kind === 'popcorn') b.vy += 160 * dt;
      if (b.kind === 'confetti') {
        b.vy += 60 * dt;
        b.vx *= 1 - dt * 1.5;
      }
      if (b.kind === 'flour') b.vx += Math.sin(t * 2 + b.y) * dt * 6;
      const a = lk < 0.15 ? lk / 0.15 : 1 - (lk - 0.15) / 0.85;
      if (b.kind === 'snow' || b.kind === 'flour') {
        g.fillStyle = `rgba(255,253,248,${0.9 * a})`;
        g.beginPath();
        g.arc(b.x, b.y, b.size, 0, Math.PI * 2);
        g.fill();
      } else if (b.kind === 'confetti') {
        // little scraps of wrapping paper tumbling down
        g.save();
        g.translate(b.x + Math.sin(t * 4 + b.spin) * 6, b.y);
        g.rotate(t * 3 + b.spin);
        g.scale(1, Math.abs(Math.sin(t * 5 + b.spin)) + 0.2);
        g.globalAlpha = a;
        g.fillStyle = b.color;
        g.fillRect(-b.size, -b.size * 0.6, b.size * 2, b.size * 1.2);
        g.restore();
      } else if (b.kind === 'popcorn') {
        g.fillStyle = `rgba(255,248,226,${a})`;
        for (const [ox, oy] of [[0, 0], [0.7, -0.3], [-0.6, -0.4], [0.1, -0.8]]) {
          g.beginPath();
          g.arc(b.x + ox * b.size, b.y + oy * b.size, b.size * 0.7, 0, Math.PI * 2);
          g.fill();
        }
      } else if (b.kind === 'steam') {
        g.fillStyle = `rgba(255,255,255,${0.16 * a})`;
        g.beginPath();
        g.arc(b.x + Math.sin(t * 1.5 + b.life * 2) * 6, b.y, b.size * (1 + lk), 0, Math.PI * 2);
        g.fill();
      } else if (b.kind === 'sparkle') {
        const s = b.size * Math.sin(lk * Math.PI);
        g.fillStyle = 'rgba(255,236,170,0.95)';
        g.beginPath();
        g.moveTo(b.x, b.y - s * 2);
        g.quadraticCurveTo(b.x, b.y, b.x + s * 2, b.y);
        g.quadraticCurveTo(b.x, b.y, b.x, b.y + s * 2);
        g.quadraticCurveTo(b.x, b.y, b.x - s * 2, b.y);
        g.quadraticCurveTo(b.x, b.y, b.x, b.y - s * 2);
        g.fill();
      } else if (b.kind === 'heart') {
        const s = b.size;
        const x = b.x + Math.sin(t * 2 + b.life * 3) * 5;
        g.fillStyle = `rgba(230,70,80,${0.85 * a})`;
        g.beginPath();
        g.moveTo(x, b.y + s * 0.9);
        g.bezierCurveTo(x - s * 1.6, b.y - s * 0.2, x - s * 0.8, b.y - s * 1.3, x, b.y - s * 0.4);
        g.bezierCurveTo(x + s * 0.8, b.y - s * 1.3, x + s * 1.6, b.y - s * 0.2, x, b.y + s * 0.9);
        g.fill();
      }
    }

    // captions drift up through each scene
    caps.forEach((c, i) => {
      const d = f - i;
      const op = smooth(-0.45, -0.12, d) * (1 - smooth(0.12, 0.45, d));
      c.style.opacity = op.toFixed(3);
      c.style.transform = `translate(-50%, ${(d * -46).toFixed(1)}px)`;
      c.style.pointerEvents = op > 0.6 ? 'auto' : 'none';
    });
    bar.style.width = `${(pos * 100).toFixed(1)}%`;
    requestAnimationFrame(frame);
  }
  readScroll();
  requestAnimationFrame(frame);

  const finish = () => {
    if (!alive) return;
    alive = false;
    window.removeEventListener('resize', resize);
    window.removeEventListener('keydown', firstGesture);
    // let the song fade away as the story closes
    const fade = setInterval(() => {
      song.volume = Math.max(0, song.volume - 0.05);
      if (song.volume <= 0.01) {
        song.pause();
        clearInterval(fade);
      }
    }, 80);
    root.classList.add('leaving');
    setTimeout(() => {
      root.classList.add('hidden');
      root.classList.remove('leaving');
      root.innerHTML = '';
      onDone();
    }, 800);
  };
  root.querySelector('.intro-skip').addEventListener('click', finish);
  root.querySelector('.intro-go').addEventListener('click', finish);
}

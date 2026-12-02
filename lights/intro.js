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
    chars: [{ src: 'wave', h: 50, from: [6, 98], to: [34, 97], walk: true }],
    fx: { snow: 0.8 },
    kicker: 'Once upon a December',
    title: 'This is Steph.',
    text: 'For as long as she can remember, Christmas has been her favourite time of year.',
  },
  {
    bg: 'home',
    cam: [[1.12, 3, 1], [1.04, -2, 0]],
    chars: [{ src: 'present', h: 62, from: [30, 104], to: [44, 99], walk: true }],
    fx: { glow: [{ x: 24, y: 33, r: 14, color: '255,150,60', pulse: 0.35 }], sparkle: { x: 90, y: 30, w: 14, h: 30 } },
    kicker: 'Growing up',
    title: 'Wrapping presents',
    text: 'Her family filled every December with traditions: ribbons and bows spread across the living-room floor...',
  },
  {
    bg: 'kitchen',
    cam: [[1.04, -2, 0], [1.13, 2, -2]],
    chars: [{ src: 'baking', h: 74, from: [26, 128], to: [26, 103], bob: true }],
    fx: { flour: { x: 26, y: 62 }, glow: [{ x: 8, y: 52, r: 10, color: '255,140,60', pulse: 0.3 }] },
    kicker: 'Growing up',
    title: 'Baking cookies',
    text: '...flour on her nose, and one spoonful of dough for every tray in the oven...',
  },
  {
    bg: 'hill',
    cam: [[1.08, 3, 2], [1.08, -3, -1]],
    chars: [{ src: 'sled', h: 30, from: [22, 44], to: [96, 102], rot: [16, 22], ease: 'in', spray: true }],
    fx: { snow: 0.6 },
    kicker: 'Growing up',
    title: 'Sledding',
    text: '...racing down the big hill until her cheeks went pink...',
  },
  {
    bg: 'movie',
    cam: [[1.03, 0, 0], [1.14, -4, -1]],
    fx: { tv: { x: 87, y: 44, r: 13 } },
    kicker: 'Growing up',
    title: 'Movie nights',
    text: '...and Christmas movies, watched from the best blanket fort in the world.',
  },
  {
    bg: 'station',
    cam: [[1.12, -3, 0], [1.04, 3, 0]],
    chars: [{ src: 'suitcase', h: 66, from: [22, 99], to: [52, 98], walk: true }],
    fx: { snow: 0.5, steam: { x: 15, y: 28 } },
    kicker: 'Then',
    title: 'Steph grew up',
    text: 'She packed her suitcase and moved far away, to a big city with tall buildings and a little apartment.',
  },
  {
    bg: 'apartment',
    cam: [[1.04, 0, 0], [1.16, -6, -3]],
    fx: { steam: { x: 53, y: 82 }, glow: [{ x: 64, y: 40, r: 12, color: '255,210,140', pulse: 0.12 }] },
    kicker: 'Every year',
    title: 'She counts the days',
    text: 'All year long she waits for the one thing she loves most...',
  },
  {
    bg: 'home',
    cam: [[1.16, -4, 0], [1.06, 0, 0]],
    chars: [{ src: 'family', h: 88, from: [50, 112], to: [50, 102], hug: true }],
    fx: { glow: [{ x: 24, y: 33, r: 14, color: '255,150,60', pulse: 0.35 }], hearts: { x: 50, y: 12 } },
    kicker: 'Coming home',
    title: 'Together for Christmas',
    text: '...when everyone she loves comes home, all together, for Christmas.',
  },
  {
    bg: 'village',
    cam: [[1.02, 0, 2], [1.12, -2, -1]],
    chars: [{ src: 'lights', h: 62, from: [12, 98], to: [42, 97], walk: true }],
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
                  .map(
                    (c) => `<div class="cel ${c.walk ? 'walk' : ''} ${c.bob ? 'bob' : ''} ${c.hug ? 'hug' : ''}" style="height:${c.h}%">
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
            (sc, i) => `<div class="caption ${sc.big ? 'big' : ''}" data-i="${i}">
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
    <button class="intro-skip" type="button">Skip story</button>`;
  root.classList.remove('hidden');

  const scroller = root.querySelector('.intro-scroll');
  const shots = [...root.querySelectorAll('.shot')];
  const frames = shots.map((s) => s.querySelector('.frame'));
  const cels = shots.map((s) => [...s.querySelectorAll('.cel')]);
  const caps = [...root.querySelectorAll('.caption')];
  const bar = root.querySelector('.progress span');
  const canvas = root.querySelector('.fx');
  const g = canvas.getContext('2d');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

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
    const f = pos * (n - 1);
    let snowAmt = 0;
    const active = [];

    shots.forEach((shot, i) => {
      const sc = SCENES[i];
      const d = f - i; // <0 coming up, 0 centred, >0 going past
      const op = smooth(-0.8, -0.2, d) * (1 - smooth(0.2, 0.8, d));
      shot.style.opacity = op.toFixed(3);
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
        if (c.spray && op > 0.3 && p > 0.02 && p < 0.98) {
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
      if (b.kind === 'snow') b.vy += 160 * dt;
      if (b.kind === 'flour') b.vx += Math.sin(t * 2 + b.y) * dt * 6;
      const a = lk < 0.15 ? lk / 0.15 : 1 - (lk - 0.15) / 0.85;
      if (b.kind === 'snow' || b.kind === 'flour') {
        g.fillStyle = `rgba(255,253,248,${0.9 * a})`;
        g.beginPath();
        g.arc(b.x, b.y, b.size, 0, Math.PI * 2);
        g.fill();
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

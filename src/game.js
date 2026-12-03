// VOID RUNNER - a 13KB procedural shooter
'use strict';
const W = 480, H = 640;
const cv = document.getElementById('c');
const ctx = cv.getContext('2d');
const TAU = Math.PI * 2;
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

// ---------- responsive scaling ----------
function fit() {
  const s = Math.min(innerWidth / W, innerHeight / H);
  cv.style.width = (W * s | 0) + 'px';
  cv.style.height = (H * s | 0) + 'px';
}
addEventListener('resize', fit); fit();

// ---------- themes: one visual palette per level ----------
const THEMES = [
  { bg: '#04060f', neb: ['rgba(40,20,90,', 'rgba(10,50,110,', 'rgba(90,20,70,', 'rgba(20,70,90,'], star: '#cde', ui: '#8cf', foes: ['#e59', '#d74', '#5df'] },
  { bg: '#02100a', neb: ['rgba(10,80,50,', 'rgba(20,110,60,', 'rgba(5,60,70,', 'rgba(60,90,20,'], star: '#cfe', ui: '#6f9', foes: ['#5a8', '#7c6', '#4dd'] },
  { bg: '#100304', neb: ['rgba(120,20,30,', 'rgba(140,60,10,', 'rgba(80,10,50,', 'rgba(120,40,10,'], star: '#edd', ui: '#f96', foes: ['#c55', '#e83', '#f6c'] },
  { bg: '#0f0a02', neb: ['rgba(130,90,10,', 'rgba(150,120,20,', 'rgba(90,60,10,', 'rgba(140,70,30,'], star: '#fed', ui: '#fd5', foes: ['#da3', '#fc6', '#ec8'] },
  { bg: '#020a12', neb: ['rgba(20,70,130,', 'rgba(40,110,160,', 'rgba(10,50,110,', 'rgba(60,120,180,'], star: '#def', ui: '#7df', foes: ['#6bd', '#8ce', '#4af'] },
  { bg: '#0d0312', neb: ['rgba(90,20,120,', 'rgba(130,30,100,', 'rgba(60,10,110,', 'rgba(150,40,80,'], star: '#edf', ui: '#d7f', foes: ['#b5d', '#d6a', '#e5f'] },
  { bg: '#060d02', neb: ['rgba(60,120,10,', 'rgba(90,150,20,', 'rgba(40,90,10,', 'rgba(110,140,40,'], star: '#dfe', ui: '#ad6', foes: ['#8c3', '#ac5', '#6d8'] },
  { bg: '#07030a', neb: ['rgba(120,10,40,', 'rgba(70,10,90,', 'rgba(140,30,20,', 'rgba(40,10,70,'], star: '#ecc', ui: '#f67', foes: ['#d46', '#f5a', '#94c'] }
];

// ---------- procedural textures ----------
const neb = document.createElement('canvas');
neb.width = W; neb.height = H;
function paintNebula(th) {
  const g = neb.getContext('2d');
  g.fillStyle = th.bg; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 26; i++) {
    const x = rnd(0, W), y = rnd(0, H), r = rnd(60, 220);
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    const c = th.neb[i % 4];
    gr.addColorStop(0, c + rnd(.05, .16) + ')');
    gr.addColorStop(1, c + '0)');
    g.fillStyle = gr;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const id = g.getImageData(0, 0, W, H), d = id.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - .5) * 14;
    d[i] += n; d[i + 1] += n; d[i + 2] += n + 3;
  }
  g.putImageData(id, 0, 0);
}
const scan = document.createElement('canvas');
scan.width = W; scan.height = H;
(function paintScan() {
  const g = scan.getContext('2d');
  g.strokeStyle = 'rgba(120,180,255,0.04)';
  g.lineWidth = 1;
  for (let y = 0; y < H; y += 4) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
})();
const stars = [];
for (let i = 0; i < 110; i++) stars.push({ x: rnd(0, W), y: rnd(0, H), z: rnd(.3, 1) });

// ---------- audio (all synthesized) ----------
let AC = null, master, noiseBuf, muted = false;
function audio() {
  if (AC) return true;
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    master = AC.createGain(); master.gain.value = .5;
    const comp = AC.createDynamicsCompressor();
    master.connect(comp); comp.connect(AC.destination);
    noiseBuf = AC.createBuffer(1, AC.sampleRate, AC.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    startMusic();
  } catch (e) { AC = null; }
  return !!AC;
}
function env(g, t, a, peak, dec) {
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(.0001, t + a + dec);
}
function tone(type, f0, f1, t, a, dec, vol) {
  const o = AC.createOscillator(), g = AC.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + a + dec);
  env(g, t, a, vol, dec);
  o.connect(g); g.connect(master);
  o.start(t); o.stop(t + a + dec + .05);
}
function noiseHit(t, dec, vol, f0, f1) {
  const s = AC.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
  const f = AC.createBiquadFilter(); f.type = 'lowpass';
  f.frequency.setValueAtTime(f0, t);
  f.frequency.exponentialRampToValueAtTime(f1, t + dec);
  const g = AC.createGain(); env(g, t, .005, vol, dec);
  s.connect(f); f.connect(g); g.connect(master);
  s.start(t); s.stop(t + dec + .05);
}
const now = () => AC.currentTime;
const sfx = {
  shoot() { if (AC) tone('square', 900, 240, now(), .004, .07, .07); },
  boom(big) {
    if (!AC) return;
    noiseHit(now(), big ? .6 : .3, big ? .5 : .3, big ? 2400 : 3200, 90);
    tone('sine', big ? 130 : 170, 40, now(), .005, big ? .4 : .2, big ? .5 : .3);
  },
  hit() { if (AC) noiseHit(now(), .08, .18, 5000, 900); },
  pow() {
    if (!AC) return; const t = now();
    [523, 784, 1046].forEach((f, i) => tone('triangle', f, f, t + i * .07, .01, .12, .15));
  },
  alarm() {
    if (!AC) return; const t = now();
    for (let i = 0; i < 3; i++) tone('sawtooth', 220, 440, t + i * .3, .05, .2, .12);
  },
  laser() {
    if (!AC) return;
    tone('sawtooth', 90, 700, now(), .8, .9, .12);
    noiseHit(now(), 1, .15, 300, 4000);
  }
};
// procedural music: 16-step scheduler, minor arp + bass + drums
const SCALE = [0, 3, 5, 7, 10], ROOTS = [110, 87.3, 98, 82.4];
let mStep = 0, mNext = 0;
const STEP = 60 / 132 / 4;
function sched() {
  if (!AC || muted) { mNext = AC ? AC.currentTime + .1 : 0; return; }
  while (mNext < AC.currentTime + .12) {
    const t = mNext, s = mStep % 16, bar = (mStep / 16 | 0) % 4, root = ROOTS[bar];
    if (s % 4 === 0) tone('sine', 150, 45, t, .002, .12, .4);
    if (s % 4 === 2) {
      const src = AC.createBufferSource(); src.buffer = noiseBuf;
      const f = AC.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7000;
      const g = AC.createGain(); env(g, t, .001, .06, .04);
      src.connect(f); f.connect(g); g.connect(master); src.start(t); src.stop(t + .06);
    }
    if (s % 8 === 0) tone('sawtooth', root / 2, root / 2, t, .01, STEP * 7, .12);
    if (Math.random() < .75) {
      const n = root * 2 * Math.pow(2, SCALE[(Math.random() * 5 | 0)] / 12) * (Math.random() < .3 ? 2 : 1);
      tone('square', n, n, t, .005, .11, .03);
    }
    mNext += STEP; mStep++;
  }
}
function startMusic() { mNext = AC.currentTime + .1; setInterval(sched, 40); }

// ---------- game state ----------
let state = 'title', score = 0, hi = 0, level = 0, lvT = 0, shake = 0, flash = 0, banner = 0, bannerTxt = '';
let TH = THEMES[0];
try { hi = +localStorage.getItem('vrhi') || 0; } catch (e) { }
const keys = {};
let P, bullets, ebullets, foes, parts, pups, boss;

const df = () => Math.min(1.65, 1 + level * .09);

function reset() {
  P = { x: W / 2, y: H - 80, vx: 0, vy: 0, cool: 0, sp: 1, sh: 0, inv: 2, lives: 3, tr: 0 };
  bullets = []; ebullets = []; foes = []; parts = []; pups = []; boss = null;
  score = 0; level = 0; lvT = 0; shake = 0; flash = 0;
  applyTheme(0);
}
function applyTheme(i) {
  TH = THEMES[Math.min(i, THEMES.length - 1)];
  paintNebula(TH);
}
reset();

// ---------- levels: 8 stages, 2 boss fights ----------
const LEVELS = [
  { waves: [[0, 'drift', 4], [5, 'drift', 5], [10, 'dive', 3], [15, 'drift', 6], [20, 'weaver', 3], [25, 'drift', 6]] },
  { waves: [[0, 'weaver', 4], [4, 'dive', 4], [8, 'turret', 2], [12, 'drift', 8], [16, 'weaver', 5], [20, 'mine', 4], [25, 'turret', 3]] },
  { waves: [[0, 'mine', 5], [4, 'orb', 1], [8, 'dive', 6], [12, 'weaver', 6], [16, 'orb', 2], [20, 'tank', 1], [24, 'dive', 6]] },
  { waves: [[0, 'drift', 6], [4, 'weaver', 4], [8, 'tank', 1], [12, 'dive', 6], [16, 'orb', 2], [20, 'mid', 1]] },
  { waves: [[0, 'tank', 2], [4, 'splitter', 3], [8, 'weaver', 6], [12, 'mine', 6], [16, 'orb', 3], [20, 'turret', 4], [25, 'splitter', 4]] },
  { waves: [[0, 'splitter', 4], [4, 'dive', 8], [8, 'tank', 2], [12, 'orb', 3], [16, 'weaver', 8], [20, 'mine', 8], [25, 'tank', 2]] },
  { waves: [[0, 'orb', 3], [4, 'tank', 2], [8, 'splitter', 5], [12, 'dive', 10], [16, 'turret', 4], [20, 'weaver', 8], [24, 'mine', 8], [28, 'tank', 3]] },
  { waves: [[0, 'drift', 8], [4, 'dive', 8], [8, 'orb', 3], [12, 'tank', 2], [16, 'splitter', 5], [20, 'mine', 6], [24, 'final', 1]] }
];

function spawn(type, sx, sy) {
  const x = sx !== undefined ? sx : rnd(50, W - 50);
  const y = sy !== undefined ? sy : -30;
  if (type === 'drift') foes.push({ t: 'drift', x, y, hp: 2, r: 12, ph: rnd(0, TAU), vy: rnd(60, 90), cd: rnd(1, 3), pts: 100 });
  else if (type === 'dive') foes.push({ t: 'dive', x, y, hp: 1, r: 10, vx: 0, vy: 40, tx: P.x, ty: P.y, sp: rnd(200, 260), dive: 0, pts: 150 });
  else if (type === 'weaver') foes.push({ t: 'weaver', x, y, hp: 2, r: 12, bx: x, ph: rnd(0, TAU), vy: 75, cd: rnd(.8, 2), pts: 180 });
  else if (type === 'mine') foes.push({ t: 'mine', x, y, hp: 1, r: 9, ph: rnd(0, TAU), vy: rnd(35, 55), pts: 80 });
  else if (type === 'turret') foes.push({ t: 'turret', x, y, hp: 5, r: 15, ty: rnd(80, 200), cd: 1.2, pts: 250 });
  else if (type === 'orb') foes.push({ t: 'orb', x, y: rnd(70, 160), hp: 8, r: 16, ph: rnd(0, TAU), ox: x, oy: 120, cd: 2, pts: 400 });
  else if (type === 'tank') foes.push({ t: 'tank', x, y, hp: 14, r: 20, vy: 32, cd: 2, pts: 600 });
  else if (type === 'splitter') foes.push({ t: 'splitter', x, y, hp: 3, r: 13, ph: rnd(0, TAU), vy: rnd(50, 70), pts: 200 });
  else if (type === 'mid') {
    boss = { t: 'boss', kind: 'mid', name: 'SENTINEL', x: W / 2, y: -80, hp: 80, mhp: 80, r: 34, ph: 0, cd: 1.5, cd2: 2.5, cd3: 6, pts: 3000 };
    foes.push(boss); sfx.alarm(); bannerTxt = 'WARNING'; banner = 2;
  } else if (type === 'final') {
    boss = { t: 'boss', kind: 'final', name: 'VOID CROWN', x: W / 2, y: -90, hp: 190, mhp: 190, r: 44, ph: 0, cd: 1.5, cd2: 2.5, ls: 0, lsT: 0, pts: 8000 };
    foes.push(boss); sfx.alarm(); bannerTxt = 'WARNING'; banner = 2;
  }
}
function foeShot(f, ang, sp) {
  ebullets.push({ x: f.x, y: f.y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, r: 4 });
}
function aim(f, sp) { foeShot(f, Math.atan2(P.y - f.y, P.x - f.x), sp); }
function detonate(f) {
  boom(f.x, f.y, 20, '#fa4');
  sfx.boom(0);
  const d = df();
  for (let k = 0; k < 8; k++) foeShot(f, k / 8 * TAU, 150 * d);
}
function boom(x, y, n, col, big) {
  for (let i = 0; i < n; i++) {
    const a = rnd(0, TAU), s = rnd(30, big ? 260 : 160);
    parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, l: rnd(.3, big ? 1 : .6), m: rnd(1.5, 3.5), c: col });
  }
  shake = Math.min(14, shake + (big ? 12 : 3));
}

// ---------- input ----------
addEventListener('keydown', e => {
  keys[e.code] = 1;
  if (e.code === 'KeyM') muted = !muted;
  if ((state === 'title' || state === 'over' || state === 'win') && (e.code === 'Space' || e.code === 'Enter')) { audio(); start(); }
  if (['ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) e.preventDefault();
});
addEventListener('keyup', e => keys[e.code] = 0);
let ptr = null;
cv.addEventListener('pointerdown', e => {
  audio(); if (AC && AC.state === 'suspended') AC.resume();
  if (state !== 'play') { start(); return; }
  ptr = pos(e);
});
cv.addEventListener('pointermove', e => { if (ptr) ptr = pos(e); });
addEventListener('pointerup', () => ptr = null);
function pos(e) {
  const r = cv.getBoundingClientRect();
  return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H };
}
function start() { reset(); state = 'play'; bannerTxt = 'LEVEL 1'; banner = 1.5; }

// ---------- update ----------
function upd(dt) {
  for (const s of stars) { s.y += (20 + s.z * 90) * dt; if (s.y > H) { s.y = -2; s.x = rnd(0, W); } }
  shake *= Math.pow(.001, dt); flash = Math.max(0, flash - dt * 3); banner = Math.max(0, banner - dt);
  if (state !== 'play') return;

  const d = df();
  // player
  const sp = 260;
  P.vx = ((keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0)) * sp;
  P.vy = ((keys.ArrowDown || keys.KeyS ? 1 : 0) - (keys.ArrowUp || keys.KeyW ? 1 : 0)) * sp;
  if (ptr) { P.vx = clamp((ptr.x - P.x) * 10, -sp * 1.4, sp * 1.4); P.vy = clamp((ptr.y - P.y - 40) * 10, -sp * 1.4, sp * 1.4); }
  P.x = clamp(P.x + P.vx * dt, 16, W - 16); P.y = clamp(P.y + P.vy * dt, 40, H - 24);
  P.inv = Math.max(0, P.inv - dt);
  P.cool -= dt; P.tr += dt;
  if (P.tr > .04) { P.tr = 0; parts.push({ x: P.x + rnd(-3, 3), y: P.y + 14, vx: rnd(-10, 10), vy: rnd(80, 140), l: .25, m: 2, c: '#4af' }); }
  if (P.cool <= 0) {
    P.cool = .16;
    const v = -520;
    if (P.sp === 1) bullets.push({ x: P.x, y: P.y - 14, vx: 0, vy: v, r: 4 });
    else if (P.sp === 2) { bullets.push({ x: P.x - 7, y: P.y - 8, vx: 0, vy: v, r: 4 }); bullets.push({ x: P.x + 7, y: P.y - 8, vx: 0, vy: v, r: 4 }); }
    else { bullets.push({ x: P.x, y: P.y - 14, vx: 0, vy: v, r: 4 }); bullets.push({ x: P.x - 9, y: P.y - 4, vx: -90, vy: v, r: 3 }); bullets.push({ x: P.x + 9, y: P.y - 4, vx: 90, vy: v, r: 3 }); }
    sfx.shoot();
  }

  // level waves
  lvT += dt;
  const L = LEVELS[level];
  for (const w of L.waves) if (!w.d && lvT >= w[0]) { w.d = 1; for (let i = 0; i < w[2]; i++) spawn(w[1]); }
  if (!L.waves.some(w => !w.d) && !foes.length && !ebullets.length) {
    level++;
    if (level >= LEVELS.length) {
      state = 'win';
      if (score > hi) { hi = score; try { localStorage.setItem('vrhi', hi); } catch (e) { } }
      return;
    }
    lvT = 0; for (const w of L.waves) w.d = 0;
    bannerTxt = 'LEVEL ' + (level + 1); banner = 1.5; sfx.pow();
    applyTheme(level);
    pups.push({ x: rnd(60, W - 60), y: -20, vy: 70, k: Math.random() < .15 ? 'L' : Math.random() < .5 ? 'S' : 'H', r: 9 });
  }

  // enemies
  for (let i = foes.length - 1; i >= 0; i--) {
    const f = foes[i];
    f.flash = Math.max(0, (f.flash || 0) - dt);
    if (f.t === 'drift') { f.ph += dt * 3; f.x += Math.sin(f.ph) * 60 * dt; f.y += f.vy * dt; if (f.cd-- < 0 && f.y > 0 && f.y < H - 200) { f.cd = rnd(1.5, 3) / d; aim(f, 150 * d); } }
    else if (f.t === 'weaver') { f.ph += dt * 2.2; f.x = f.bx + Math.sin(f.ph) * 110; f.y += f.vy * dt; f.cd -= dt; if (f.cd <= 0 && f.y > 0) { f.cd = rnd(1.2, 2.4) / d; aim(f, 130 * d); } }
    else if (f.t === 'mine') {
      f.ph += dt * 4; f.y += f.vy * dt;
      if (P.inv <= 0 && (f.x - P.x) ** 2 + (f.y - P.y) ** 2 < 4900) { foes.splice(i, 1); detonate(f); hurt(); continue; }
    }
    else if (f.t === 'dive') {
      if (!f.dive) { f.y += f.vy * dt; if (f.y > 60) { f.dive = 1; const a = Math.atan2(f.ty - f.y, f.tx - f.x); f.vx = Math.cos(a) * f.sp; f.vy = Math.sin(a) * f.sp; } }
      else { f.x += f.vx * dt; f.y += f.vy * dt; }
    }
    else if (f.t === 'turret') { if (f.y < f.ty) f.y += 70 * dt; f.cd -= dt; if (f.cd <= 0) { f.cd = 1.4 / d; for (let k = -1; k <= 1; k++) foeShot(f, Math.atan2(P.y - f.y, P.x - f.x) + k * .25, 180 * d); } }
    else if (f.t === 'orb') { f.ph += dt * 1.4; f.x = f.ox + Math.cos(f.ph) * 90; f.y = f.oy + Math.sin(f.ph) * 40; f.cd -= dt; if (f.cd <= 0) { f.cd = 1.8 / d; for (let k = 0; k < 10; k++) foeShot(f, k / 10 * TAU + f.ph, 130 * d); } }
    else if (f.t === 'tank') { if (f.y < 140) f.y += f.vy * dt; else f.x = clamp(f.x + Math.sin(f.ph += dt) * 50 * dt, 30, W - 30); f.cd -= dt; if (f.cd <= 0) { f.cd = 2 / d; const a = Math.atan2(P.y - f.y, P.x - f.x); for (let k = -2; k <= 2; k++) foeShot(f, a + k * .18, 160 * d); } }
    else if (f.t === 'splitter') { f.ph += dt * 2; f.x += Math.sin(f.ph) * 40 * dt; f.y += f.vy * dt; }
    else if (f.t === 'boss') updBoss(f, dt, d);
    if (f.y > H + 60 || f.x < -60 || f.x > W + 60) { foes.splice(i, 1); continue; }
    if (P.inv <= 0 && (f.x - P.x) ** 2 + (f.y - P.y) ** 2 < (f.r + 10) ** 2) {
      hurt(); f.hp -= 4; if (f.hp <= 0 && f.t !== 'boss') { foes.splice(i, 1); kill(f); }
    }
  }

  // bullets
  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i];
    b.x += b.vx * dt; b.y += b.vy * dt;
    if (b.y < -10 || b.x < -10 || b.x > W + 10) { bullets.splice(i, 1); continue; }
    let hit = 0;
    for (let j = foes.length - 1; j >= 0; j--) {
      const f = foes[j];
      if ((b.x - f.x) ** 2 + (b.y - f.y) ** 2 < (f.r + b.r) ** 2) {
        hit = 1; f.hp--; f.flash = .08;
        if (f.hp <= 0) { foes.splice(j, 1); kill(f); }
        break;
      }
    }
    if (hit) { bullets.splice(i, 1); sfx.hit(); }
  }
  for (let i = ebullets.length - 1; i >= 0; i--) {
    const b = ebullets[i];
    b.x += b.vx * dt; b.y += b.vy * dt;
    if (b.y > H + 10 || b.y < -20 || b.x < -20 || b.x > W + 20) { ebullets.splice(i, 1); continue; }
    if (P.inv <= 0 && (b.x - P.x) ** 2 + (b.y - P.y) ** 2 < (b.r + 8) ** 2) { ebullets.splice(i, 1); hurt(); }
  }
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i];
    p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= .98; p.vy *= .98; p.l -= dt;
    if (p.l <= 0) parts.splice(i, 1);
  }
  for (let i = pups.length - 1; i >= 0; i--) {
    const u = pups[i];
    u.y += u.vy * dt;
    if (u.y > H + 20) { pups.splice(i, 1); continue; }
    if ((u.x - P.x) ** 2 + (u.y - P.y) ** 2 < 400) {
      pups.splice(i, 1); sfx.pow(); flash = .5;
      if (u.k === 'S') P.sp = Math.min(3, P.sp + 1);
      else if (u.k === 'H') P.sh = 1;
      else P.lives++;
      score += 50;
    }
  }
}
function kill(f) {
  if (f.t === 'mine') { detonate(f); score += f.pts; return; }
  if (f.t === 'splitter') {
    for (let k = 0; k < 2; k++) {
      const a = rnd(0, TAU), s = rnd(160, 210);
      foes.push({ t: 'dive', x: f.x, y: f.y, hp: 1, r: 9, vx: Math.cos(a) * s, vy: Math.abs(Math.sin(a)) * s + 60, sp: 0, dive: 1, tx: P.x, ty: P.y, pts: 100 });
    }
  }
  const big = f.t === 'boss';
  boom(f.x, f.y, big ? 120 : 18, big ? '#ffd24a' : TH.foes[0], big);
  sfx.boom(big);
  score += f.pts;
  if (big) { flash = 1; bannerTxt = f.kind === 'mid' ? 'SENTINEL DOWN' : 'VOID CROWN FALLS'; banner = 2; boss = null; }
  else if (Math.random() < .12) pups.push({ x: f.x, y: f.y, vy: 80, k: Math.random() < .2 ? 'L' : Math.random() < .5 ? 'S' : 'H', r: 9 });
}
function hurt() {
  if (P.sh) { P.sh = 0; sfx.hit(); boom(P.x, P.y, 14, '#4df'); P.inv = 1.5; return; }
  P.lives--; P.inv = 2; P.sp = Math.max(1, P.sp - 1); shake = 10; flash = .6;
  boom(P.x, P.y, 40, '#f84', 1); sfx.boom(1);
  if (P.lives < 0) {
    state = 'over';
    if (score > hi) { hi = score; try { localStorage.setItem('vrhi', hi); } catch (e) { } }
  }
}
// ---------- boss fights ----------
function updBoss(f, dt, d) {
  f.ph += dt;
  if (f.y < 110) { f.y += 60 * dt; return; }
  const hp = f.hp / f.mhp;
  f.cd -= dt; f.cd2 -= dt;
  if (f.kind === 'mid') {
    f.x = W / 2 + Math.sin(f.ph * .7) * 140;
    if (f.cd <= 0) { f.cd = 1.3 / d; for (let k = -1; k <= 1; k++) foeShot(f, Math.atan2(P.y - f.y, P.x - f.x) + k * .22, 190 * d); }
    if (f.cd2 <= 0) { f.cd2 = 2.8 / d; for (let k = 0; k < 12; k++) foeShot(f, k / 12 * TAU + f.ph, 130 * d); }
    f.cd3 -= dt;
    if (f.cd3 <= 0) { f.cd3 = 6; spawn('mine', f.x, f.y + 24); }
  } else {
    if (hp > .75) {
      f.x = W / 2 + Math.sin(f.ph * .8) * 150;
      if (f.cd <= 0) { f.cd = 1 / d; for (let k = -2; k <= 2; k++) foeShot(f, Math.atan2(P.y - f.y, P.x - f.x) + k * .18, 200 * d); }
      if (f.cd2 <= 0) { f.cd2 = 2.6 / d; for (let k = 0; k < 14; k++) foeShot(f, k / 14 * TAU + f.ph, 140 * d); }
    } else if (hp > .5) {
      f.x += clamp(P.x - f.x, -70, 70) * dt;
      if (f.cd <= 0) { f.cd = .11; foeShot(f, f.ph * 5 % TAU, 170 * d); foeShot(f, (f.ph * 5 + Math.PI) % TAU, 170 * d); }
      if (f.cd2 <= 0) { f.cd2 = 3 / d; spawn('dive'); spawn('dive'); }
    } else {
      f.x += clamp(P.x - f.x, -55, 55) * dt;
      if (f.ls === 0) { f.ls = 1; f.lsT = .9; sfx.laser(); }
      if (f.ls === 1) {
        f.lsT -= dt;
        if (f.lsT <= 0) { f.ls = 2; f.lsT = 1.1; }
      } else if (f.ls === 2) {
        f.lsT -= dt;
        if (P.inv <= 0 && P.y < f.y + 20 && Math.abs(P.x - f.x) < 16) hurt();
        if (f.lsT <= 0) { f.ls = 0; f.cd2 = 1; }
      }
      if (f.cd <= 0) { f.cd = 1.8 / d; for (let k = 0; k < 10; k++) foeShot(f, k / 10 * TAU + f.ph, 150 * d); }
      if (hp < .25 && f.cd2 <= 0) { f.cd2 = 4; spawn('mine', f.x + rnd(-40, 40), f.y + 30); }
    }
  }
}

// ---------- render ----------
function draw() {
  ctx.save();
  if (shake > .3) ctx.translate(rnd(-shake, shake) * .5, rnd(-shake, shake) * .5);
  ctx.drawImage(neb, 0, 0);
  for (const s of stars) {
    ctx.globalAlpha = .3 + s.z * .7;
    ctx.fillStyle = TH.star;
    ctx.fillRect(s.x, s.y, s.z * 2, s.z * 2);
  }
  ctx.globalAlpha = 1;
  ctx.drawImage(scan, 0, 0);
  ctx.globalCompositeOperation = 'lighter';
  for (const p of parts) {
    ctx.globalAlpha = clamp(p.l * 2, 0, 1);
    ctx.fillStyle = p.c;
    ctx.fillRect(p.x - p.m / 2, p.y - p.m / 2, p.m, p.m);
  }
  ctx.globalAlpha = 1;
  if (state === 'play' || state === 'over' || state === 'win') {
    for (const u of pups) {
      ctx.strokeStyle = u.k === 'S' ? '#ff4' : u.k === 'H' ? '#4ff' : '#f4f';
      ctx.lineWidth = 2;
      ctx.strokeRect(u.x - 8, u.y - 8, 16, 16);
      ctx.fillStyle = ctx.strokeStyle;
      ctx.font = 'bold 11px monospace'; ctx.textAlign = 'center';
      ctx.fillText(u.k, u.x, u.y + 4);
    }
    ctx.fillStyle = '#7df';
    for (const b of bullets) { ctx.beginPath(); ctx.ellipse(b.x, b.y, 2.5, 9, 0, 0, TAU); ctx.fill(); }
    ctx.fillStyle = '#f66';
    for (const b of ebullets) { ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, TAU); ctx.fill(); }
    for (const f of foes) drawFoe(f);
    if (boss && boss.ls === 1 && boss.y >= 110) {
      ctx.globalAlpha = .3 + Math.sin(performance.now() / 40) * .2;
      ctx.strokeStyle = '#f44'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(boss.x, boss.y); ctx.lineTo(boss.x, H); ctx.stroke();
      ctx.globalAlpha = 1;
    }
    if (boss && boss.ls === 2 && boss.y >= 110) {
      const g = ctx.createLinearGradient(boss.x - 16, 0, boss.x + 16, 0);
      g.addColorStop(0, 'rgba(255,60,40,0)'); g.addColorStop(.5, 'rgba(255,240,220,.95)'); g.addColorStop(1, 'rgba(255,60,40,0)');
      ctx.fillStyle = g; ctx.fillRect(boss.x - 16, boss.y, 32, H - boss.y);
    }
    if (state === 'play' && (P.inv <= 0 || (performance.now() / 80 | 0) % 2)) drawShip();
  }
  ctx.globalCompositeOperation = 'source-over';

  ctx.textAlign = 'left'; ctx.font = 'bold 14px monospace'; ctx.fillStyle = TH.ui;
  ctx.fillText('SCORE ' + score, 10, 22);
  ctx.textAlign = 'right';
  ctx.fillText('HI ' + Math.max(hi, score), W - 10, 22);
  ctx.textAlign = 'left';
  ctx.fillStyle = TH.ui; ctx.font = 'bold 10px monospace';
  ctx.fillText('LV' + (level + 1), 10, 38);
  if (state === 'play') {
    ctx.fillStyle = '#f6a';
    for (let i = 0; i < P.lives; i++) { ctx.beginPath(); ctx.moveTo(48 + i * 16, 32); ctx.lineTo(42 + i * 16, 44); ctx.lineTo(54 + i * 16, 44); ctx.fill(); }
    if (P.sh) { ctx.fillStyle = '#4ff'; ctx.fillText('SHIELD', 48 + P.lives * 16 + 14, 44); }
  }
  if (boss && state === 'play' && boss.y >= 100) {
    ctx.fillStyle = '#333'; ctx.fillRect(W / 2 - 120, 30, 240, 8);
    ctx.fillStyle = '#f44'; ctx.fillRect(W / 2 - 120, 30, 240 * Math.max(0, boss.hp) / boss.mhp, 8);
    ctx.fillStyle = '#fcc'; ctx.textAlign = 'center'; ctx.font = 'bold 9px monospace';
    ctx.fillText(boss.name, W / 2, 27);
  }
  if (banner > 0) {
    ctx.globalAlpha = clamp(banner, 0, 1);
    ctx.fillStyle = bannerTxt === 'WARNING' ? '#f44' : '#ffd24a';
    ctx.textAlign = 'center'; ctx.font = 'bold 34px monospace';
    ctx.fillText(bannerTxt, W / 2, H / 2 - 60);
    ctx.globalAlpha = 1;
  }
  if (flash > 0) { ctx.fillStyle = 'rgba(255,255,255,' + flash * .35 + ')'; ctx.fillRect(0, 0, W, H); }
  if (state === 'title') title();
  if (state === 'over' || state === 'win') endScr(state === 'win');
  ctx.restore();
}
function drawShip() {
  ctx.save(); ctx.translate(P.x, P.y);
  ctx.shadowColor = '#4cf'; ctx.shadowBlur = 12;
  ctx.fillStyle = '#9df';
  ctx.beginPath(); ctx.moveTo(0, -16); ctx.lineTo(11, 12); ctx.lineTo(0, 6); ctx.lineTo(-11, 12); ctx.closePath(); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ff5';
  ctx.fillRect(-2, 4, 4, 6 + Math.sin(performance.now() / 30) * 3);
  if (P.sh) {
    ctx.strokeStyle = 'rgba(80,220,255,.7)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, 20 + Math.sin(performance.now() / 150) * 2, 0, TAU); ctx.stroke();
  }
  ctx.restore();
}
function drawFoe(f) {
  ctx.save(); ctx.translate(f.x, f.y);
  const hit = f.flash > 0;
  const C = TH.foes;
  ctx.shadowColor = hit ? '#fff' : C[0]; ctx.shadowBlur = 10;
  if (f.t === 'drift') {
    ctx.rotate(f.ph * .5);
    ctx.fillStyle = hit ? '#fff' : C[0];
    ctx.beginPath(); ctx.moveTo(0, 12); ctx.lineTo(10, -8); ctx.lineTo(0, -3); ctx.lineTo(-10, -8); ctx.closePath(); ctx.fill();
  } else if (f.t === 'weaver') {
    ctx.fillStyle = hit ? '#fff' : C[2];
    ctx.beginPath(); ctx.moveTo(-11, -6); ctx.lineTo(11, -6); ctx.lineTo(0, 12); ctx.closePath(); ctx.fill();
  } else if (f.t === 'mine') {
    ctx.rotate(f.ph);
    ctx.fillStyle = hit ? '#fff' : '#fa4';
    for (let k = 0; k < 4; k++) { ctx.rotate(TAU / 4); ctx.fillRect(-1.5, 6, 3, 8); }
    ctx.beginPath(); ctx.arc(0, 0, 5 + Math.sin(f.ph * 3) * 1.5, 0, TAU); ctx.fill();
  } else if (f.t === 'dive') {
    ctx.fillStyle = hit ? '#fff' : C[1];
    ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(9, 8); ctx.lineTo(-9, 8); ctx.closePath(); ctx.fill();
  } else if (f.t === 'turret') {
    ctx.fillStyle = hit ? '#fff' : C[0];
    ctx.beginPath(); ctx.arc(0, 0, 14, 0, TAU); ctx.fill();
    ctx.fillStyle = '#123'; ctx.beginPath(); ctx.arc(0, 0, 6, 0, TAU); ctx.fill();
  } else if (f.t === 'orb') {
    ctx.rotate(f.ph * 2);
    ctx.strokeStyle = hit ? '#fff' : C[2]; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, 14, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, 6, 0, TAU); ctx.stroke();
  } else if (f.t === 'tank') {
    ctx.fillStyle = hit ? '#fff' : C[1];
    ctx.fillRect(-18, -14, 36, 28);
    ctx.fillStyle = '#111'; ctx.fillRect(-12, -8, 24, 16);
    ctx.fillStyle = hit ? '#fff' : C[1];
    ctx.fillRect(-18, -20, 36, 5);
  } else if (f.t === 'splitter') {
    ctx.rotate(f.ph);
    ctx.fillStyle = hit ? '#fff' : C[2];
    ctx.beginPath(); ctx.moveTo(0, -13); ctx.lineTo(13, 0); ctx.lineTo(0, 13); ctx.lineTo(-13, 0); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#123'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-13, 0); ctx.lineTo(13, 0); ctx.stroke();
  } else if (f.t === 'boss') {
    if (f.kind === 'mid') {
      ctx.rotate(Math.sin(f.ph) * .3);
      ctx.fillStyle = hit ? '#fff' : '#a6e';
      ctx.beginPath();
      for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; ctx[k ? 'lineTo' : 'moveTo'](Math.cos(a) * 32, Math.sin(a) * 32); }
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fd5';
      ctx.beginPath(); ctx.arc(0, 0, 9 + Math.sin(f.ph * 7) * 2, 0, TAU); ctx.fill();
    } else {
      const pulse = 1 + Math.sin(f.ph * 5) * .04;
      ctx.scale(pulse, pulse);
      ctx.fillStyle = hit ? '#fff' : '#c35';
      ctx.beginPath(); ctx.moveTo(0, 34); ctx.lineTo(46, 0); ctx.lineTo(0, -34); ctx.lineTo(-46, 0); ctx.closePath(); ctx.fill();
      ctx.rotate(f.ph * 2);
      ctx.strokeStyle = '#f96'; ctx.lineWidth = 4;
      for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.arc(0, 0, 26, k / 3 * TAU, k / 3 * TAU + 1.2); ctx.stroke(); }
      ctx.fillStyle = '#fd5';
      ctx.beginPath(); ctx.arc(0, 0, 11 + Math.sin(f.ph * 8) * 2, 0, TAU); ctx.fill();
    }
  }
  ctx.restore();
}
function title() {
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff'; ctx.font = 'bold 52px monospace';
  ctx.shadowColor = '#4cf'; ctx.shadowBlur = 24;
  ctx.fillText('VOID RUNNER', W / 2, 210);
  ctx.shadowBlur = 0;
  ctx.font = '13px monospace'; ctx.fillStyle = '#9bd';
  ctx.fillText('ARROWS / WASD move   M mute', W / 2, 300);
  ctx.fillText('touch: drag to fly, autofire', W / 2, 322);
  ctx.fillStyle = Math.sin(performance.now() / 300) > 0 ? '#ffd24a' : '#876';
  ctx.font = 'bold 18px monospace';
  ctx.fillText('PRESS SPACE / TAP TO START', W / 2, 400);
  ctx.font = '12px monospace'; ctx.fillStyle = '#567';
  ctx.fillText('8 levels - 2 bosses - 8 enemy types', W / 2, 552);
  ctx.fillText('all graphics & sound generated by math', W / 2, 572);
}
function endScr(win) {
  ctx.fillStyle = 'rgba(0,0,10,.72)'; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = win ? '#ffd24a' : '#f55';
  ctx.font = 'bold 44px monospace';
  ctx.fillText(win ? 'YOU WIN' : 'GAME OVER', W / 2, 260);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 20px monospace';
  ctx.fillText('SCORE ' + score, W / 2, 320);
  ctx.fillStyle = '#9bd'; ctx.font = '14px monospace';
  ctx.fillText('BEST ' + hi, W / 2, 350);
  ctx.fillStyle = Math.sin(performance.now() / 300) > 0 ? '#ffd24a' : '#876';
  ctx.fillText('SPACE / TAP TO RETRY', W / 2, 430);
}

// ---------- loop ----------
let last = 0;
function loop(t) {
  const dt = Math.min(.033, (t - last) / 1000 || 0);
  last = t;
  upd(dt); draw();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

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

// ---------- procedural textures ----------
// nebula: layered radial gradients + value-noise speckle, generated once
const neb = document.createElement('canvas');
neb.width = W; neb.height = H;
(function paintNebula() {
  const g = neb.getContext('2d');
  g.fillStyle = '#04060f'; g.fillRect(0, 0, W, H);
  const cols = ['rgba(40,20,90,', 'rgba(10,50,110,', 'rgba(90,20,70,', 'rgba(20,70,90,'];
  for (let i = 0; i < 26; i++) {
    const x = rnd(0, W), y = rnd(0, H), r = rnd(60, 220);
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    const c = cols[i % 4];
    gr.addColorStop(0, c + rnd(.05, .16) + ')');
    gr.addColorStop(1, c + '0)');
    g.fillStyle = gr;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // speckle noise for texture
  const id = g.getImageData(0, 0, W, H), d = id.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - .5) * 14;
    d[i] += n; d[i + 1] += n; d[i + 2] += n + 3;
  }
  g.putImageData(id, 0, 0);
})();
// faint grid lines texture (scanline feel)
const scan = document.createElement('canvas');
scan.width = W; scan.height = H;
(function paintScan() {
  const g = scan.getContext('2d');
  g.strokeStyle = 'rgba(120,180,255,0.04)';
  g.lineWidth = 1;
  for (let y = 0; y < H; y += 4) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
})();

// parallax stars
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
function noise(t, dec, vol, f0, f1) {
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
  shoot() { if (AC) tone('square', 900, 240, now(), .004, .07, .08); },
  boom(big) {
    if (!AC) return;
    noise(now(), big ? .6 : .3, big ? .5 : .3, big ? 2400 : 3200, 90);
    tone('sine', big ? 130 : 170, 40, now(), .005, big ? .4 : .2, big ? .5 : .3);
  },
  hit() { if (AC) noise(now(), .08, .18, 5000, 900); },
  pow() {
    if (!AC) return; const t = now();
    [523, 784, 1046].forEach((f, i) => tone('triangle', f, f, t + i * .07, .01, .12, .15));
  },
  alarm() {
    if (!AC) return; const t = now();
    for (let i = 0; i < 3; i++) tone('sawtooth', 220, 440, t + i * .3, .05, .2, .12);
  }
};
// procedural music: 16-step scheduler, minor arp + bass + drums
const SCALE = [0, 3, 5, 7, 10], ROOTS = [110, 87.3, 98, 82.4];
let mStep = 0, mNext = 0, mTimer = null;
const STEP = 60 / 132 / 4;
function sched() {
  if (!AC || muted) { mNext = AC ? AC.currentTime + .1 : 0; return; }
  while (mNext < AC.currentTime + .12) {
    const t = mNext, s = mStep % 16, bar = (mStep / 16 | 0) % 4, root = ROOTS[bar];
    if (s % 4 === 0) { // kick
      tone('sine', 150, 45, t, .002, .12, .4);
    }
    if (s % 4 === 2) { // hat
      const src = AC.createBufferSource(); src.buffer = noiseBuf;
      const f = AC.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7000;
      const g = AC.createGain(); env(g, t, .001, .06, .04);
      src.connect(f); f.connect(g); g.connect(master); src.start(t); src.stop(t + .06);
    }
    if (s % 8 === 0) tone('sawtooth', root / 2, root / 2, t, .01, STEP * 7, .12); // bass
    if (Math.random() < .75) { // arp
      const n = root * 2 * Math.pow(2, SCALE[(Math.random() * 5 | 0)] / 12) * (Math.random() < .3 ? 2 : 1);
      tone('square', n, n, t, .005, .11, .035);
    }
    mNext += STEP; mStep++;
  }
}
function startMusic() { mNext = AC.currentTime + .1; mTimer = setInterval(sched, 40); }

// ---------- game state ----------
let state = 'title', score = 0, hi = 0, level = 0, lvT = 0, shake = 0, flash = 0, banner = 0, bannerTxt = '';
try { hi = +localStorage.getItem('vrhi') || 0; } catch (e) { }
const keys = {};
let P, bullets, ebullets, foes, parts, pups, boss;

function reset() {
  P = { x: W / 2, y: H - 80, vx: 0, vy: 0, cool: 0, sp: 1, sh: 0, inv: 2, lives: 3, tr: 0 };
  bullets = []; ebullets = []; foes = []; parts = []; pups = []; boss = null;
  score = 0; level = 0; lvT = 0; shake = 0; flash = 0;
}
reset();

// ---------- levels ----------
// wave: [time, type, count]
const LEVELS = [
  { waves: [[0, 'drift', 4], [4, 'drift', 5], [8, 'dive', 3], [12, 'drift', 6], [16, 'dive', 4], [20, 'turret', 2], [26, 'drift', 8]] },
  { waves: [[0, 'drift', 6], [3, 'dive', 4], [7, 'turret', 2], [10, 'orb', 1], [14, 'drift', 6], [17, 'dive', 6], [21, 'turret', 3], [26, 'orb', 2]] },
  { waves: [[0, 'dive', 6], [3, 'orb', 2], [6, 'turret', 3], [10, 'drift', 10], [14, 'dive', 8], [18, 'orb', 3], [23, 'turret', 4], [28, 'drift', 12]] },
  { waves: [[0, 'orb', 3], [4, 'turret', 4], [8, 'dive', 10], [12, 'drift', 12], [16, 'orb', 4], [20, 'turret', 5], [24, 'dive', 12], [29, 'orb', 4]] },
  { waves: [[0, 'drift', 6], [3, 'dive', 6], [6, 'orb', 3], [10, 'turret', 4], [15, 'boss', 1]] }
];

function spawn(type) {
  const x = rnd(50, W - 50);
  if (type === 'drift') foes.push({ t: 'drift', x, y: -30, hp: 2, r: 12, ph: rnd(0, TAU), vx: 0, vy: rnd(60, 90), cd: rnd(1, 3), pts: 100 });
  else if (type === 'dive') foes.push({ t: 'dive', x, y: -30, hp: 1, r: 10, vx: 0, vy: 40, tx: P.x, ty: P.y, sp: rnd(200, 260), dive: 0, pts: 150 });
  else if (type === 'turret') foes.push({ t: 'turret', x, y: -30, hp: 5, r: 15, ty: rnd(80, 200), cd: 1.2, pts: 250 });
  else if (type === 'orb') foes.push({ t: 'orb', x, y: rnd(70, 160), hp: 8, r: 16, ph: rnd(0, TAU), ox: x, oy: 120, cd: 2, pts: 400 });
  else if (type === 'boss') {
    boss = { x: W / 2, y: -80, hp: 130, mhp: 130, r: 42, ph: 0, cd: 1.5, cd2: 2.5, pts: 5000 };
    foes.push(boss); sfx.alarm(); bannerTxt = 'WARNING'; banner = 2;
  }
}
function foeShot(f, ang, sp) {
  ebullets.push({ x: f.x, y: f.y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, r: 4 });
}
function aim(f, sp) { foeShot(f, Math.atan2(P.y - f.y, P.x - f.x), sp); }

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
  if (e.code === 'KeyM') { muted = !muted; }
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
  // stars always drift
  for (const s of stars) { s.y += (20 + s.z * 90) * dt; if (s.y > H) { s.y = -2; s.x = rnd(0, W); } }
  shake *= Math.pow(.001, dt); flash = Math.max(0, flash - dt * 3); banner = Math.max(0, banner - dt);
  if (state !== 'play') return;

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
    if (level >= LEVELS.length) { state = 'win'; if (score > hi) { hi = score; try { localStorage.setItem('vrhi', hi); } catch (e) { } } return; }
    lvT = 0; for (const w of L.waves) w.d = 0;
    bannerTxt = 'LEVEL ' + (level + 1); banner = 1.5; sfx.pow();
    if (Math.random() < 1) pups.push({ x: rnd(60, W - 60), y: -20, vy: 70, k: Math.random() < .15 ? 'L' : Math.random() < .5 ? 'S' : 'H', r: 9 });
  }

  // enemies
  for (let i = foes.length - 1; i >= 0; i--) {
    const f = foes[i];
    if (f.t === 'drift') { f.ph += dt * 3; f.x += Math.sin(f.ph) * 60 * dt; f.y += f.vy * dt; if (f.cd-- < 0 && f.y > 0 && f.y < H - 200) { f.cd = rnd(1.5, 3); aim(f, 150); } }
    else if (f.t === 'dive') {
      if (!f.dive) { f.y += f.vy * dt; if (f.y > 60) { f.dive = 1; const a = Math.atan2(f.ty - f.y, f.tx - f.x); f.vx = Math.cos(a) * f.sp; f.vy = Math.sin(a) * f.sp; } }
      else { f.x += f.vx * dt; f.y += f.vy * dt; }
    }
    else if (f.t === 'turret') { if (f.y < f.ty) f.y += 70 * dt; f.cd -= dt; if (f.cd <= 0) { f.cd = 1.4; for (let k = -1; k <= 1; k++) foeShot(f, Math.atan2(P.y - f.y, P.x - f.x) + k * .25, 180); } }
    else if (f.t === 'orb') { f.ph += dt * 1.4; f.x = f.ox + Math.cos(f.ph) * 90; f.y = f.oy + Math.sin(f.ph) * 40; f.cd -= dt; if (f.cd <= 0) { f.cd = 1.8; for (let k = 0; k < 10; k++) foeShot(f, k / 10 * TAU + f.ph, 130); } }
    else if (f.t === 'boss') updBoss(f, dt);
    if (f.y > H + 60 || f.x < -60 || f.x > W + 60) { foes.splice(i, 1); continue; }
    // collide with player
    if (P.inv <= 0 && (f.x - P.x) ** 2 + (f.y - P.y) ** 2 < (f.r + 10) ** 2) {
      hurt(); f.hp -= 4; if (f.hp <= 0 && f !== boss) { foes.splice(i, 1); kill(f); }
    }
  }

  // boss handled in updBoss; bullets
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
  // particles
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i];
    p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= .98; p.vy *= .98; p.l -= dt;
    if (p.l <= 0) parts.splice(i, 1);
  }
  // powerups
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
  const big = f === boss;
  boom(f.x, f.y, big ? 120 : 18, big ? '#ffd24a' : '#f83', big);
  sfx.boom(big);
  score += f.pts;
  if (big) { flash = 1; bannerTxt = 'BOSS DOWN'; banner = 2; }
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
function updBoss(f, dt) {
  f.ph += dt;
  if (f.y < 100) { f.y += 60 * dt; return; }
  f.x = W / 2 + Math.sin(f.ph * .8) * 150;
  const hpr = f.hp / f.mhp;
  f.cd -= dt; f.cd2 -= dt;
  if (hpr > .66) {
    if (f.cd <= 0) { f.cd = 1; for (let k = -1; k <= 1; k++) foeShot(f, Math.atan2(P.y - f.y, P.x - f.x) + k * .2, 200); }
  } else if (hpr > .33) {
    if (f.cd <= 0) { f.cd = 1.6; for (let k = 0; k < 14; k++) foeShot(f, k / 14 * TAU + f.ph, 140); }
    if (f.cd2 <= 0) { f.cd2 = 3; spawn('dive'); }
  } else {
    if (f.cd <= 0) { f.cd = .12; foeShot(f, f.ph * 6 % TAU, 190); foeShot(f, (f.ph * 6 + Math.PI) % TAU, 190); }
    if (f.cd2 <= 0) { f.cd2 = 2.5; aim(f, 240); }
  }
}

// ---------- render ----------
function draw() {
  ctx.save();
  if (shake > .3) ctx.translate(rnd(-shake, shake) * .5, rnd(-shake, shake) * .5);
  ctx.drawImage(neb, 0, 0);
  // stars
  for (const s of stars) {
    ctx.globalAlpha = .3 + s.z * .7;
    ctx.fillStyle = '#cde';
    ctx.fillRect(s.x, s.y, s.z * 2, s.z * 2);
  }
  ctx.globalAlpha = 1;
  ctx.drawImage(scan, 0, 0);
  ctx.globalCompositeOperation = 'lighter';

  // particles
  for (const p of parts) {
    ctx.globalAlpha = clamp(p.l * 2, 0, 1);
    ctx.fillStyle = p.c;
    ctx.fillRect(p.x - p.m / 2, p.y - p.m / 2, p.m, p.m);
  }
  ctx.globalAlpha = 1;

  if (state === 'play' || state === 'over' || state === 'win') {
    // powerups
    for (const u of pups) {
      ctx.strokeStyle = u.k === 'S' ? '#ff4' : u.k === 'H' ? '#4ff' : '#f4f';
      ctx.lineWidth = 2;
      ctx.strokeRect(u.x - 8, u.y - 8, 16, 16);
      ctx.fillStyle = ctx.strokeStyle;
      ctx.font = 'bold 11px monospace'; ctx.textAlign = 'center';
      ctx.fillText(u.k, u.x, u.y + 4);
    }
    // player bullets
    ctx.fillStyle = '#7df';
    for (const b of bullets) { ctx.beginPath(); ctx.ellipse(b.x, b.y, 2.5, 9, 0, 0, TAU); ctx.fill(); }
    // enemy bullets
    ctx.fillStyle = '#f66';
    for (const b of ebullets) { ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, TAU); ctx.fill(); }
    // enemies
    for (const f of foes) drawFoe(f);
    // player
    if (state === 'play' && (P.inv <= 0 || (performance.now() / 80 | 0) % 2)) drawShip();
  }
  ctx.globalCompositeOperation = 'source-over';

  // HUD
  ctx.textAlign = 'left'; ctx.font = 'bold 14px monospace'; ctx.fillStyle = '#8cf';
  ctx.fillText('SCORE ' + score, 10, 22);
  ctx.textAlign = 'right';
  ctx.fillText('HI ' + Math.max(hi, score), W - 10, 22);
  if (state === 'play') {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#f6a';
    for (let i = 0; i < P.lives; i++) { ctx.beginPath(); ctx.moveTo(14 + i * 16, 32); ctx.lineTo(8 + i * 16, 44); ctx.lineTo(20 + i * 16, 44); ctx.fill(); }
    if (P.sh) { ctx.fillStyle = '#4ff'; ctx.fillText('SHIELD', 70, 44); }
  }
  if (boss && state === 'play') {
    ctx.fillStyle = '#333'; ctx.fillRect(W / 2 - 120, 30, 240, 8);
    ctx.fillStyle = '#f44'; ctx.fillRect(W / 2 - 120, 30, 240 * boss.hp / boss.mhp, 8);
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
  const hit = f.flash > 0; f.flash = Math.max(0, (f.flash || 0) - .016);
  ctx.shadowColor = hit ? '#fff' : '#f4a'; ctx.shadowBlur = 10;
  if (f.t === 'drift') {
    ctx.rotate(f.ph * .5);
    ctx.fillStyle = hit ? '#fff' : '#e59';
    ctx.beginPath(); ctx.moveTo(0, 12); ctx.lineTo(10, -8); ctx.lineTo(0, -3); ctx.lineTo(-10, -8); ctx.closePath(); ctx.fill();
  } else if (f.t === 'dive') {
    ctx.fillStyle = hit ? '#fff' : '#d74';
    ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(9, 8); ctx.lineTo(-9, 8); ctx.closePath(); ctx.fill();
  } else if (f.t === 'turret') {
    ctx.fillStyle = hit ? '#fff' : '#a6e';
    ctx.beginPath(); ctx.arc(0, 0, 14, 0, TAU); ctx.fill();
    ctx.fillStyle = '#123'; ctx.beginPath(); ctx.arc(0, 0, 6, 0, TAU); ctx.fill();
  } else if (f.t === 'orb') {
    ctx.rotate(f.ph * 2);
    ctx.strokeStyle = hit ? '#fff' : '#5df'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, 14, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, 6, 0, TAU); ctx.stroke();
  } else if (f.t === 'boss') {
    const pulse = 1 + Math.sin(f.ph * 5) * .04;
    ctx.scale(pulse, pulse);
    ctx.fillStyle = hit ? '#fff' : '#c35';
    ctx.beginPath(); ctx.moveTo(0, 30); ctx.lineTo(42, 0); ctx.lineTo(20, -26); ctx.lineTo(-20, -26); ctx.lineTo(-42, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fd5';
    ctx.beginPath(); ctx.arc(0, 0, 10 + Math.sin(f.ph * 8) * 2, 0, TAU); ctx.fill();
    ctx.fillStyle = '#812'; ctx.fillRect(-42, -8, 84, 6);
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
  ctx.fillText('5 levels - all graphics & sound generated by math', W / 2, 560);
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

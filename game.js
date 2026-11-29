'use strict';
/* ===== Константы ===== */
const N = 8, CS = 80, BX = 40, BY = 250, VW = 720, VH = 1280;
const PRICE = [30, 50, 60, 40], AD_GAP = 180000;
const COL = [['#ff8fa0', '#e0163a', '#7a0018'], ['#8dffbb', '#12b857', '#04612c'], ['#9fcfff', '#2468ff', '#0a2a8f'],
  ['#ffd0a0', '#ff8a1f', '#9a3d00'], ['#e8b4ff', '#9a3cf0', '#4a0f8a'], ['#fff2a8', '#f0c030', '#8a6200']];
const I18N = {
  ru: { title: 'Сокровища\nПирамиды', play: 'Играть', level: 'Уровень', moves: 'Ходы', best: 'Рекорд', pause: 'Пауза', resume: 'Продолжить', ok: 'Закрыть',
    snd: 'Звук', on: 'вкл', off: 'выкл', lang: 'Язык', menu: 'В меню', settings: 'Настройки', win: 'Уровень пройден!', reward: 'Награда: ', next: 'Дальше',
    out: 'Ходы закончились!', outb: 'Не хватило очков до цели', plus5: '+5 ходов (видео)', retry: 'Заново', shuf: 'Нет ходов — перемешиваем!',
    noCoins: 'Не хватает монет', ask: 'Посмотреть видео и получить +1 бустер?', watch: 'Смотреть', no: 'Нет', combo: 'Комбо', dbl: 'Двойной ряд!',
    hint: 'Смахните фишку к соседней, чтобы собрать 3 в ряд', names: ['Кирка', 'Бомба', 'Цвет', 'Микс'],
    pick: ['Выберите фишку для разбития', 'Выберите центр взрыва', 'Выберите цвет для удаления'] },
  en: { title: 'Treasures of\nthe Pyramid', play: 'Play', level: 'Level', moves: 'Moves', best: 'Best', pause: 'Paused', resume: 'Resume', ok: 'Close',
    snd: 'Sound', on: 'on', off: 'off', lang: 'Language', menu: 'Menu', settings: 'Settings', win: 'Level complete!', reward: 'Reward: ', next: 'Next',
    out: 'Out of moves!', outb: 'You fell short of the goal', plus5: '+5 moves (video)', retry: 'Retry', shuf: 'No moves — shuffling!',
    noCoins: 'Not enough coins', ask: 'Watch a video to get +1 booster?', watch: 'Watch', no: 'No', combo: 'Combo', dbl: 'Double line!',
    hint: 'Swipe a gem onto its neighbor to match 3 in a row', names: ['Pickaxe', 'Bomb', 'Color', 'Mix'],
    pick: ['Pick a gem to smash', 'Pick the blast center', 'Pick a color to remove'] }
};
const cv = document.getElementById('c'), ctx = cv.getContext('2d');
let W = 0, H = 0, sc = 1, ox = 0, oy = 0, bg = null;
let inVK = false, cloudReady = false, lastAd = Date.now(), adPaused = false, hidden = false;
let D = { level: 1, coins: 60, boost: [1, 1, 1, 1], best: 0, snd: 1, lang: null, tut: 0 };
let grid = [], nTypes = 5, score = 0, goal = 0, moves = 0, level = 1, busy = false, scene = 'menu', modal = null, tool = null;
let sel = null, drag = null, hint = null, shake = 0, tm = 0, coinPop = 0, starT = 0, toast = null;
let parts = [], texts = [], coinsFly = [], ghosts = [], timers = [], settlers = [], ui = [];
const rand = n => Math.floor(Math.random() * n);
const L = k => I18N[D.lang || 'en'][k];
const cx = c => BX + (c + .5) * CS, cy = r => BY + (r + .5) * CS;
const langOf = s => (['ru', 'be', 'kk', 'uk', 'uz'].includes(String(s || '').slice(0, 2).toLowerCase()) ? 'ru' : 'en');

/* ===== Сохранения ===== */
let saveT = 0;
function fixCoins() { D.coins = Math.max(0, Math.round(Number(D.coins) || 0)); }
function save() {
  fixCoins();
  try { localStorage.setItem('pyr_m3', JSON.stringify(D)); } catch (e) {}
  clearTimeout(saveT);
  saveT = setTimeout(cloudSave, 1500);
}
function merge(d) {
  if (!d || typeof d !== 'object') return;
  if ((d.level || 0) > D.level || ((d.level || 0) === D.level && (d.coins || 0) > D.coins)) {
    const lg = D.lang; Object.assign(D, d); D.lang = D.lang || lg;
  }
  D.best = Math.max(D.best, d.best || 0);
  D.boost = [0, 1, 2, 3].map(i => Math.max(0, Math.round(+(D.boost && D.boost[i]) || 0)));
  fixCoins(); D.level = Math.max(1, Math.round(+D.level || 1)); D.best = Math.round(+D.best || 0);
}
function loadLocal() {
  try { merge(JSON.parse(localStorage.getItem('pyr_m3'))); } catch (e) {}
  fixCoins(); save();
  if (!D.lang) {
    let vl = null; try { vl = new URLSearchParams(location.search).get('vk_language'); } catch (e) {}
    D.lang = langOf(vl || navigator.language);
  }
}

/* ===== Звук (Web Audio) ===== */
let AC = null, master = null;
function ac() {
  if (!AC) {
    try { AC = new (window.AudioContext || window.webkitAudioContext)(); master = AC.createGain(); master.connect(AC.destination); } catch (e) {}
  }
  if (AC && AC.state === 'suspended' && !hidden) AC.resume();
  applyMute();
  return AC;
}
function applyMute() { if (master) master.gain.value = (D.snd && !adPaused && !hidden) ? 0.5 : 0; }
function tone(f, d = .12, type = 'sine', v = .2, slide = 0, delay = 0) {
  if (!ac() || master.gain.value === 0) return;
  const t = AC.currentTime + delay, o = AC.createOscillator(), g = AC.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + slide), t + d);
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + d);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + d + .02);
}
function noise(d = .4, v = .5) {
  if (!ac() || master.gain.value === 0) return;
  const n = AC.sampleRate * d, b = AC.createBuffer(1, n, AC.sampleRate), a = b.getChannelData(0);
  for (let i = 0; i < n; i++) a[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain();
  f.type = 'lowpass'; f.frequency.value = 900; g.gain.value = v; s.buffer = b;
  s.connect(f); f.connect(g); g.connect(master); s.start();
}
const PENT = [392, 440, 523, 587, 659, 784, 880, 988, 1047, 1175];
const sfx = {
  swap: () => tone(520, .08, 'triangle', .15, 220),
  bad: () => tone(220, .18, 'sawtooth', .1, -90),
  click: () => tone(660, .05, 'triangle', .1),
  match: c => { const f = PENT[Math.min(c - 1, 9)]; tone(f, .22, 'triangle', .22); tone(f * 2, .16, 'sine', .08, 0, .03); },
  bomb: () => { noise(.5, .7); tone(120, .45, 'sawtooth', .3, -80); },
  coin: () => { tone(1319, .07, 'square', .07); tone(1760, .13, 'square', .07, 0, .07); },
  shuf: () => { for (let i = 0; i < 6; i++) tone(300 + i * 70, .09, 'triangle', .12, 0, i * .05); },
  win: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, .3, 'triangle', .22, 0, i * .11))
};
document.addEventListener('visibilitychange', () => {
  hidden = document.hidden; applyMute();
  if (AC) { try { hidden ? AC.suspend() : AC.resume(); } catch (e) {} }
});

/* ===== VK Bridge: реклама и облако ===== */
function detectVK() {
  try {
    if (!window.vkBridge || typeof window.vkBridge.send !== 'function') return false;
    if (typeof window.vkBridge.isEmbedded === 'function') return !!window.vkBridge.isEmbedded();
    return /[?&]vk_/.test(location.search);
  } catch (e) { return false; }
}
function withTimeout(p, ms) {
  return Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
}
function cloudSave() {
  try {
    if (inVK && cloudReady && window.vkBridge) {
      window.vkBridge.send('VKWebAppStorageSet', { key: 'save_data', value: JSON.stringify(D) }).catch(() => {});
    }
  } catch (e) {}
}
function adPause(v) { adPaused = v; applyMute(); }
function inter(cb) {
  if (!inVK || Date.now() - lastAd < AD_GAP) { cb(); return; }
  adPause(true);
  try {
    window.vkBridge.send('VKWebAppShowNativeAds', { ad_format: 'interstitial' })
      .then(data => { if (data && data.result) lastAd = Date.now(); })
      .catch(() => {})
      .finally(() => { adPause(false); cb(); });
  } catch (e) { adPause(false); cb(); }
}
function rewarded(cb) {
  if (adPaused) return;
  adPause(true);
  if (!inVK) {
    setTimeout(() => { try { cb(); } finally { adPause(false); } }, 1000);
    return;
  }
  try {
    window.vkBridge.send('VKWebAppShowNativeAds', { ad_format: 'reward' })
      .then(data => { if (data && data.result) cb(); })
      .catch(() => {})
      .finally(() => { lastAd = Date.now(); adPause(false); });
  } catch (e) { adPause(false); }
}

/* ===== Отрисовка спрайтов камней ===== */
function shape(t) {
  const poly = (n, a0, rx, ry) => Array.from({ length: n }, (_, i) => { const a = a0 + i * 2 * Math.PI / n; return [Math.cos(a) * rx, Math.sin(a) * ry]; });
  return [
    [[0, -1], [.82, 0], [0, 1], [-.82, 0]],
    [[-.55, -.88], [.55, -.88], [.88, -.55], [.88, .55], [.55, .88], [-.55, .88], [-.88, .55], [-.88, -.55]],
    poly(14, 0, .9, .9), poly(6, -Math.PI / 2, .95, .95), poly(5, Math.PI / 2, .95, .95),
    [[-.72, -.5], [.72, -.5], [.96, .55], [-.96, .55]]
  ][t];
}
function sprite(t) {
  const s = 128, c = document.createElement('canvas'); c.width = c.height = s;
  const g = c.getContext('2d'), [l, m, d] = COL[t], P = shape(t).map(p => [64 + p[0] * 52, 62 + p[1] * 52]);
  const path = pts => { g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); };
  g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 8; g.shadowOffsetY = 4;
  const gr = g.createLinearGradient(14, 10, 114, 114); gr.addColorStop(0, l); gr.addColorStop(.5, m); gr.addColorStop(1, d);
  path(P); g.fillStyle = gr; g.fill(); g.shadowColor = 'transparent'; g.lineWidth = 3; g.strokeStyle = d; g.stroke();
  const I = P.map(p => [64 + (p[0] - 64) * .55, 62 + (p[1] - 62) * .55]);
  P.forEach((p, i) => {
    const q = P[(i + 1) % P.length], a = I[i], b = I[(i + 1) % P.length];
    g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.lineTo(b[0], b[1]); g.lineTo(a[0], a[1]); g.closePath();
    g.fillStyle = i % 2 ? 'rgba(255,255,255,.3)' : 'rgba(0,0,0,.22)'; g.fill();
  });
  path(I); g.fillStyle = 'rgba(255,255,255,.16)'; g.fill(); g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 1.5; g.stroke();
  g.fillStyle = 'rgba(255,255,255,.9)'; g.beginPath(); g.ellipse(44, 36, 11, 5, -.7, 0, 7); g.fill();
  g.beginPath(); g.arc(84, 88, 3.5, 0, 7); g.fill();
  return c;
}
const SPR = [0, 1, 2, 3, 4, 5].map(sprite);

/* ===== Фон и размеры ===== */
function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  W = cv.width = Math.floor(innerWidth * dpr); H = cv.height = Math.floor(innerHeight * dpr);
  sc = Math.min(W / VW, H / VH); ox = (W - VW * sc) / 2; oy = (H - VH * sc) / 2;
  buildBg();
}
function buildBg() {
  bg = document.createElement('canvas'); bg.width = W; bg.height = H;
  const g = bg.getContext('2d');
  let gr = g.createRadialGradient(W / 2, H * .4, 50, W / 2, H / 2, Math.max(W, H) * .75);
  gr.addColorStop(0, '#4a3a2a'); gr.addColorStop(1, '#120b07'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  const bh = 70 * sc, bw = 140 * sc; let seed = 7; const rn = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let y = 0, row = 0; y < H; y += bh, row++) for (let x = -(row % 2) * bw / 2; x < W; x += bw) {
    g.fillStyle = `rgba(${rn() < .5 ? '0,0,0' : '255,220,150'},${.04 + rn() * .07})`; g.fillRect(x + 2, y + 2, bw - 4, bh - 4);
    g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 2; g.strokeRect(x, y, bw, bh);
  }
  gr = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * .3, W / 2, H / 2, Math.max(W, H) * .8);
  gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,.75)'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  g.save(); g.setTransform(sc, 0, 0, sc, ox, oy);
  g.strokeStyle = 'rgba(240,190,70,.2)'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(360, 40); g.lineTo(690, 1240); g.lineTo(30, 1240); g.closePath(); g.stroke();
  for (let i = 1; i < 6; i++) { const y = 40 + i * 200; g.beginPath(); g.moveTo(360 - (y - 40) * .275, y); g.lineTo(360 + (y - 40) * .275, y); g.stroke(); }
  g.strokeStyle = 'rgba(240,190,70,.55)'; g.lineWidth = 5; g.strokeRect(8, 8, 704, 1264);
  g.fillStyle = 'rgba(240,190,70,.5)';
  for (let x = 36; x < 700; x += 40) for (const y of [26, 1254]) { g.beginPath(); g.moveTo(x, y - 8); g.lineTo(x + 8, y); g.lineTo(x, y + 8); g.lineTo(x - 8, y); g.fill(); }
  g.restore();
}

/* ===== Игровая логика ===== */
function newGem(t, r, c) { return { t, r, c, x: c, y: r, v: 3 }; }
function swapT(a, b, c, d) { const t = grid[a][b].t; grid[a][b].t = grid[c][d].t; grid[c][d].t = t; }
function m3(r, c) {
  const t = grid[r][c].t; let h = 1, v = 1;
  for (let i = c - 1; i >= 0 && grid[r][i].t === t; i--) h++;
  for (let i = c + 1; i < N && grid[r][i].t === t; i++) h++;
  for (let i = r - 1; i >= 0 && grid[i][c].t === t; i--) v++;
  for (let i = r + 1; i < N && grid[i][c].t === t; i++) v++;
  return h >= 3 || v >= 3;
}
function findMove() {
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) for (const [dr, dc] of [[0, 1], [1, 0]]) {
    const r2 = r + dr, c2 = c + dc; if (r2 >= N || c2 >= N) continue;
    swapT(r, c, r2, c2); const ok = m3(r, c) || m3(r2, c2); swapT(r, c, r2, c2);
    if (ok) return [[r, c], [r2, c2]];
  }
  return null;
}
function findRuns() {
  const R = [];
  for (let r = 0; r < N; r++) for (let c = 0; c < N;) {
    let e = c; while (e + 1 < N && grid[r][e + 1].t === grid[r][c].t) e++;
    if (e - c >= 2) { const a = []; for (let i = c; i <= e; i++) a.push([r, i]); R.push(a); }
    c = e + 1;
  }
  for (let c = 0; c < N; c++) for (let r = 0; r < N;) {
    let e = r; while (e + 1 < N && grid[e + 1][c].t === grid[r][c].t) e++;
    if (e - r >= 2) { const a = []; for (let i = r; i <= e; i++) a.push([i, c]); R.push(a); }
    r = e + 1;
  }
  return R;
}
function params(l) { const m = 20 + Math.min(10, l >> 2), per = Math.min(45 + 3 * l, 110); return { moves: m, goal: Math.round(m * per / 50) * 50 }; }
function genBoard() {
  nTypes = level < 3 ? 5 : 6;
  do {
    grid = [];
    for (let r = 0; r < N; r++) {
      grid[r] = [];
      for (let c = 0; c < N; c++) {
        let t;
        do t = rand(nTypes); while ((c > 1 && grid[r][c - 1].t === t && grid[r][c - 2].t === t) || (r > 1 && grid[r - 1][c].t === t && grid[r - 2][c].t === t));
        const g = newGem(t, r, c); g.y = r - 9 - c * .25; grid[r][c] = g;
      }
    }
  } while (!findMove());
}
function startLevel() {
  level = D.level; const p = params(level); moves = p.moves; goal = p.goal; score = 0;
  genBoard(); busy = false; tool = null; sel = null; drag = null; modal = null; toast = null; scene = 'play';
  hint = D.tut ? null : findMove();
}
function doSwap(a, b, c, d) {
  const g1 = grid[a][b], g2 = grid[c][d]; grid[a][b] = g2; grid[c][d] = g1;
  g1.r = c; g1.c = d; g2.r = a; g2.c = b; g1.v = g2.v = 8;
}
function clearCells(cells) {
  for (const [r, c] of cells) {
    const g = grid[r][c]; if (!g) continue; grid[r][c] = null;
    ghosts.push({ t: g.t, x: g.x, y: g.y, a: 0 }); burst(BX + (g.x + .5) * CS, BY + (g.y + .5) * CS, g.t);
  }
}
function collapse() {
  for (let c = 0; c < N; c++) {
    let w = N - 1;
    for (let r = N - 1; r >= 0; r--) {
      const g = grid[r][c];
      if (g) { if (r !== w) { grid[w][c] = g; grid[r][c] = null; g.r = w; g.v = 3; } w--; }
    }
    for (let r = w; r >= 0; r--) { const g = newGem(rand(nTypes), r, c); g.y = -1 - (w - r); grid[r][c] = g; }
  }
}
function wait(ms) { return new Promise(r => timers.push({ t: ms / 1000, r })); }
function settle() { return new Promise(r => settlers.push(r)); }
function allSettled() {
  for (const row of grid) for (const g of row) if (g && (Math.abs(g.x - g.c) > .001 || Math.abs(g.y - g.r) > .001)) return false;
  return true;
}
async function cascade() {
  let combo = 0;
  for (;;) {
    const runs = findRuns(); if (!runs.length) break;
    combo++; const set = new Map(); let gain = 0;
    runs.forEach(rn => rn.forEach(([r, c]) => set.set(r * 8 + c, [r, c])));
    runs.forEach(rn => {
      const n = rn.length, [r, c] = rn[n >> 1]; let g = Math.round((n * 10 + (n === 4 ? 40 : n >= 5 ? 120 : 0)) * combo); gain += g;
      addText('+' + g, cx(c), cy(r), combo > 1 ? '#ffdf6b' : '#fff', 40 + n * 2);
      if (n >= 4) dropCoins(rn, n === 4 ? 2 : 5);
    });
    if (runs.length >= 2) {
      const k = runs.length - 1, bonus = Math.round(60 * k * combo); gain += bonus;
      dropCoins([...set.values()], 3 * k);
      addText(L('dbl') + (runs.length > 2 ? ' x' + runs.length : '') + '  +' + bonus, VW / 2, BY + 240, '#7dffb0', 52);
    }
    score += gain; sfx.match(combo);
    if (combo > 1) addText(L('combo') + ' x' + combo, VW / 2, BY + 320, '#ffb347', 60);
    clearCells([...set.values()]); await wait(260); collapse(); await settle();
  }
}
async function trySwap(r1, c1, r2, c2) {
  if (busy || modal || adPaused || moves <= 0) return;
  busy = true; sel = null; drag = null; hint = null;
  doSwap(r1, c1, r2, c2); sfx.swap(); await settle();
  if (!findRuns().length) { doSwap(r1, c1, r2, c2); sfx.bad(); await settle(); busy = false; return; }
  moves--; D.tut = 1; save(); await cascade(); await afterMove();
}
async function afterMove() {
  if (score >= goal) return win();
  if (moves <= 0) return lose();
  if (!findMove()) await shuffleBoard(true);
  busy = false;
}
async function shuffleBoard(note) {
  if (note) { setToast(L('shuf'), 2.4); await wait(600); }
  const gs = []; grid.forEach(r => r.forEach(g => gs.push(g)));
  let ok = false;
  for (let i = 0; i < 300 && !ok; i++) {
    for (let k = gs.length - 1; k > 0; k--) { const j = rand(k + 1); [gs[k], gs[j]] = [gs[j], gs[k]]; }
    gs.forEach((g, k) => { grid[k >> 3][k & 7] = g; });
    ok = !findRuns().length && !!findMove();
  }
  if (!ok) genBoard();
  else gs.forEach((g, k) => { g.r = k >> 3; g.c = k & 7; g.v = 5; });
  shake = 8; sfx.shuf(); await settle();
}
async function applyTool(r, c) {
  const k = tool; tool = null; toast = null; busy = true; D.boost[k]--; save();
  let cells = [];
  if (k === 0) { cells = [[r, c]]; sfx.match(3); }
  else if (k === 1) {
    for (let i = r - 1; i <= r + 1; i++) for (let j = c - 1; j <= c + 1; j++) if (i >= 0 && j >= 0 && i < N && j < N) cells.push([i, j]);
    shake = 22; sfx.bomb();
  } else {
    const t = grid[r][c].t; grid.forEach((row, i) => row.forEach((g, j) => { if (g.t === t) cells.push([i, j]); })); sfx.bomb();
  }
  const gain = cells.length * 10; score += gain; addText('+' + gain, cx(c), cy(r), '#ffdf6b', 52);
  clearCells(cells); await wait(260); collapse(); await settle(); await cascade(); await afterMove();
}
async function win() {
  sfx.win(); const rew = Math.round(20 + level * 3);
  D.best = Math.max(D.best, Math.round(score)); D.level++; save();
  const base = Math.floor(rew / 10), extra = rew % 10;
  for (let i = 0; i < 10; i++) coinFly(cx(3.5), cy(3.5), base + (i < extra ? 1 : 0), i * .08);
  await wait(1500);
  modal = { title: L('win'), body: L('reward') + rew + '\n' + score + ' / ' + goal, btns: [{ gold: 1, t: () => L('next'), f: () => { modal = null; inter(startLevel); } },
    { t: () => L('menu'), f: () => { modal = null; scene = 'menu'; } }] };
}
async function lose() {
  await wait(300); sfx.bad();
  modal = { title: L('out'), body: L('outb'), btns: [
    { gold: 1, t: () => L('plus5'), f: () => rewarded(() => { moves += 5; modal = null; busy = true; (async () => { if (!findMove()) await shuffleBoard(true); busy = false; })(); }) },
    { t: () => L('retry'), f: () => { modal = null; inter(startLevel); } },
    { t: () => L('menu'), f: () => { modal = null; scene = 'menu'; } }] };
}

/* ===== Бустеры ===== */
function boostTap(k) {
  if (busy || modal || scene !== 'play') return;
  sfx.click();
  if (tool === k) { tool = null; toast = null; return; }
  if (D.boost[k] <= 0) {
    if (D.coins >= PRICE[k]) { D.coins = Math.round(D.coins - PRICE[k]); D.boost[k]++; save(); sfx.coin(); }
    else { openAsk(k); return; }
  }
  if (k === 3) { D.boost[3]--; save(); busy = true; hint = null; shuffleBoard(false).then(() => { busy = false; }); }
  else { tool = k; setToast(L('pick')[k], 999); }
}
function videoBoost(k) {
  if (busy || modal || scene !== 'play') return;
  rewarded(() => { D.boost[k]++; save(); setToast('+1 ' + L('names')[k]); });
}
function openAsk(k) {
  modal = { title: L('noCoins'), body: L('ask'), btns: [
    { gold: 1, t: () => L('watch'), f: () => { modal = null; rewarded(() => { D.boost[k]++; save(); setToast('+1 ' + L('names')[k]); }); } },
    { t: () => L('no'), f: () => { modal = null; } }] };
}
function openSettings(inGame) {
  modal = { title: L(inGame ? 'pause' : 'settings'), btns: [
    { t: () => L('snd') + ': ' + (D.snd ? L('on') : L('off')), f: () => { D.snd = D.snd ? 0 : 1; applyMute(); save(); } },
    { t: () => L('lang') + ': ' + (D.lang === 'ru' ? 'Русский' : 'English'), f: () => { D.lang = D.lang === 'ru' ? 'en' : 'ru'; save(); } },
    ...(inGame ? [{ t: () => L('menu'), f: () => { modal = null; scene = 'menu'; tool = null; toast = null; } }] : []),
    { gold: 1, t: () => L(inGame ? 'resume' : 'ok'), f: () => { modal = null; } }] };
}

/* ===== Эффекты ===== */
function burst(x, y, t) {
  for (let i = 0; i < 9; i++) {
    const a = Math.random() * 6.28, s = 120 + Math.random() * 260;
    parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 120, l: .6 + Math.random() * .4, m: 1, col: COL[t][0], sz: 6 + Math.random() * 8 });
  }
}
function addText(s, x, y, col, sz) { texts.push({ s, x, y, col, sz: sz || 40, t: 0 }); }
function coinFly(x, y, v, delay) { coinsFly.push({ sx: x, sy: y, x, y, t: -(delay || 0), v: Math.round(v), ph: Math.random() * 6 }); }
function dropCoins(cells, n) { for (let i = 0; i < n; i++) { const [r, c] = cells[i % cells.length]; coinFly(cx(c), cy(r), 1, i * .07); } }
function setToast(s, d) { toast = { s, t: d || 2.2 }; }
const CT = { x: 545, y: 59 };

function update(dt) {
  if (adPaused || hidden) return;
  tm += dt;
  for (let i = timers.length - 1; i >= 0; i--) { timers[i].t -= dt; if (timers[i].t <= 0) { const f = timers[i].r; timers.splice(i, 1); f(); } }
  for (const row of grid) for (const g of row) if (g) {
    const dx = g.c - g.x, dy = g.r - g.y, d = Math.hypot(dx, dy);
    if (d > .001) { g.v = Math.min(g.v + 60 * dt, 16); const s = g.v * dt; if (s >= d) { g.x = g.c; g.y = g.r; g.v = 7; } else { g.x += dx / d * s; g.y += dy / d * s; } }
  }
  if (settlers.length && allSettled()) { const s = settlers; settlers = []; s.forEach(f => f()); }
  for (let i = ghosts.length - 1; i >= 0; i--) { ghosts[i].a += dt; if (ghosts[i].a > .25) ghosts.splice(i, 1); }
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i]; p.l -= dt; p.x += p.vx * dt; p.y += p.vy * dt; if (!p.st) p.vy += 700 * dt; if (p.l <= 0) parts.splice(i, 1);
  }
  for (let i = texts.length - 1; i >= 0; i--) { texts[i].t += dt; if (texts[i].t > 1) texts.splice(i, 1); }
  for (let i = coinsFly.length - 1; i >= 0; i--) {
    const c = coinsFly[i]; c.t += dt; if (c.t < 0) continue;
    const p = Math.min(c.t / .9, 1), e = p * p * (3 - 2 * p);
    c.x = c.sx + (CT.x - c.sx) * e; c.y = c.sy + (CT.y - c.sy) * e - Math.sin(p * Math.PI) * 90;
    if (p >= 1) { D.coins = Math.round(D.coins + Math.round(c.v)); coinPop = .25; sfx.coin(); save(); coinsFly.splice(i, 1); }
  }
  if (toast) { toast.t -= dt; if (toast.t <= 0) toast = null; }
  shake = Math.max(0, shake - 40 * dt); coinPop = Math.max(0, coinPop - dt);
  starT -= dt;
  if (starT <= 0 && scene === 'play' && grid.length) {
    starT = .22; const g = grid[rand(N)][rand(N)];
    if (g) parts.push({ x: BX + (g.x + .5) * CS + rand(30) - 15, y: BY + (g.y + .5) * CS + rand(30) - 15, vx: 0, vy: 0, l: .7, m: .7, st: 1, sz: 20 + rand(10), col: '#fff' });
  }
}

/* ===== Рендер ===== */
function rr(x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function goldG(y, h) { const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, '#fff0a0'); g.addColorStop(.5, '#f2b92c'); g.addColorStop(1, '#a8690a'); return g; }
function txt(s, x, y, sz, col, al, st) {
  ctx.font = `bold ${sz}px Georgia,'Times New Roman',serif`; ctx.textAlign = al || 'center'; ctx.textBaseline = 'middle';
  const lines = String(s).split('\n');
  lines.forEach((ln, i) => {
    const yy = y + (i - (lines.length - 1) / 2) * sz * 1.15;
    if (st !== null) { ctx.lineWidth = sz / 6; ctx.strokeStyle = st || '#000'; ctx.lineJoin = 'round'; ctx.strokeText(ln, x, yy); }
    ctx.fillStyle = col || '#fff'; ctx.fillText(ln, x, yy);
  });
}
function emo(s, x, y, sz) {
  ctx.font = sz + "px 'Segoe UI Emoji','Apple Color Emoji','Noto Color Emoji',sans-serif"; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff'; ctx.fillText(s, x, y);
}
function coinIcon(x, y, r, ph) {
  const w = Math.abs(Math.cos(ph || 0)) * .8 + .2; ctx.save(); ctx.translate(x, y); ctx.scale(w, 1);
  const g = ctx.createRadialGradient(-r * .3, -r * .3, r * .1, 0, 0, r); g.addColorStop(0, '#fff6b0'); g.addColorStop(.6, '#f2b92c'); g.addColorStop(1, '#a8690a');
  ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fillStyle = g; ctx.fill(); ctx.lineWidth = r * .15; ctx.strokeStyle = '#7a4700'; ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, r * .62, 0, 7); ctx.lineWidth = r * .1; ctx.strokeStyle = 'rgba(122,71,0,.7)'; ctx.stroke(); ctx.restore();
}
function btn(x, y, w, h, label, f, o) {
  o = o || {}; ui.push({ x, y, w, h, f, m: o.m });
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  if (o.sec) { g.addColorStop(0, '#6b5640'); g.addColorStop(1, '#33281d'); } else { g.addColorStop(0, '#ffe785'); g.addColorStop(1, '#d8921a'); }
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 5; rr(x, y, w, h, o.rad || 24); ctx.fillStyle = g; ctx.fill(); ctx.restore();
  rr(x, y, w, h, o.rad || 24); ctx.lineWidth = 4; ctx.strokeStyle = o.sec ? '#c9a45a' : '#8a5200'; ctx.stroke();
  if (o.emoji) emo(label, x + w / 2, y + h / 2 + 2, o.sz || 40);
  else txt(label, x + w / 2, y + h / 2 + 2, o.sz || 36, o.sec ? '#f6e3b0' : '#3a2100', 'center', o.sec ? '#000' : null);
}
function drawMenu() {
  for (let i = 0; i < 6; i++) ctx.drawImage(SPR[i], 56 + i * 104, 500 + Math.sin(tm * 2 + i) * 14, 100, 100);
  ctx.save(); ctx.shadowColor = '#ff9d00'; ctx.shadowBlur = 30; txt(L('title'), 360, 300, 92, '#ffd75e', 'center', '#5a2f00'); ctx.restore();
  btn(90, 740, 540, 120, L('play') + ' · ' + L('level') + ' ' + D.level, () => { ac(); sfx.click(); startLevel(); }, { sz: 40 });
  btn(90, 890, 540, 96, L('settings'), () => { sfx.click(); openSettings(false); }, { sec: 1, sz: 34 });
  txt(L('best') + ': ' + D.best, 360, 1060, 32, '#f1e2c0');
  btn(620, 24, 76, 76, D.snd ? '🔊' : '🔇', () => { D.snd = D.snd ? 0 : 1; applyMute(); save(); sfx.click(); }, { sec: 1, emoji: 1, rad: 20 });
}
function drawPlay() {
  btn(24, 24, 76, 76, 'II', () => { sfx.click(); openSettings(true); }, { sec: 1, sz: 34, rad: 20 });
  btn(110, 24, 76, 76, D.snd ? '🔊' : '🔇', () => { D.snd = D.snd ? 0 : 1; applyMute(); save(); sfx.click(); }, { sec: 1, emoji: 1, rad: 20 });
  txt(L('level') + ' ' + level, 345, 62, 42, '#ffd75e');
  rr(510, 26, 186, 66, 33); ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#c9a45a'; ctx.stroke();
  coinIcon(CT.x, CT.y, 22 + coinPop * 30, 0);
  txt(Math.round(D.coins), 684, 60, 36 + coinPop * 30, '#fff', 'right');
  rr(60, 125, 600, 38, 19); ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fill();
  const p = Math.min(score / goal, 1);
  if (p > 0) { rr(60, 125, Math.max(38, 600 * p), 38, 19); ctx.fillStyle = goldG(125, 38); ctx.fill(); }
  rr(60, 125, 600, 38, 19); ctx.lineWidth = 3; ctx.strokeStyle = '#c9a45a'; ctx.stroke();
  txt(score + ' / ' + goal, 360, 145, 26, '#fff');
  txt(L('moves') + ': ' + moves, 60, 205, 38, moves <= 3 ? '#ff7d6b' : '#fff', 'left');
  txt(L('best') + ': ' + D.best, 660, 205, 28, '#f1e2c0', 'right');
  // рамка поля
  ctx.save(); ctx.shadowColor = '#000'; ctx.shadowBlur = 30; rr(BX - 14, BY - 14, 8 * CS + 28, 8 * CS + 28, 28);
  let g = ctx.createLinearGradient(0, BY, 0, BY + 640); g.addColorStop(0, '#3b2d20'); g.addColorStop(1, '#1e1610'); ctx.fillStyle = g; ctx.fill(); ctx.restore();
  rr(BX - 14, BY - 14, 8 * CS + 28, 8 * CS + 28, 28); ctx.lineWidth = 7; ctx.strokeStyle = goldG(BY, 640); ctx.stroke();
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) { rr(BX + c * CS + 3, BY + r * CS + 3, CS - 6, CS - 6, 12); ctx.fillStyle = (r + c) % 2 ? 'rgba(0,0,0,.3)' : 'rgba(255,230,160,.07)'; ctx.fill(); }
  // камни
  ctx.save(); rr(BX, BY, 8 * CS, 8 * CS, 14); ctx.clip();
  if (hint && !D.tut && !busy && !modal) {
    ctx.globalAlpha = .4 + .4 * Math.sin(tm * 6); ctx.strokeStyle = '#ffe27a'; ctx.lineWidth = 6;
    hint.forEach(([r, c]) => { rr(BX + c * CS + 4, BY + r * CS + 4, CS - 8, CS - 8, 14); ctx.stroke(); }); ctx.globalAlpha = 1;
  }
  if (sel) { rr(BX + sel.c * CS + 3, BY + sel.r * CS + 3, CS - 6, CS - 6, 14); ctx.fillStyle = 'rgba(255,226,122,.3)'; ctx.fill(); ctx.strokeStyle = '#ffe27a'; ctx.lineWidth = 5; ctx.stroke(); }
  for (const row of grid) for (const gm of row) if (gm) {
    let s = CS * .92; if (sel && sel.r === gm.r && sel.c === gm.c) s *= 1.1 + .04 * Math.sin(tm * 10);
    ctx.drawImage(SPR[gm.t], BX + (gm.x + .5) * CS - s / 2, BY + (gm.y + .5) * CS - s / 2, s, s);
  }
  for (const gh of ghosts) {
    const s = CS * .92 * (1 + gh.a * 1.6); ctx.globalAlpha = Math.max(0, 1 - gh.a / .25);
    ctx.drawImage(SPR[gh.t], BX + (gh.x + .5) * CS - s / 2, BY + (gh.y + .5) * CS - s / 2, s, s);
  }
  ctx.globalAlpha = 1; ctx.restore();
  // бустеры
  const ico = ['⛏️', '💣', '🎨', '🔀'];
  for (let k = 0; k < 4; k++) {
    const x = 30 + k * 168, y = 950, w = 156, h = 170, act = tool === k, n = D.boost[k];
    ctx.save(); ctx.shadowColor = act ? '#ffd75e' : 'rgba(0,0,0,.6)'; ctx.shadowBlur = act ? 28 : 12; rr(x, y, w, h, 24);
    g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, '#5d4a36'); g.addColorStop(1, '#2c2218'); ctx.fillStyle = g; ctx.fill(); ctx.restore();
    rr(x, y, w, h, 24); ctx.lineWidth = act ? 6 : 4; ctx.strokeStyle = act ? '#ffe27a' : '#a07b35'; ctx.stroke();
    ui.push({ x, y, w, h, f: () => boostTap(k) });
    emo(ico[k], x + w / 2 + 10, y + 70, 62); txt(L('names')[k], x + w / 2, y + 116, 24, '#f6e3b0');
    if (n > 0) txt('×' + n, x + w / 2, y + 148, 30, '#fff');
    else { txt(PRICE[k], x + w / 2 - 14, y + 148, 28, '#ffd75e'); coinIcon(x + w / 2 + 22, y + 148, 14, 0); }
    ui.push({ x: x - 4, y: y - 4, w: 64, h: 64, f: () => videoBoost(k) });
    ctx.beginPath(); ctx.arc(x + 24, y + 24, 28, 0, 7); ctx.fillStyle = '#e8a91f'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#7a4700'; ctx.stroke();
    txt('▶', x + 24, y + 14, 18, '#3a2100', 'center', null); txt('+1', x + 24, y + 35, 20, '#3a2100', 'center', null);
  }
}
function drawFX() {
  ctx.globalCompositeOperation = 'lighter';
  for (const p of parts) {
    ctx.globalAlpha = Math.max(0, p.l / (p.m || 1)); ctx.fillStyle = p.col;
    if (p.st) {
      const s = p.sz * (p.l / p.m); ctx.beginPath(); ctx.moveTo(p.x, p.y - s); ctx.lineTo(p.x + s * .2, p.y - s * .2); ctx.lineTo(p.x + s, p.y); ctx.lineTo(p.x + s * .2, p.y + s * .2);
      ctx.lineTo(p.x, p.y + s); ctx.lineTo(p.x - s * .2, p.y + s * .2); ctx.lineTo(p.x - s, p.y); ctx.lineTo(p.x - s * .2, p.y - s * .2); ctx.fill();
    } else { ctx.beginPath(); ctx.arc(p.x, p.y, p.sz * p.l, 0, 7); ctx.fill(); }
  }
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  for (const t of texts) { ctx.globalAlpha = Math.min(1, (1 - t.t) * 2); txt(t.s, t.x, t.y - t.t * 80, t.sz * (1 + Math.max(0, .3 - t.t)), t.col); }
  ctx.globalAlpha = 1;
  for (const c of coinsFly) if (c.t >= 0) coinIcon(c.x, c.y, 22, tm * 12 + c.ph);
}
function drawBanner() {
  const s = toast ? toast.s : (scene === 'play' && !D.tut && !modal ? L('hint') : null);
  if (!s || scene !== 'play') return;
  ctx.font = "bold 26px Georgia,serif"; const w = Math.min(680, ctx.measureText(s).width + 50);
  ctx.globalAlpha = toast ? Math.min(1, toast.t * 3) : 1; rr(VW / 2 - w / 2, 892, w, 48, 24); ctx.fillStyle = 'rgba(0,0,0,.72)'; ctx.fill(); ctx.strokeStyle = '#c9a45a'; ctx.lineWidth = 3; ctx.stroke();
  txt(s, VW / 2, 917, 26, '#ffe9a8', 'center', null); ctx.globalAlpha = 1;
}
function drawModal() {
  if (!modal) return;
  ctx.fillStyle = 'rgba(0,0,0,.68)'; ctx.fillRect(-ox / sc, -oy / sc, W / sc, H / sc);
  const lines = modal.body ? modal.body.split('\n') : [], bh = 96, gap = 18;
  const ph = 110 + lines.length * 44 + (lines.length ? 14 : 0) + modal.btns.length * (bh + gap) + 14, pw = 580, px = (VW - pw) / 2, py = (VH - ph) / 2;
  ctx.save(); ctx.shadowColor = '#000'; ctx.shadowBlur = 40; rr(px, py, pw, ph, 34);
  const g = ctx.createLinearGradient(0, py, 0, py + ph); g.addColorStop(0, '#4a3a2a'); g.addColorStop(1, '#241a12'); ctx.fillStyle = g; ctx.fill(); ctx.restore();
  rr(px, py, pw, ph, 34); ctx.lineWidth = 6; ctx.strokeStyle = goldG(py, ph); ctx.stroke();
  txt(modal.title, VW / 2, py + 62, 44, '#ffd75e');
  lines.forEach((s, i) => txt(s, VW / 2, py + 125 + i * 44, 32, '#f1e2c0'));
  const y0 = py + 110 + lines.length * 44 + (lines.length ? 14 : 0) + 4;
  modal.btns.forEach((b, i) => btn(px + 60, y0 + i * (bh + gap), pw - 120, bh, b.t(), () => { sfx.click(); b.f(); }, { m: 1, sec: !b.gold, sz: 34 }));
}
function draw() {
  ui = []; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(bg, 0, 0);
  ctx.setTransform(sc, 0, 0, sc, ox, oy); ctx.save();
  if (shake > .1) ctx.translate((Math.random() - .5) * shake, (Math.random() - .5) * shake);
  scene === 'menu' ? drawMenu() : drawPlay();
  drawFX(); drawBanner(); ctx.restore(); drawModal();
}

/* ===== Ввод ===== */
function pt(e) { const r = cv.getBoundingClientRect(), k = W / r.width; return { x: ((e.clientX - r.left) * k - ox) / sc, y: ((e.clientY - r.top) * k - oy) / sc }; }
cv.addEventListener('pointerdown', e => {
  e.preventDefault(); ac(); const p = pt(e);
  for (let i = ui.length - 1; i >= 0; i--) {
    const b = ui[i];
    if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) { if (modal && !b.m) continue; b.f(); return; }
  }
  if (scene !== 'play' || modal || busy || adPaused) return;
  const c = Math.floor((p.x - BX) / CS), r = Math.floor((p.y - BY) / CS);
  if (r < 0 || c < 0 || r >= N || c >= N) return;
  if (tool !== null) { applyTool(r, c); return; }
  if (sel && sel.r === r && sel.c === c) { sel = null; return; }
  if (sel && Math.abs(sel.r - r) + Math.abs(sel.c - c) === 1) { const s = sel; sel = null; trySwap(s.r, s.c, r, c); return; }
  sel = { r, c }; drag = { x: p.x, y: p.y, r, c };
});
cv.addEventListener('pointermove', e => {
  if (!drag || busy || modal) return; const p = pt(e), dx = p.x - drag.x, dy = p.y - drag.y;
  if (Math.hypot(dx, dy) < CS * .35) return;
  let r = drag.r, c = drag.c; if (Math.abs(dx) > Math.abs(dy)) c += dx > 0 ? 1 : -1; else r += dy > 0 ? 1 : -1;
  const d = drag; drag = null;
  if (r >= 0 && c >= 0 && r < N && c < N) { sel = null; trySwap(d.r, d.c, r, c); }
});
['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => cv.addEventListener(ev, () => { drag = null; }));
['contextmenu', 'gesturestart', 'gesturechange', 'dragstart', 'selectstart'].forEach(ev => document.addEventListener(ev, e => e.preventDefault()));
document.addEventListener('touchmove', e => e.preventDefault(), { passive: false });
document.addEventListener('wheel', e => { if (e.ctrlKey) e.preventDefault(); }, { passive: false });
document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && ['+', '-', '=', '0'].includes(e.key)) e.preventDefault(); });
window.addEventListener('resize', resize); window.addEventListener('orientationchange', () => setTimeout(resize, 150));
window.addEventListener('pagehide', save);

/* ===== Запуск ===== */
let last = 0;
function loop(ts) { const dt = Math.min((ts - last) / 1000 || 0, .05); last = ts; update(dt); draw(); requestAnimationFrame(loop); }
async function init() {
  resize(); loadLocal(); requestAnimationFrame(loop);
  inVK = detectVK();
  try {
    if (window.vkBridge && typeof window.vkBridge.send === 'function') {
      const p = window.vkBridge.send('VKWebAppInit');
      if (inVK) {
        await withTimeout(p, 4000);
        try {
          const r = await withTimeout(window.vkBridge.send('VKWebAppStorageGet', { keys: ['save_data'] }), 4000);
          const v = r && r.keys && r.keys[0] && r.keys[0].value;
          if (v) merge(JSON.parse(v));
          cloudReady = true; save();
        } catch (e) {}
      } else if (p && p.catch) p.catch(() => {});
    }
  } catch (e) { inVK = false; }
  scene = 'menu';
}
init();

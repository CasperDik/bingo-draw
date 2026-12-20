import { Capacitor } from '@capacitor/core';
import { Haptics } from '@capacitor/haptics';
import { App } from '@capacitor/app';

const $ = (id) => document.getElementById(id);
const isNative = Capacitor.isNativePlatform();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// ---------- settings + saved game ----------
const MIN_BALLS = 10, MAX_BALLS = 150, DEFAULT_BALLS = 90;
const SETTINGS_KEY = 'bingo-settings', GAME_KEY = 'bingo-game';
const settings = { maxBalls: DEFAULT_BALLS, vibration: true, ...load(SETTINGS_KEY) };
settings.maxBalls = clamp(Math.round(Number(settings.maxBalls) || DEFAULT_BALLS), MIN_BALLS, MAX_BALLS);
function load(key) { try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; } }
function save(key, v) { try { localStorage.setItem(key, JSON.stringify(v)); } catch {} }

// five colour bands, like B-I-N-G-O columns
const BANDS = ['#3b82f6', '#ef4444', '#f5f5f5', '#22c55e', '#f59e0b'];
const colorOf = (n) => BANDS[Math.min(4, Math.floor((n - 1) / Math.ceil(settings.maxBalls / 5)))];

let remaining = [];
let drawn = [];
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; }
function saveGame() { save(GAME_KEY, { maxBalls: settings.maxBalls, drawn }); }
function loadGame() {
  const g = load(GAME_KEY);
  const ok = g.maxBalls === settings.maxBalls && Array.isArray(g.drawn) &&
    g.drawn.every((n) => Number.isInteger(n) && n >= 1 && n <= settings.maxBalls) && new Set(g.drawn).size === g.drawn.length;
  drawn = ok ? g.drawn.slice() : [];
  const taken = new Set(drawn);
  remaining = shuffle(Array.from({ length: settings.maxBalls }, (_, i) => i + 1).filter((n) => !taken.has(n)));
}

// ---------- haptics ----------
// Native app: Capacitor Haptics (Android vibrator). Website: Vibration API (Chrome needs one tap first).
function vibrate(ms) {
  if (!settings.vibration) return;
  if (isNative) Haptics.vibrate({ duration: ms }).catch(() => {});
  else navigator.vibrate?.(ms);
}
function vibratePattern(pattern) {
  if (!settings.vibration) return;
  if (!isNative) { navigator.vibrate?.(pattern); return; }
  let t = 0;
  pattern.forEach((ms, i) => { if (i % 2 === 0) setTimeout(() => vibrate(ms), t); t += ms; });
}

// ---------- globe physics ----------
const canvas = $('globe'), ctx = canvas.getContext('2d');
const stage = $('stage');
let W = 0, H = 0, R = 0, cx = 0, cy = 0, dpr = 1;
let balls = [];
const GRAV = 900, BOUNCE = 0.82;
const ballRadius = () => (R * 0.76) / Math.sqrt(settings.maxBalls); // keeps the globe ~58% full at any count

function resize() {
  dpr = window.devicePixelRatio || 1;
  const r = canvas.getBoundingClientRect();
  W = r.width; H = r.height;
  canvas.width = W * dpr; canvas.height = H * dpr;
  cx = W / 2; cy = H / 2; R = Math.max(10, Math.min(W, H) / 2 - 6);
  const br = ballRadius();
  balls.forEach((b) => (b.r = br));
}
function initBalls() {
  const br = ballRadius();
  balls = remaining.map((n) => {
    const a = Math.random() * Math.PI * 2, d = Math.random() * Math.max(0, R - br * 2);
    return { n, x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d, vx: 0, vy: 0, r: br };
  });
}

let energy = 0;           // shake energy 0..1, decays
let gx = 0, gy = 1;       // gravity direction on screen (smoothed)
let tx = 0, ty = 1;       // target gravity from the motion sensor
function step(dt) {
  const k = 1 - Math.min(energy, 1) * 0.6;
  gx += (tx - gx) * Math.min(1, dt * 10); gy += (ty - gy) * Math.min(1, dt * 10);
  for (const b of balls) {
    b.vx += gx * GRAV * k * dt; b.vy += gy * GRAV * k * dt;
    if (energy > 0.05) { b.vx += (Math.random() - 0.5) * 3000 * energy * dt; b.vy += (Math.random() - 0.5) * 3000 * energy * dt; }
    b.x += b.vx * dt; b.y += b.vy * dt;
    const dx = b.x - cx, dy = b.y - cy, d = Math.hypot(dx, dy), max = R - b.r;
    if (d > max) {
      const nx = dx / d, ny = dy / d, vn = b.vx * nx + b.vy * ny;
      b.x = cx + nx * max; b.y = cy + ny * max;
      if (vn > 0) { b.vx -= (1 + BOUNCE) * vn * nx; b.vy -= (1 + BOUNCE) * vn * ny; }
    }
  }
  for (let i = 0; i < balls.length; i++) for (let j = i + 1; j < balls.length; j++) {
    const a = balls[i], c = balls[j], dx = c.x - a.x, dy = c.y - a.y, min = a.r + c.r, d2 = dx * dx + dy * dy;
    if (d2 < min * min && d2 > 0) {
      const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, ov = (min - d) / 2;
      a.x -= nx * ov; a.y -= ny * ov; c.x += nx * ov; c.y += ny * ov;
      const rv = (c.vx - a.vx) * nx + (c.vy - a.vy) * ny;
      if (rv < 0) { const imp = -(1 + BOUNCE) * rv / 2; a.vx -= imp * nx; a.vy -= imp * ny; c.vx += imp * nx; c.vy += imp * ny; }
    }
  }
  energy *= Math.pow(0.15, dt);
}

function render() {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  const g = ctx.createRadialGradient(cx - R * 0.3, cy - R * 0.4, R * 0.1, cx, cy, R);
  g.addColorStop(0, 'rgba(255,255,255,.18)'); g.addColorStop(1, 'rgba(255,255,255,.04)');
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.fillStyle = g; ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.stroke();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const b of balls) {
    const bg = ctx.createRadialGradient(b.x - b.r * 0.35, b.y - b.r * 0.35, b.r * 0.1, b.x, b.y, b.r);
    bg.addColorStop(0, '#fff'); bg.addColorStop(0.35, colorOf(b.n)); bg.addColorStop(1, 'rgba(0,0,0,.55)');
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 7); ctx.fillStyle = bg; ctx.fill();
    ctx.fillStyle = '#111'; ctx.font = `700 ${b.r * (b.n > 99 ? 0.62 : 0.85)}px system-ui`;
    ctx.fillText(b.n, b.x, b.y + 1);
  }
  ctx.beginPath(); ctx.ellipse(cx - R * 0.35 - gx * R * 0.12, cy - R * 0.55 - gy * R * 0.08, R * 0.25, R * 0.12, -0.6, 0, 7);
  ctx.fillStyle = 'rgba(255,255,255,.14)'; ctx.fill();
}

// continuous rumble while the balls are being shaken
let nextBuzz = 0, quietUntil = 0;
function rumble(now) {
  if (now < quietUntil) return;
  if (energy > 0.12 && now >= nextBuzz) {
    const d = Math.round(40 + energy * 110);
    vibrate(d);
    nextBuzz = now + d + 15;
  }
}

let last = performance.now();
function loop(t) {
  const dt = Math.min((t - last) / 1000, 1 / 30); last = t;
  step(dt / 2); step(dt / 2); render(); rumble(t);
  stage.style.transform = `perspective(700px) rotateX(${-gy * 6 + 6}deg) rotateY(${gx * 10}deg)`;
  requestAnimationFrame(loop);
}

// ---------- motion sensors ----------
function shake(strength = 1) {
  energy = Math.min(1, Math.max(energy, strength));
  balls.forEach((b) => { b.vx += (Math.random() - 0.5) * 900; b.vy -= Math.random() * 700; });
}
let pax = 0, pay = 0, paz = 0;
function onMotion(e) {
  const a = e.accelerationIncludingGravity; if (!a || a.x == null) return;
  const ax = a.x, ay = a.y, az = a.z || 0;
  // tilt -> gravity direction on screen (Android reports -gravity in device axes)
  tx = clamp(-ax / 9.8, -1, 1); ty = clamp(ay / 9.8, -1, 1);
  if (Math.hypot(ax, ay) / 9.8 < 0.15) { tx = 0; ty = 0.15; } // lying flat: balls float
  // sudden change -> shake
  const jerk = Math.hypot(ax - pax, ay - pay, az - paz); pax = ax; pay = ay; paz = az;
  if (jerk > 2) {
    const f = Math.min(1, jerk / 9);
    energy = Math.min(1, Math.max(energy, f));
    balls.forEach((b) => { b.vx += (Math.random() - 0.5) * 500 * f; b.vy += (Math.random() - 0.5) * 500 * f; });
  }
}
async function enableMotion() {
  try { if (typeof DeviceMotionEvent !== 'undefined' && DeviceMotionEvent.requestPermission) await DeviceMotionEvent.requestPermission(); } catch {}
  window.addEventListener('devicemotion', onMotion);
}

// ---------- drawing ----------
const ballEl = $('ball');
let busy = false;
async function draw() {
  if (busy || settingsOpen()) return;
  hideBall();
  if (!remaining.length) { shake(1); return; }
  busy = true;
  shake(1);
  for (let i = 0; i < 14; i++) { energy = Math.max(energy, 0.9); await sleep(100); } // shuffle + rumble
  const n = remaining.pop();
  drawn.push(n); saveGame();
  const idx = balls.findIndex((b) => b.n === n);
  if (idx >= 0) balls.splice(idx, 1);
  ballEl.style.setProperty('--c', colorOf(n));
  const num = ballEl.querySelector('b');
  num.textContent = n; num.classList.toggle('three', n > 99);
  ballEl.hidden = false; ballEl.className = 'ball show';
  quietUntil = performance.now() + 1300;
  vibratePattern([250, 60, 120, 60, 120, 60, 350, 80, 500]);
  addChip(n); markBoard(n); updateCount();
  await sleep(1000);
  busy = false;
}
function hideBall() { if (ballEl.classList.contains('show')) ballEl.className = 'ball hide'; }
const ballShowing = () => ballEl.classList.contains('show');

function updateCount() {
  $('count').textContent = `${drawn.length} / ${settings.maxBalls}`;
  $('draw').textContent = remaining.length ? 'DRAW' : 'ALL DRAWN';
}
function addChip(n) {
  const c = document.createElement('div');
  c.className = 'chip' + (n > 99 ? ' three' : ''); c.style.setProperty('--c', colorOf(n)); c.textContent = n;
  $('history').prepend(c);
  while ($('history').children.length > 12) $('history').lastChild.remove();
}
function buildBoard() {
  const band = Math.ceil(settings.maxBalls / 5);
  $('board').style.setProperty('--cols', band <= 20 ? band : Math.ceil(band / 2));
  $('board').innerHTML = '';
  for (let n = 1; n <= settings.maxBalls; n++) {
    const s = document.createElement('span'); s.id = 'b' + n; s.textContent = n; s.style.setProperty('--c', colorOf(n));
    $('board').append(s);
  }
  drawn.forEach(markBoard);
}
function markBoard(n) { $(`b${n}`)?.classList.add('on'); }

function newGame() {
  drawn = []; saveGame(); loadGame();
  $('history').innerHTML = ''; buildBoard(); updateCount();
  ballEl.hidden = true; ballEl.className = 'ball';
  resize(); initBalls(); shake(0.6);
}
function onReset() {
  if (busy) return;
  if (drawn.length && !window.confirm('Start a new game? All drawn numbers will be cleared.')) return;
  newGame();
}

// ---------- settings panel ----------
const panel = $('settings'), range = $('max-range'), maxOut = $('max-value');
const settingsOpen = () => !panel.hidden;
function openSettings() {
  if (busy) return;
  range.min = MIN_BALLS; range.max = MAX_BALLS; range.value = settings.maxBalls;
  $('vib-toggle').checked = settings.vibration;
  showPending(); panel.hidden = false;
  requestAnimationFrame(() => panel.classList.add('open'));
}
function closeSettings() {
  panel.classList.remove('open');
  setTimeout(() => (panel.hidden = true), 200);
}
function setPending(v) { range.value = clamp(Math.round(v), MIN_BALLS, MAX_BALLS); showPending(); }
function showPending() {
  maxOut.textContent = range.value;
  const changed = Number(range.value) !== settings.maxBalls;
  $('max-note').hidden = !(changed && drawn.length);
  document.querySelectorAll('.preset').forEach((b) => b.classList.toggle('active', Number(b.dataset.n) === Number(range.value)));
}
function applySettings() {
  const newMax = Number(range.value);
  settings.vibration = $('vib-toggle').checked;
  const maxChanged = newMax !== settings.maxBalls;
  settings.maxBalls = newMax;
  save(SETTINGS_KEY, settings);
  closeSettings();
  if (maxChanged) newGame();
}

// ---------- boot ----------
$('draw').addEventListener('click', () => { enableMotion(); draw(); });
$('stage').addEventListener('click', () => { if (busy) return; if (ballShowing()) hideBall(); else draw(); });
$('reset').addEventListener('click', onReset);
$('open-settings').addEventListener('click', openSettings);
$('close-settings').addEventListener('click', closeSettings);
$('apply-settings').addEventListener('click', applySettings);
panel.addEventListener('click', (e) => { if (e.target === panel) closeSettings(); });
range.addEventListener('input', showPending);
$('minus').addEventListener('click', () => setPending(Number(range.value) - 1));
$('plus').addEventListener('click', () => setPending(Number(range.value) + 1));
document.querySelectorAll('.preset').forEach((b) => b.addEventListener('click', () => setPending(Number(b.dataset.n))));
$('version').textContent = `Version ${__APP_VERSION__}`;
// in the app, open the policy in the system browser instead of replacing the game inside the WebView
if (isNative) $('privacy-link').href = 'https://casperdik.github.io/bingo-draw/privacy.html';

window.addEventListener('keydown', (e) => {
  if (settingsOpen()) { if (e.key === 'Escape') closeSettings(); return; }
  if (e.code === 'Space') draw(); if (e.key === 's') shake(1);
});
new ResizeObserver(resize).observe(stage); // also fires when the Board panel opens/closes
document.addEventListener('pointerdown', enableMotion, { once: true });
window.addEventListener('devicemotion', onMotion);

if (isNative) {
  // Android back button: close the panel, then the drawn ball, then leave the app
  App.addListener('backButton', () => {
    if (settingsOpen()) closeSettings();
    else if (ballShowing() && !busy) hideBall();
    else App.minimizeApp();
  });
}

loadGame();
buildBoard(); updateCount();
drawn.slice(-12).forEach(addChip);
resize(); initBalls(); shake(0.5);
requestAnimationFrame(loop);

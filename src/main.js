import { Haptics, ImpactStyle } from '@capacitor/haptics';

const COLORS = { B: '#3b82f6', I: '#ef4444', N: '#f5f5f5', G: '#22c55e', O: '#f59e0b' };
const letterOf = (n) => 'BINGO'[Math.floor((n - 1) / 20)];
const colorOf = (n) => COLORS[letterOf(n)];
const $ = (id) => document.getElementById(id);

// ---------- state ----------
let remaining = shuffle(Array.from({ length: 100 }, (_, i) => i + 1));
const drawn = [];
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; }

// ---------- globe physics ----------
const canvas = $('globe'), ctx = canvas.getContext('2d');
let W = 0, H = 0, R = 0, cx = 0, cy = 0, dpr = 1;
let balls = [];
const GRAV = 900, BOUNCE = 0.82;

function resize() {
  dpr = window.devicePixelRatio || 1;
  const r = canvas.getBoundingClientRect();
  W = r.width; H = r.height;
  canvas.width = W * dpr; canvas.height = H * dpr;
  cx = W / 2; cy = H / 2; R = Math.min(W, H) / 2 - 6;
  const br = R / 13;
  balls.forEach((b) => (b.r = br));
}
function initBalls() {
  const br = R / 13;
  balls = Array.from({ length: 100 }, (_, i) => {
    const a = Math.random() * Math.PI * 2, d = Math.random() * (R - br * 2);
    return { n: i + 1, x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d, vx: 0, vy: 0, r: br };
  });
}

let energy = 0; // shake energy, decays
let gx = 0, gy = 1;          // current gravity direction (screen space), smoothed
let tx = 0, ty = 1;          // target from sensor
let hasSensor = false;
const stage = document.getElementById('stage');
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
  energy *= Math.pow(0.15, dt); // decay ~ 0.75s half-life-ish
}

function render() {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  // glass globe
  const g = ctx.createRadialGradient(cx - R * 0.3, cy - R * 0.4, R * 0.1, cx, cy, R);
  g.addColorStop(0, 'rgba(255,255,255,.18)'); g.addColorStop(1, 'rgba(255,255,255,.04)');
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.fillStyle = g; ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.stroke();
  for (const b of balls) {
    const c = colorOf(b.n);
    const bg = ctx.createRadialGradient(b.x - b.r * 0.35, b.y - b.r * 0.35, b.r * 0.1, b.x, b.y, b.r);
    bg.addColorStop(0, '#fff'); bg.addColorStop(0.35, c); bg.addColorStop(1, 'rgba(0,0,0,.55)');
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 7); ctx.fillStyle = bg; ctx.fill();
    ctx.fillStyle = '#111'; ctx.font = `700 ${b.r * (b.n > 99 ? 0.62 : 0.85)}px system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(b.n, b.x, b.y + 1);
  }
  // glare
  ctx.beginPath(); ctx.ellipse(cx - R * 0.35 - gx * R * 0.12, cy - R * 0.55 - gy * R * 0.08, R * 0.25, R * 0.12, -0.6, 0, 7); ctx.fillStyle = 'rgba(255,255,255,.14)'; ctx.fill();
}

let nextBuzz = 0, quietUntil = 0;
function rumble(now) {
  if (now < quietUntil || !navigator.vibrate) return;
  if (energy > 0.12 && now >= nextBuzz) {
    const d = Math.round(40 + energy * 110);      // longer pulses = stronger feel
    navigator.vibrate(d);
    nextBuzz = now + d + 15;                       // almost no gap -> near-continuous
  }
}
let last = performance.now();
function loop(t) {
  const dt = Math.min((t - last) / 1000, 1 / 30); last = t;
  step(dt / 2); step(dt / 2); render(); rumble(t);
  stage.style.transform = `perspective(700px) rotateX(${-gy * 6 + 6}deg) rotateY(${gx * 10}deg)`;
  requestAnimationFrame(loop);
}

// ---------- shake ----------
function shake(strength = 1) {
  energy = Math.min(1, Math.max(energy, strength));
  balls.forEach((b) => { b.vx += (Math.random() - 0.5) * 900; b.vy -= Math.random() * 700; });
  }
let lastShake = 0, pax = 0, pay = 0, paz = 0;
function onMotion(e) {
  const a = e.accelerationIncludingGravity; if (!a || a.x == null) return;
  const ax = a.x, ay = a.y, az = a.z || 0;
  hasSensor = true;
  // tilt -> gravity direction on screen (Android: reading = -gravity in device frame)
  const inPlane = Math.hypot(ax, ay) / 9.8;
  tx = Math.max(-1, Math.min(1, -ax / 9.8)); ty = Math.max(-1, Math.min(1, ay / 9.8));
  if (inPlane < 0.15) { tx = 0; ty = 0.15; } // lying flat: balls float
  // jerk -> shake
  const jerk = Math.hypot(ax - pax, ay - pay, az - paz); pax = ax; pay = ay; paz = az;
  if (jerk > 2) {
    const f = Math.min(1, jerk / 9);
    energy = Math.min(1, Math.max(energy, f));
    // kick balls opposite to the phone's sudden movement
    const kx = (ax - pax) || 0;
    balls.forEach((b) => { b.vx += (Math.random() - 0.5) * 500 * f; b.vy += (Math.random() - 0.5) * 500 * f; });
  }
}
async function enableMotion() {
  try {
    if (typeof DeviceMotionEvent !== 'undefined' && DeviceMotionEvent.requestPermission) await DeviceMotionEvent.requestPermission();
  } catch {}
  window.addEventListener('devicemotion', onMotion);
}
// Direct Vibration API (works in Chrome/Android once the page has been tapped), Capacitor haptics as fallback in the native app
function buzz(pattern = 30) {
  if (navigator.vibrate) { navigator.vibrate(pattern); return; }
  Haptics.impact({ style: ImpactStyle.Medium }).catch(() => {});
}

// ---------- drawing ----------
const ballEl = $('ball');
let busy = false;
async function draw() {
  if (busy) return;
  if (!remaining.length) { shake(1); return; }
  busy = true;
  shake(1);                                   // shuffle first
  for (let i = 0; i < 14; i++) { energy = Math.max(energy, 0.9); await sleep(100); } // keep shuffling + rumbling
  const n = remaining.pop();
  drawn.push(n);
  const idx = balls.findIndex((b) => b.n === n);
  if (idx >= 0) balls.splice(idx, 1);
  ballEl.style.setProperty('--c', colorOf(n));
  ballEl.querySelector('b').textContent = n;
  ballEl.hidden = false; ballEl.className = 'ball show';
  quietUntil = performance.now() + 1300;
  buzz([250, 60, 120, 60, 120, 60, 350, 80, 500]);
  addChip(n); updateBoard(n); $('count').textContent = `${drawn.length} / 100`;
  await sleep(1000);
  busy = false;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function addChip(n) {
  const c = document.createElement('div');
  c.className = 'chip'; c.style.setProperty('--c', colorOf(n)); c.textContent = n;
  $('history').prepend(c);
  while ($('history').children.length > 12) $('history').lastChild.remove();
}
function buildBoard() {
  $('board').innerHTML = '';
  for (let n = 1; n <= 100; n++) { const s = document.createElement('span'); s.id = 'b' + n; s.textContent = n; s.style.setProperty('--c', colorOf(n)); $('board').append(s); }
}
function updateBoard(n) { $(`b${n}`).classList.add('on'); }

function reset() {
  remaining = shuffle(Array.from({ length: 100 }, (_, i) => i + 1)); drawn.length = 0;
  $('history').innerHTML = ''; $('count').textContent = '0 / 100'; buildBoard();
  ballEl.hidden = true; initBalls(); shake(0.6); busy = false;
}

// ---------- boot ----------
$('draw').addEventListener('click', () => { enableMotion(); ballEl.classList.contains('show') && (ballEl.className = 'ball hide'); draw(); });
$('stage').addEventListener('click', () => { if (ballEl.classList.contains('show') && !busy) ballEl.className = 'ball hide'; else if (!busy) draw(); });
$('reset').addEventListener('click', reset);
window.addEventListener('keydown', (e) => { if (e.code === 'Space') draw(); if (e.key === 's') shake(1); });
window.addEventListener('resize', resize);
document.addEventListener('pointerdown', enableMotion, { once: true });
window.addEventListener('devicemotion', onMotion);
buildBoard(); resize(); initBalls(); shake(0.5); requestAnimationFrame(loop);

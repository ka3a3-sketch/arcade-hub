// --- START OF FILE plinko.js ---
import { tg, score, updateBalance, isDemoMode, showToast, apiCall } from './core.js';

const $ = id => document.getElementById(id);
const cv = $('plinkoC'), ctx = cv ? cv.getContext('2d') : null;
let W = 0, H = 0, t = 0, last = 0, auto = 0, autoT = 0, mute = false, AC = null, shake = 0, flash = 0, bid = 0, lastTick = 0;
let balance = 0, bet = 0.1, risk = 'med', R = 16;
const dpr = Math.min(2, window.devicePixelRatio || 1), TARGET = 0.97, fmt = n => n.toFixed(2), rnd = (a, b) => a + Math.random() * (b - a);
const binom = (n, k) => { let r = 1; for (let i = 1; i <= k; i++) r = r * (n - k + i) / i; return r; };
const HT = {
    8: { low: [5.6, 2.1, 1.1, 1, .5], med: [13, 3, 1.3, .7, .4], high: [29, 4, 1.5, .3, .2] },
    10: { low: [8.9, 3, 1.4, 1.1, 1, .5], med: [22, 5, 2, 1.4, .6, .4], high: [76, 10, 3, .9, .3, .2] },
    12: { low: [10, 3, 1.6, 1.4, 1.1, 1, .5], med: [33, 11, 4, 2, 1.1, .6, .3], high: [170, 24, 8.1, 2, .7, .2, .2] },
    14: { low: [7.1, 4, 1.9, 1.4, 1.3, 1.1, 1, .5], med: [58, 15, 7, 4, 1.9, 1, .5, .2], high: [420, 56, 18, 5, 1.9, .3, .2, .2] },
    16: { low: [16, 9, 2, 1.4, 1.4, 1.2, 1.1, 1, .5], med: [110, 41, 10, 5, 3, 1.5, 1, .5, .3], high: [1000, 130, 26, 9, 4, 2, .2, .2, .2] }
};
const rd = v => v >= 100 ? Math.round(v) : v >= 10 ? Math.round(v * 10) / 10 : Math.round(v * 100) / 100;
function table(n, k) {
    const h = HT[n][k], m = [...h, ...h.slice(0, -1).reverse()], pr = m.map((_, i) => binom(n, i) / 2 ** n);
    const raw = m.reduce((a, v, i) => a + v * pr[i], 0), sc = TARGET / raw, out = m.map(v => rd(v * sc));
    const rtp = out.reduce((a, v, i) => a + v * pr[i], 0);
    return { m: out, rtp };
}
let M, RTP, heat, balls = [], pa = [], rings = [], txt = [], G = {};
const hap = (x = 'light') => { try { tg?.HapticFeedback?.impactOccurred(x); } catch (e) {} };
const ST = (g, s) => { s.forEach((c, i) => g.addColorStop(i / (s.length - 1), c)); return g; };
const LG = (a, b, c, d, s) => ST(ctx.createLinearGradient(a, b, c, d), s), RG = (x, y, r0, r1, s) => ST(ctx.createRadialGradient(x, y, r0, x, y, r1), s);
const col = m => m >= 200 ? '#ff2d95' : m >= 50 ? '#ff4d6d' : m >= 10 ? '#ff9a2e' : m >= 3 ? '#ffd23a' : m >= 1.5 ? '#a6f04a' : m >= 1 ? '#33d6a6' : '#7a63ff';
const stars = Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random(), r: rnd(.5, 1.5), p: rnd(0, 6) }));
const SPR = {};
function spr(h) { h = Math.round(h / 6) * 6; if (SPR[h]) return SPR[h]; const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'hsla(' + h + ',100%,70%,1)'); g.addColorStop(.3, 'hsla(' + h + ',100%,60%,.5)'); g.addColorStop(1, 'hsla(' + h + ',100%,55%,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return SPR[h] = c; }
function snd(f, d = .08, ty = 'sine', v = .05, w = 0) {
    if (mute || !AC) return;
    const o = AC.createOscillator(), g = AC.createGain(), n = AC.currentTime + w;
    o.type = ty; o.frequency.value = f; g.gain.setValueAtTime(v, n); g.gain.exponentialRampToValueAtTime(.0001, n + d);
    o.connect(g); g.connect(AC.destination); o.start(n); o.stop(n + d + .02);
}
document.addEventListener('pointerdown', () => { if (!AC) try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} }, { once: true });

function layout() {
    if (!cv) return;
    const r = cv.getBoundingClientRect();
    if (r.width < 10 || r.height < 10) { setTimeout(layout, 100); return; }
    W = r.width; H = r.height; cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const top = ($('plinkoHist')?.getBoundingClientRect().bottom || 60) + 14 - (cv.getBoundingClientRect().top + 0);
    const sheetEl = $('plinkoSheet'); const bot = H - (sheetEl ? sheetEl.offsetHeight : 140) - 14; const sh = 34;
    G.cx = W / 2; G.dx = Math.min((W - 24) / (R + 1.7), 62); G.slotH = sh; let pt = Math.max(10, top) + 6;
    const dyMax = (bot - sh - pt - 4) / (R - 1 + .9); G.dy = Math.min(dyMax, G.dx * 1.08); pt += (dyMax - G.dy) * (R - 1 + .9) / 2;
    G.pt = pt; G.st = pt + (R - 1) * G.dy + G.dy * .9;
    G.pr = Math.max(2, Math.min(5, G.dx * .12)); G.br = Math.max(3.5, Math.min(8.5, (G.dx - 2 * G.pr) * .3)); G.T = Math.max(12, Math.min(21, G.dy * .85));
}
function cfg() {
    const o = table(R, risk); M = o.m; RTP = o.rtp;
    heat = Array.from({ length: R }, (_, r) => Array(r + 3).fill(0));
    layout();
    const info = $('plinkoInfo');
    if (info) info.textContent = 'RTP ' + (RTP * 100).toFixed(1) + '% · макс. x' + Math.max(...M) + ' · шанс крайней секции 1 к ' + Math.round(2 ** R / 1);
}
addEventListener('resize', layout);
const pegXY = (r, pos) => ({ x: G.cx + ((pos + 1) - (r + 2) / 2) * G.dx, y: G.pt + r * G.dy });
function P(b, j) {
    const n = b.rows;
    if (j === 0) return { x: b.x0, y: G.pt - G.dy * 1.5 };
    if (j === n + 1) return { x: G.cx + (b.slot - n / 2) * G.dx, y: G.st + G.slotH * .5 };
    const r = j - 1, pg = pegXY(r, b.pre[r]), off = (G.pr + G.br) * .55, s = r > 0 ? (b.bits[r - 1] ? 1 : -1) : 0;
    return { x: pg.x - s * off, y: pg.y - (G.pr + G.br) * .9 };
}
function bpos(b, i, f) {
    const A = P(b, i), B = P(b, i + 1), u = f / b.T, x = A.x + (B.x - A.x) * u; let y;
    if (i === 0) y = A.y + (B.y - A.y) * u * u; else { const h = (i === b.rows ? .12 : .32) * G.dy; y = A.y + (B.y - A.y) * (u * u * .35 + u * .65) - 4 * h * u * (1 - u); }
    return { x, y };
}

async function drop() {
    if (balls.length >= 14) return false;
    if (bet > balance + 1e-9) { setAuto(0); showToast('Недостаточно средств', false); return false; }
    // сервер решает исход
    const res = await apiCall('/api/plinko/play', { bet, rows: R, risk, is_demo: isDemoMode });
    if (res && res.error) { showToast(res.error, false); return false; }
    updateBalance(res.new_balance); balance = res.new_balance; syncBalUI();
    const bits = res.bits.map(v => !!v);
    const pre = [0]; bits.forEach((v, i) => pre.push(pre[i] + (v ? 1 : 0)));
    balls.push({ rows: R, risk, bet, bits, pre, slot: res.slot, i: 0, f: 0, T: G.T * rnd(.94, 1.06), trail: [], h: (bid++ * 67) % 360, x0: G.cx + rnd(-.15, .15) * G.dx, x: G.cx, y: -20, mult: res.mult, payout: res.payout });
    hap(); snd(300, .05, 'triangle', .04);
    return true;
}
function sp(x, y, n, c, v, l, s, g = 0) { for (let i = 0; i < n; i++) { const a = rnd(0, 6.283), q = rnd(.3, 1) * v; pa.push({ x, y, vx: Math.cos(a) * q, vy: Math.sin(a) * q, g, l: l * rnd(.7, 1.1), m: l, s: s * rnd(.6, 1.2), c, ty: 's', rot: rnd(0, 6), vr: rnd(-.3, .3) }); } }
function conf(x, y, n) { for (let i = 0; i < n; i++) { pa.push({ x, y, vx: rnd(-6, 6), vy: rnd(-11, -3), g: .22, l: rnd(70, 120), m: 120, s: rnd(4, 8), c: 'hsl(' + rnd(0, 360) + ',100%,60%)', ty: 'r', rot: rnd(0, 6), vr: rnd(-.3, .3) }); } }
function hit(b, j) { const r = j - 1, pos = b.pre[r], pg = pegXY(r, pos); heat[r][pos + 1] = 1; rings.push({ x: pg.x, y: pg.y, r: G.pr, l: 22, m: 22, h: b.h, w: 2 }); sp(pg.x, pg.y - G.pr, 3, 'hsl(' + b.h + ',100%,70%)', 1.6, 16, 1.4, .05); if (performance.now() - lastTick > 28) { lastTick = performance.now(); snd(330 + r * 22 + rnd(-6, 6), .06, 'triangle', .035); } }
function land(b) {
    const m = b.mult, pay = b.payout, x = G.cx + (b.slot - b.rows / 2) * G.dx, y = G.st, c = col(m);
    (G.press || (G.press = {}))[b.slot] = 1; sp(x, y + 8, 18 + Math.min(30, m | 0), c, 5, 32, 2.4, .12); rings.push({ x, y: y + 6, r: 6, l: 30, m: 30, c, w: 3 });
    txt.push({ x, y: y - 8, t: 'x' + m, s: '+' + fmt(pay), c, l: 70, m: 70, sz: m >= 10 ? 24 : 16 });
    const hs = document.createElement('div'); hs.className = 'chip'; hs.style.setProperty('--cc', c); hs.textContent = 'x' + m; const hist = $('plinkoHist'); if (hist) { hist.prepend(hs); while (hist.children.length > 7) hist.lastChild.remove(); }
    if (m >= 10) { shake = Math.min(30, 8 + m / 12); flash = Math.min(.7, .2 + m / 200); conf(x, y, Math.min(120, 30 + m)); rings.push({ x, y, r: 10, l: 50, m: 50, c, w: 5 }); hap('heavy'); txt.push({ x: G.cx, y: G.pt + G.dy * 3, t: m >= 100 ? 'ИМБА!' : 'БОЛЬШОЙ ВЫИГРЫШ', s: '', c, l: 90, m: 90, sz: 26 }); }
    else if (m >= 1) hap();
    if (m >= 1) { [523, 659, 784].concat(m >= 10 ? [1047, 1319] : []).forEach((f, i) => snd(f, .18, 'sine', .05, i * .07)); } else snd(190, .14, 'sine', .05);
}
function step(d) {
    for (const b of balls) {
        b.f += d; while (b.f >= b.T && b.i <= b.rows) { b.f -= b.T; b.i++; if (b.i <= b.rows) hit(b, b.i); else land(b); }
        if (b.i <= b.rows) { const p = bpos(b, b.i, b.f); b.x = p.x; b.y = p.y; b.trail.push(p); if (b.trail.length > 16) b.trail.shift(); }
    }
    balls = balls.filter(b => b.i <= b.rows);
    const busy = balls.length > 0;
    $('plinkoRisk')?.classList.toggle('lock', busy); $('plinkoRowsel')?.classList.toggle('lock', busy);
    for (const p of pa) { p.x += p.vx * d; p.y += p.vy * d; p.vy += p.g * d; p.rot += p.vr * d; p.l -= d; } pa = pa.filter(p => p.l > 0);
    for (const r of rings) { r.r += (r.w > 2 ? 2.6 : 1) * d; r.l -= d; } rings = rings.filter(r => r.l > 0);
    for (const x of txt) { x.y -= .5 * d; x.l -= d; } txt = txt.filter(x => x.l > 0);
    if (G.press) for (const k in G.press) { G.press[k] -= .07 * d; if (G.press[k] <= 0) delete G.press[k]; }
    for (const h of heat) for (let i = 0; i < h.length; i++) h[i] = Math.max(0, h[i] - .06 * d);
    shake *= .9; flash *= .92;
    if (auto) { autoT -= d; if (autoT <= 0) { autoT = 34; drop(); } }
}
function draw() {
    if (!ctx || W < 10 || H < 10) return;
    ctx.save(); if (shake > .5) ctx.translate(rnd(-1, 1) * shake * .5, rnd(-1, 1) * shake * .5);
    ctx.fillStyle = RG(W / 2, H * .4, 0, H * .9, ['#2a0b4d', '#12052a', '#05020c']); ctx.fillRect(-10, -10, W + 20, H + 20);
    ctx.globalCompositeOperation = 'lighter';
    [[.2, .25, '255,45,149', .2], [.8, .45, '62,193,255', .17], [.5, .8, '138,92,255', .22]].forEach(([a, b, c, al], i) => { const x = W * (a + .12 * Math.sin(t / 260 + i * 2)), y = H * (b + .1 * Math.cos(t / 310 + i)), r = Math.max(W, H) * .55; ctx.fillStyle = RG(x, y, 0, r, ['rgba(' + c + ',' + al + ')', 'rgba(' + c + ',0)']); ctx.fillRect(0, 0, W, H); });
    for (const s of stars) { ctx.fillStyle = 'rgba(255,255,255,' + (.2 + .6 * Math.abs(Math.sin(t / 40 + s.p))) + ')'; ctx.beginPath(); ctx.arc(s.x * W, s.y * H, s.r, 0, 7); ctx.fill(); }
    ctx.strokeStyle = 'rgba(160,120,255,.07)'; ctx.lineWidth = 1; ctx.beginPath(); for (let y = (t * .3) % 44; y < H; y += 44) { ctx.moveTo(0, y); ctx.lineTo(W, y); } for (let x = 0; x < W; x += 44) { ctx.moveTo(x, 0); ctx.lineTo(x, H); } ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';
    const { cx, dx, dy, pt, st, pr, br, slotH } = G, hw = (R + 1) / 2 * dx + dx * .55;
    ctx.save(); ctx.beginPath(); ctx.moveTo(cx, pt - dy * .9); ctx.lineTo(cx + hw, st); ctx.lineTo(cx - hw, st); ctx.closePath();
    ctx.fillStyle = LG(0, pt, 0, st, ['rgba(138,92,255,.02)', 'rgba(138,92,255,.13)']); ctx.fill();
    ctx.shadowColor = '#8a5cff'; ctx.shadowBlur = 16; ctx.strokeStyle = LG(cx - hw, 0, cx + hw, 0, ['rgba(62,193,255,.7)', 'rgba(255,45,149,.7)']); ctx.lineWidth = 1.6; ctx.stroke(); ctx.restore();
    for (let r = 0; r < R; r++) { const hue = 190 + r / R * 130; for (let i = 0; i < r + 3; i++) { const x = cx + (i - (r + 2) / 2) * dx, y = pt + r * dy, h = heat[r][i]; ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = .3 + .7 * h; const s = pr * (6 + h * 7); ctx.drawImage(spr(hue), x - s, y - s, s * 2, s * 2); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = h > .05 ? '#fff' : 'hsl(' + hue + ',100%,86%)'; ctx.beginPath(); ctx.arc(x, y, pr * (1 + .35 * h), 0, 7); ctx.fill(); ctx.strokeStyle = 'hsl(' + hue + ',100%,60%)'; ctx.lineWidth = 1.2; ctx.stroke(); } }
    for (let k = 0; k <= R; k++) { const x = cx + (k - R / 2) * dx, w = dx - 4, pk = (G.press && G.press[k]) || 0, y = st + pk * 7, c = col(M[k]); ctx.save(); ctx.shadowColor = c; ctx.shadowBlur = 8 + pk * 26; ctx.fillStyle = LG(0, y, 0, y + slotH, [c, c + '88']); ctx.beginPath(); ctx.roundRect(x - w / 2, y, w, slotH, Math.min(8, w * .3)); ctx.fill(); ctx.restore(); ctx.fillStyle = LG(0, y, 0, y + slotH, ['rgba(255,255,255,.45)', 'rgba(255,255,255,0)']); ctx.beginPath(); ctx.roundRect(x - w / 2, y, w, slotH * .5, Math.min(8, w * .3)); ctx.fill(); const s = (M[k] >= 100 ? M[k].toFixed(0) : '' + M[k]), fs = Math.max(7, Math.min(12, w / (s.length * .62))); ctx.font = '900 ' + fs + 'px "Segoe UI",system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#14041f'; ctx.fillText(s, x, y + slotH / 2 + 1); }
    ctx.fillStyle = LG(cx - hw, 0, cx + hw, 0, ['rgba(62,193,255,0)', 'rgba(255,45,149,.55)', 'rgba(62,193,255,0)']); ctx.fillRect(cx - hw, st + slotH + 5, hw * 2, 2);
    for (const b of balls) { ctx.globalCompositeOperation = 'lighter'; b.trail.forEach((p, i, a) => { const k = (i + 1) / a.length; ctx.fillStyle = 'hsla(' + b.h + ',100%,60%,' + .4 * k + ')'; ctx.beginPath(); ctx.arc(p.x, p.y, br * (.25 + .75 * k), 0, 7); ctx.fill(); }); ctx.fillStyle = RG(b.x, b.y, 0, br * 3.4, ['hsla(' + b.h + ',100%,65%,.7)', 'hsla(' + b.h + ',100%,55%,0)']); ctx.fillRect(b.x - br * 3.4, b.y - br * 3.4, br * 6.8, br * 6.8); ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = RG(b.x - br * .3, b.y - br * .3, 0, br * 1.1, ['#fff', 'hsl(' + b.h + ',100%,66%)', 'hsl(' + b.h + ',100%,45%)']); ctx.beginPath(); ctx.arc(b.x, b.y, br, 0, 7); ctx.fill(); }
    for (const r of rings) { const a = r.l / r.m; ctx.strokeStyle = r.c ? r.c : 'hsla(' + r.h + ',100%,70%,1)'; ctx.globalAlpha = a * .8; ctx.lineWidth = r.w; ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, 7); ctx.stroke(); } ctx.globalAlpha = 1;
    for (const p of pa) { const a = Math.max(0, p.l / p.m); ctx.save(); ctx.translate(p.x, p.y); ctx.globalAlpha = Math.min(1, a * 1.5); if (p.ty === 's') { ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(0, 0, p.s * (.4 + a * .6), 0, 7); ctx.fill(); } else { ctx.rotate(p.rot); ctx.fillStyle = p.c; ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); } ctx.restore(); } ctx.globalAlpha = 1;
    for (const x of txt) { const a = x.l / x.m, sc = Math.min(1, (1 - a) * 7 + .3); ctx.save(); ctx.translate(x.x, x.y); ctx.scale(sc, sc); ctx.globalAlpha = Math.min(1, a * 2.5); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '900 ' + x.sz + 'px "Segoe UI",system-ui'; ctx.shadowColor = x.c; ctx.shadowBlur = 18; ctx.lineWidth = 4; ctx.strokeStyle = '#14041f'; ctx.strokeText(x.t, 0, 0); ctx.fillStyle = '#fff'; ctx.fillText(x.t, 0, 0); if (x.s) { ctx.font = '800 12px "Segoe UI",system-ui'; ctx.fillStyle = x.c; ctx.shadowBlur = 8; ctx.fillText(x.s, 0, x.sz * .8); } ctx.restore(); }
    if (flash > .02) { ctx.fillStyle = 'rgba(255,230,255,' + flash + ')'; ctx.fillRect(-10, -10, W + 20, H + 20); }
    ctx.fillStyle = RG(W / 2, H * .5, H * .35, H * .95, ['rgba(0,0,0,0)', 'rgba(5,2,12,.65)']); ctx.fillRect(-10, -10, W + 20, H + 20);
    ctx.restore();
}
function loop(ts) { const d = Math.min(2.5, (ts - last) / 16.67 || 1); last = ts; t += d; step(d); draw(); requestAnimationFrame(loop); }

function syncBalUI() { const el = $('plinkoBal'); if (el) el.textContent = fmt(balance); }
function clampBet() { bet = Math.min(3, Math.max(.1, Math.round(bet * 10) / 10)); const el = $('plinkoBet'); if (el) el.textContent = bet.toFixed(1); }
function setAuto(v) { auto = v; const a = $('plinkoAuto'); if (a) { a.classList.toggle('on', !!v); a.textContent = v ? 'СТОП' : 'АВТО'; } autoT = 0; }

function bindUI() {
    $('plinkoMinus')?.addEventListener('click', () => { bet -= .1; clampBet(); });
    $('plinkoPlus')?.addEventListener('click', () => { bet += .1; clampBet(); });
    $('plinkoHalf')?.addEventListener('click', () => { bet /= 2; clampBet(); });
    $('plinkoDbl')?.addEventListener('click', () => { bet *= 2; clampBet(); });
    document.querySelectorAll('#plinkoRisk button').forEach(b => b.onclick = () => { if (balls.length) return; risk = b.dataset.r; document.querySelectorAll('#plinkoRisk button').forEach(x => x.classList.toggle('on', x === b)); cfg(); });
    document.querySelectorAll('#plinkoRowsel button').forEach(b => b.onclick = () => { if (balls.length) return; R = +b.dataset.n; document.querySelectorAll('#plinkoRowsel button').forEach(x => x.classList.toggle('on', x === b)); cfg(); });
    $('plinkoDrop')?.addEventListener('click', () => drop());
    $('plinkoAuto')?.addEventListener('click', () => setAuto(auto ? 0 : 1));
    $('plinkoSnd')?.addEventListener('click', () => { mute = !mute; const w = $('plinkoWave'); if (w) w.style.display = mute ? 'none' : ''; });
}

export function resetPlinkoVisuals() {
    if (!cv) return;
    balance = score; syncBalUI();
    clampBet(); cfg(); bindUI();
    requestAnimationFrame(() => { layout(); requestAnimationFrame(() => layout()); });
    requestAnimationFrame(loop);
}
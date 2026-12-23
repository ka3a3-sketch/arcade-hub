// --- START OF FILE vescape.js ---
import * as core from './core.js';
import { showResult } from './core.js';

const $ = id => document.getElementById(id);
let cv, ctx, W, H, FY, RX, SC = 1;
let bet = 0.1, autoOn = false, autoX = 2, mute = false, AC = null;
let crashKind = 'drone', crashT = 60, phase = 'idle', t = 0, last = 0, tRun = 0, x = 1, crash = 2;
let dist = 0, spd = 0, endT = 0, shake = 0, flash = 0, glitch = 0, fade = 0, cashed = 0, nextGate = 600, tick = 0;
let gates = [], pa = [], rain = [], R = {}, D = { x: -200, y: 0, zap: 0 };
let activeGameId = null;
let engineRunning = false;

const fmt = n => n.toFixed(2);
const rnd = (a, b) => a + Math.random() * (b - a);
const hh = (a, b = 1) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
const hap = (k = 'light') => { try { window.Telegram.WebApp.HapticFeedback.impactOccurred(k); } catch (e) {} };
const xcol = v => v >= 100 ? '#ff6ad5' : v >= 20 ? '#ff9a3d' : v >= 5 ? '#ffd23a' : v >= 2 ? '#5ef2b0' : '#ffffff';

function snd(f, d = 0.1, ty = 'sine', v = 0.05, w = 0) {
    if (mute || !AC) return;
    try {
        const o = AC.createOscillator(), g = AC.createGain(), n = AC.currentTime + w;
        o.type = ty; o.frequency.setValueAtTime(f, n); g.gain.setValueAtTime(v, n);
        g.gain.exponentialRampToValueAtTime(0.0001, n + d);
        o.connect(g); g.connect(AC.destination); o.start(n); o.stop(n + d + 0.02);
    } catch (e) {}
}
document.addEventListener('pointerdown', () => { if (!AC) try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} }, { once: true });

const ST = (g, s) => { s.forEach((c, i) => { const a = typeof c == 'string'; g.addColorStop(a ? i / (s.length - 1) : c[0], a ? c : c[1]); }); return g; };
const LG = (a, b, c, d, s) => ST(ctx.createLinearGradient(a, b, c, d), s);
const RG = (px, py, r0, r1, s) => ST(ctx.createRadialGradient(px, py, r0, px, py, r1), s);

let PN = null;
function initPattern() {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d'), im = g.createImageData(128, 128);
    for (let i = 0; i < im.data.length; i += 4) {
        const v = Math.random() * 255;
        im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255;
    }
    g.putImageData(im, 0, 0); PN = ctx.createPattern(c, 'repeat');
}

const WARM = '255,176,100';

function layout() {
    if (!cv) return;
    const r = cv.getBoundingClientRect();
    W = r.width; H = r.height;
    if (W === 0 || H === 0) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = W * dpr; cv.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    SC = Math.max(1, Math.min(1.5, H / 560));
    FY = Math.min(H * 0.68, H - 250);
    RX = W * 0.4; rain = [];
}

function resetScene() {
    R = { ph: 0, air: 0, jt: 0, rot: 0, ox: 0, oy: 0, vx: 0, vy: 0, jet: 0, hurt: 0, trip: 0, tvx: 0, tvy: 0, jmax: 60 };
    D = { x: -220, y: FY - 190 * SC, zap: 0 };
    gates = []; nextGate = dist + 700; spd = 0;
}

function simDist(T) {
    let sp = spd, tt = 0, dd = 0;
    while (tt < T) {
        tt++; const xx = Math.min(Math.exp(0.11 * tt / 60), crash);
        sp += (Math.min(1, tt / 40) * (6 + Math.min(11, Math.log2(xx) * 2.2)) - sp) * 0.08;
        dd += sp;
    }
    return dd;
}

const OBS = [{ k: 'cones', w: 56, h: 26 }, { k: 'crate', w: 42, h: 40 }, { k: 'barrel', w: 30, h: 34 }, { k: 'barrier', w: 62, h: 32 }, { k: 'wire', w: 56, h: 26 }];
const mkGate = (d, fatal) => { const o = OBS[(Math.random() * OBS.length) | 0]; return { d, k: o.k, w: o.w * SC, h: o.h, fatal: fatal ? 1 : 0, hit: 0 }; };
const OBN = { cones: 'ЗАЦЕПИЛ КОНУСЫ', crate: 'ВРЕЗАЛСЯ В ЯЩИКИ', barrel: 'НАЛЕТЕЛ НА БОЧКУ', barrier: 'ВРЕЗАЛСЯ В ШЛАГБАУМ', wire: 'ЗАПУТАЛСЯ В ПРОВОЛОКЕ' };
const OBC = { cones: '255,106,31', crate: '200,140,70', barrel: '255,90,60', barrier: '255,255,255', wire: '200,215,240' };

function crashObs(f) {
    phase = 'caught'; endT = 0; x = crash; R.hurt = 1; R.trip = 1; R.tvx = 3.2; R.tvy = -5.5; f.hit = 1;
    flash = 0.6; shake = 22; glitch = 16; hap('heavy');
    snd(160, 0.3, 'sawtooth', 0.06); snd(90, 0.4, 'square', 0.05, 0.08);
    for (let i = 0; i < 46; i++) pa.push({ x: RX + 16, y: FY - 18, vx: rnd(-3, 9), vy: rnd(-9, 1), g: 0.3, l: rnd(30, 70), m: 70, s: rnd(2, 5), c: 'rgba(' + OBC[f.k] + ',.95)', ty: f.k === 'crate' || f.k === 'barrier' ? 'r' : 's', rot: rnd(0, 6), vr: rnd(-0.4, 0.4) });
    banner(OBN[f.k], 'на x' + fmt(crash) + ' · ставка потеряна', '#ff4d5e', crash, 0);
}

function caught() {
    phase = 'caught'; endT = 0; D.zap = 1; R.hurt = 1; flash = 0.9; shake = 24; glitch = 34; hap('heavy');
    snd(220, 0.35, 'sawtooth', 0.06); snd(110, 0.5, 'sawtooth', 0.06, 0.1);
    for (let i = 0; i < 40; i++) pa.push({ x: RX, y: FY - 30, vx: rnd(-7, 7), vy: rnd(-8, 2), g: 0.2, l: rnd(30, 60), m: 60, s: rnd(2, 4), c: i % 2 ? '#dfe9ff' : '#fff', ty: 's' });
    banner('ПОЙМАН', 'Дрон догнал на x' + fmt(crash) + ' · ставка потеряна', '#ff4d5e', crash, 0);
}

function banner(a, b, c, m, pay) {
    const bt = $('ve-bt'), bp = $('ve-bp'), ban = $('ve-ban'), hist = $('ve-hist');
    if (bt) bt.textContent = a; if (bp) bp.textContent = b;
    if (ban) { ban.style.setProperty('--bc', c); ban.classList.remove('on'); void ban.offsetWidth; ban.classList.add('on'); }
    if (hist) {
        const h = document.createElement('div'); h.className = 've-chip' + (cashed ? ' ve-me' : '');
        h.style.setProperty('--cc', crash < 2 ? '#ff5a6e' : crash < 10 ? '#ffd23a' : '#2ee59d');
        h.textContent = fmt(crash) + 'x'; hist.prepend(h);
        while (hist.children.length > 7) hist.lastChild.remove();
    }
    // Модалка результата
    if (pay > 0) {
        showResult({
            win: true,
            bet: bet,
            mult: m,
            payout: pay,
            name: 'CRASH · V.ESCAPE',
            emoji: '🏃',
            sub: 'Побег удался',
            btn1: 'Забрать',
            btn2: null
        });
    } else {
        showResult({
            win: false,
            bet: bet,
            mult: 0,
            payout: 0,
            emoji: '💥',
            title: a === 'ПОЙМАН' ? 'Пойман' : 'Авария',
            name: 'CRASH · V.ESCAPE',
            btn1: 'Продолжить'
        });
    }
}

function lockUI() {
    const betrow = $('ve-betrow'), autorow = $('ve-autorow');
    if (betrow) betrow.classList.toggle('ve-lock', phase !== 'idle');
    if (autorow) autorow.classList.toggle('ve-lock', phase !== 'idle');
}

async function start() {
    if (phase !== 'idle') return;
    if (bet > core.score + 1e-9) { core.showToast('Недостаточно средств', false); return; }
    const res = await core.apiCall('/api/crash/start', { bet, is_demo: core.isDemoMode });
    if (res && res.error) { core.showToast(res.error, false); return; }
    activeGameId = res.game_id; crash = res.crash;
    core.updateBalance(res.new_balance);
    tRun = 0; x = 1; phase = 'run'; cashed = 0; tick = 1;
    resetScene(); D.x = -220;
    crashKind = Math.random() < 0.45 ? 'obs' : 'drone';
    crashT = Math.max(Math.log(crash) / 0.11 * 60, crashKind === 'obs' ? 100 : 45);
    if (crashKind === 'obs') { const g = mkGate(0, 1); g.d = dist + simDist(crashT) + 12 + g.w / 2; gates.push(g); }
    hap('medium'); snd(520, 0.12, 'square', 0.03); snd(390, 0.12, 'square', 0.03, 0.14);
    lockUI();
}

async function cash(at) {
    if (phase !== 'run' || x < 1.01) return;
    if (!activeGameId) return;
    const m = at || x;
    const gid = activeGameId;
    phase = 'cashing';

    let res = null;
    for (let attempt = 0; attempt < 2; attempt++) {
        res = await core.apiCall('/api/crash/cashout', { game_id: gid, multiplier: m });
        if (res && !res.error) break;
        if (attempt < 1) await new Promise(r => setTimeout(r, 400));
    }
    if (res && res.error) { phase = 'run'; core.showToast(res.error, false); return; }

    activeGameId = null;
    if (!res.is_win) {
        crash = res.crash; x = crash; phase = 'caught'; endT = 0; R.hurt = 1;
        banner('ПОЙМАН', 'на x' + fmt(crash) + ' · ставка потеряна', '#ff4d5e', crash, 0);
        return;
    }
    core.updateBalance(res.new_balance);
    cashed = m; phase = 'esc'; endT = 0; R.jet = 1; R.vx = 2; R.vy = -3;
    flash = 0.5; shake = 10; hap('heavy');
    [523, 659, 784, 1047].forEach((f, i) => snd(f, 0.2, 'sine', 0.05, i * 0.07));
    for (let i = 0; i < 30; i++) pa.push({ x: RX, y: FY - 40, vx: rnd(-6, 6), vy: rnd(-9, -2), g: 0.25, l: rnd(60, 100), m: 100, s: rnd(3, 6), c: '#ffd23a', ty: 'k' });
    if (m >= 10) for (let i = 0; i < 80; i++) pa.push({ x: RX, y: FY - 40, vx: rnd(-8, 8), vy: rnd(-12, -3), g: 0.22, l: rnd(80, 130), m: 130, s: rnd(4, 8), c: 'hsl(' + rnd(0, 360) + ',100%,60%)', ty: 'r', rot: rnd(0, 6), vr: rnd(-0.3, 0.3) });
    banner('ПОБЕГ УДАЛСЯ', 'x' + fmt(m) + '  →  +' + fmt(res.win_amount) + ' GRAM', '#2ee59d', m, res.win_amount);
}

/* ===== РИСОВКА ===== */
function bld(x, w, h, i, col, sc, rim, wins) {
    const top = FY - h; ctx.fillStyle = col; ctx.fillRect(x, top, w, h + 4);
    const ty = hh(i, 5);
    if (ty < 0.2) { ctx.fillRect(x + w * 0.12, top - 9 * sc, w * 0.22, 9 * sc); ctx.fillRect(x + w * 0.55, top - 6 * sc, w * 0.18, 6 * sc); }
    else if (ty < 0.4) { ctx.fillRect(x + w * 0.5, top - 26 * sc, 1.6, 26 * sc); if (wins && Math.sin(t / 16 + i) > 0) { ctx.fillStyle = '#ff5a5a'; ctx.fillRect(x + w * 0.5 - 1, top - 28 * sc, 3.6, 3); } }
    else if (ty < 0.55) { ctx.fillRect(x + w * 0.2, top - 11 * sc, w * 0.34, 9 * sc); ctx.fillRect(x + w * 0.24, top - 3 * sc, 1.8, 4 * sc); ctx.fillRect(x + w * 0.5, top - 3 * sc, 1.8, 4 * sc); }
    else if (ty < 0.75) { ctx.fillRect(x + w * 0.14, top - h * 0.1, w * 0.72, h * 0.1 + 1); }
    ctx.fillStyle = 'rgba(255,255,255,.08)'; ctx.fillRect(x, top, w, 1.4);
    if (wins) {
        ctx.fillStyle = 'rgba(255,205,120,' + wins + ')';
        const ws = 7 * sc + 1, gx = ws + 4, gy = ws + 5;
        for (let r = 0; r * gy + 10 < h - 6; r++) for (let c = 0; c * gx + 6 < w - 6; c++) if (hh(i * 17 + c, r * 3.1) > 0.72) ctx.fillRect(x + 5 + c * gx, top + 8 + r * gy, ws - 1, ws - 1);
    }
    ctx.fillStyle = 'rgba(' + WARM + ',' + rim + ')'; ctx.fillRect(x + w - 2, top, 2, h);
}

function layer(par, cw, hMin, hMax, col, sc, rim, wins) {
    const off = dist * par, i0 = Math.floor(off / cw) - 1, n = Math.ceil(W / cw) + 3;
    for (let i = i0; i < i0 + n; i++) {
        const x = i * cw - off, h = hMin + hh(i, par * 9) * (hMax - hMin), w = cw - (hh(i, 3) > 0.5 ? 2 : cw * 0.14);
        bld(x, w, h, i, col, sc, rim, wins);
        if (hh(i, 11) > 0.86) {
            const cx = x + w * 0.7, ch = h + 60 * sc; ctx.fillStyle = col; ctx.fillRect(cx, FY - ch, 8 * sc + 3, ch);
            ctx.fillStyle = 'rgba(255,255,255,.1)'; ctx.fillRect(cx, FY - ch, 8 * sc + 3, 3);
            ctx.fillStyle = 'rgba(30,20,50,.35)';
            for (let k = 0; k < 5; k++) { const a = ((t * 0.35 + k * 26) % 130) / 130; ctx.globalAlpha = (1 - a) * 0.5; ctx.beginPath(); ctx.ellipse(cx + 4 - a * 70, FY - ch - a * 60 * sc, 6 + a * 26, 4 + a * 16, 0, 0, 7); ctx.fill(); }
            ctx.globalAlpha = 1;
        }
    }
}

function powerlines() {
    const sp = 340, par = 0.5, off = dist * par, i0 = Math.floor(off / sp) - 1, n = Math.ceil(W / sp) + 3;
    ctx.strokeStyle = 'rgba(20,14,40,.85)'; ctx.fillStyle = '#150f2c';
    for (let i = i0; i < i0 + n; i++) {
        const x = i * sp - off, top = FY - 150 * SC;
        ctx.fillRect(x - 2, top, 4, 150 * SC + 10); ctx.fillRect(x - 16, top + 8, 32, 3); ctx.fillRect(x - 12, top + 26, 24, 3);
        ctx.lineWidth = 1.1;
        [[-14, top + 10], [0, top + 10], [14, top + 10]].forEach(([o, y], k) => { ctx.beginPath(); ctx.moveTo(x + o, y); ctx.quadraticCurveTo(x + o + sp / 2, y + 22 + k * 3, x + o + sp, y); ctx.stroke(); });
    }
}

function birds() {
    ctx.strokeStyle = 'rgba(30,16,50,.7)'; ctx.lineWidth = 1.4;
    for (let i = 0; i < 6; i++) {
        const bx = ((i * 97 + t * 0.35 * (0.8 + i % 3 * 0.2)) % (W + 120)) - 60, by = FY * (0.22 + hh(i, 2) * 0.2) + Math.sin(t / 30 + i) * 6, f = Math.sin(t / 5 + i * 2) * 3.2;
        ctx.beginPath(); ctx.moveTo(bx - 7, by - f); ctx.quadraticCurveTo(bx - 3, by - 3, bx, by); ctx.quadraticCurveTo(bx + 3, by - 3, bx + 7, by - f); ctx.stroke();
    }
}

function seg(x0, y0, x1, y1, w0, w1, c) {
    const a = Math.atan2(y1 - y0, x1 - x0), nx = -Math.sin(a), ny = Math.cos(a);
    ctx.fillStyle = c; ctx.beginPath();
    ctx.moveTo(x0 + nx * w0 / 2, y0 + ny * w0 / 2); ctx.lineTo(x1 + nx * w1 / 2, y1 + ny * w1 / 2);
    ctx.arc(x1, y1, w1 / 2, a + Math.PI / 2, a - Math.PI / 2, true); ctx.lineTo(x0 - nx * w0 / 2, y0 - ny * w0 / 2);
    ctx.arc(x0, y0, w0 / 2, a - Math.PI / 2, a + Math.PI / 2, true); ctx.closePath(); ctx.fill();
}

function runner(px, py, s, rot, tt) {
    ctx.save(); ctx.translate(px, py); ctx.rotate(rot); ctx.scale(s, s); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const rn = phase === 'run' || phase === 'cashing' || phase === 'esc', air = R.air || phase === 'esc', p = R.ph * 1.6, bob = rn && !air ? -Math.abs(Math.sin(p)) * 2.6 : Math.sin(tt / 22) * 0.6;
    const O = '#f2742b', Od = '#b9470f', Ol = 'rgba(255,190,120,.75)', SK = '#e2b18a', SKd = '#c08c68';
    const leg = (ph, far) => {
        let a1, a2;
        if (air) { a1 = far ? 0.95 : -0.35; a2 = a1 - (far ? 1.45 : 0.8); }
        else if (rn) { a1 = Math.sin(ph) * 0.95; a2 = a1 - (0.5 + 0.75 * Math.max(0, -Math.cos(ph + 0.6))); }
        else { a1 = far ? 0.1 : -0.06; a2 = a1 - 0.06; }
        const hx = 0, hy = -29 + bob, kx = hx + Math.sin(a1) * 15, ky = hy + Math.cos(a1) * 15, fx = kx + Math.sin(a2) * 15, fy = ky + Math.cos(a2) * 15;
        seg(hx, hy, kx, ky, 8.5, 6.4, far ? Od : O); seg(kx, ky, fx, fy, 6.4, 4.6, far ? Od : O);
        if (!far) {
            ctx.strokeStyle = Ol; ctx.lineWidth = 1.1; ctx.beginPath(); ctx.moveTo(hx + 3, hy + 2); ctx.lineTo(kx + 2.6, ky); ctx.lineTo(fx + 1.8, fy - 2); ctx.stroke();
            ctx.strokeStyle = '#8e96b0'; ctx.lineWidth = 1.7; ctx.beginPath(); ctx.arc(fx, fy - 3, 3.3, 0, 7); ctx.stroke();
            ctx.lineWidth = 1.2; for (let k = 0; k < 3; k++) { const w = Math.sin(tt / 3 + k * 1.4) * 1.6; ctx.beginPath(); ctx.ellipse(fx - 5 - k * 3.4, fy - 1 + w, 1.7, 1.1, 0, 0, 7); ctx.stroke(); }
        }
        ctx.save(); ctx.translate(fx, fy); ctx.rotate(-a2 * 0.35); ctx.fillStyle = far ? '#8f97ad' : '#eef1f8';
        ctx.beginPath(); ctx.roundRect(-3.5, -1.5, 13, 5.6, [2, 3.2, 1.6, 1.6]); ctx.fill();
        ctx.fillStyle = '#2b2f45'; ctx.fillRect(-3.5, 2.6, 13, 1.6); ctx.restore();
    };
    const arm = (ph, far) => {
        let b1, b2;
        if (air) { b1 = far ? -2.3 : -1.3; b2 = b1 + 0.9; }
        else if (rn) { b1 = -Math.sin(ph) * 0.9; b2 = b1 + 1.25 + Math.max(0, Math.cos(ph)) * 0.3; }
        else { b1 = far ? 0.22 : 0.1; b2 = b1 + 0.5; }
        const sx = 3, sy = -46 + bob, ex = sx + Math.sin(b1) * 10, ey = sy + Math.cos(b1) * 10, hx = ex + Math.sin(b2) * 9.5, hy = ey + Math.cos(b2) * 9.5;
        seg(sx, sy, ex, ey, 6, 4.8, far ? Od : O); seg(ex, ey, hx, hy, 4.8, 4, far ? Od : O);
        ctx.fillStyle = far ? SKd : SK; ctx.beginPath(); ctx.arc(hx, hy, 2.7, 0, 7); ctx.fill();
    };
    leg(p + Math.PI, 1); arm(p, 1);
    seg(-1, -29 + bob, 3, -46 + bob, 10.5, 13, O);
    ctx.strokeStyle = Od; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(-5, -32 + bob); ctx.lineTo(5.5, -34 + bob); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.save(); ctx.translate(0, -39 + bob); ctx.rotate(0.18); ctx.fillRect(-6.5, -1, 13, 2.2); ctx.restore();
    ctx.fillStyle = '#fff'; ctx.fillRect(-8, -44 + bob, 4.6, 3.4);
    ctx.strokeStyle = Ol; ctx.lineWidth = 1.1; ctx.beginPath(); ctx.moveTo(8.4, -45 + bob); ctx.lineTo(5.6, -31 + bob); ctx.stroke();
    if (R.jet) {
        const g = ctx.createLinearGradient(-12, 0, -2, 0); g.addColorStop(0, '#59607a'); g.addColorStop(0.5, '#c4cbe0'); g.addColorStop(1, '#6d7590');
        ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(-14, -45 + bob, 6, 18, 2); ctx.roundRect(-8, -45 + bob, 6, 18, 2); ctx.fill();
        ctx.fillStyle = '#e23b4a'; ctx.fillRect(-14, -38 + bob, 12, 2.4);
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        [[-11, '#ff7a2a', 24], [-5, '#ff7a2a', 20]].forEach(([fx, c, L]) => {
            const l = L + rnd(0, 8); ctx.fillStyle = c;
            ctx.beginPath(); ctx.moveTo(fx - 3, -27 + bob); ctx.quadraticCurveTo(fx - 2, -27 + bob + l * 0.5, fx - l * 0.6, -27 + bob + l); ctx.quadraticCurveTo(fx + 3, -27 + bob + l * 0.4, fx + 3, -27 + bob); ctx.fill();
            ctx.fillStyle = '#fff1b0'; ctx.beginPath(); ctx.moveTo(fx - 1.6, -27 + bob); ctx.quadraticCurveTo(fx - 1.4, -27 + bob + l * 0.3, fx - l * 0.2, -27 + bob + l * 0.55); ctx.quadraticCurveTo(fx + 1.6, -27 + bob + l * 0.25, fx + 1.6, -27 + bob); ctx.fill();
        });
        ctx.restore();
    }
    leg(p, 0); arm(p + Math.PI, 0);
    seg(2.5, -46 + bob, 4, -51 + bob, 5.2, 4.6, SKd);
    const hx = 5.5, hy = -57 + bob * 0.7;
    ctx.fillStyle = SK; ctx.beginPath(); ctx.arc(hx, hy, 7.2, 0, 7); ctx.fill();
    ctx.fillStyle = '#2a1c16'; ctx.beginPath(); ctx.moveTo(hx - 7.4, hy + 1); ctx.arc(hx, hy, 7.6, Math.PI * 1.02, Math.PI * 1.9); ctx.quadraticCurveTo(hx + 4, hy - 5, hx - 1, hy - 2.5); ctx.quadraticCurveTo(hx - 5, hy - 1.5, hx - 7.4, hy + 3); ctx.fill();
    ctx.fillStyle = SKd; ctx.beginPath(); ctx.ellipse(hx - 1.8, hy + 1, 1.8, 2.3, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(hx + 3.7, hy - 0.6, 1.9, 1.5, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#1b1220';
    if (R.hurt) { ctx.strokeStyle = '#1b1220'; ctx.lineWidth = 1.1; ctx.beginPath(); ctx.moveTo(hx + 2.4, hy - 1.4); ctx.lineTo(hx + 4.8, hy + 0.2); ctx.moveTo(hx + 4.8, hy - 1.4); ctx.lineTo(hx + 2.4, hy + 0.2); ctx.stroke(); }
    else { ctx.beginPath(); ctx.arc(hx + 4.3, hy - 0.6, 0.95, 0, 7); ctx.fill(); }
    ctx.strokeStyle = '#2a1c16'; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(hx + 2.2, hy - 2.8); ctx.lineTo(hx + 5.8, hy - 2.2); ctx.stroke();
    ctx.fillStyle = SKd; ctx.beginPath(); ctx.moveTo(hx + 6.8, hy - 0.4); ctx.lineTo(hx + 8.8, hy + 1.6); ctx.lineTo(hx + 6.5, hy + 2.2); ctx.fill();
    ctx.strokeStyle = '#7a3b2a'; ctx.lineWidth = 1.1; ctx.beginPath(); if (R.hurt || phase === 'esc') { ctx.ellipse(hx + 4.2, hy + 4.3, 1.5, 1.2, 0, 0, 7); } else { ctx.moveTo(hx + 2.6, hy + 4.4); ctx.lineTo(hx + 5.6, hy + 4.1); } ctx.stroke();
    ctx.strokeStyle = Ol; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(hx, hy, 7.2, -1.1, 0.7); ctx.stroke();
    ctx.restore();
}

function drone(px, py, tt, alert) {
    const rx = RX + R.ox, ry = FY + R.oy - 34 * SC, lx = px + 16 * SC, ly = py + 9 * SC;
    const dx = rx - lx, dy = ry - ly, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L, wd = 30 * SC;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = LG(lx, ly, rx, ry, [alert ? 'rgba(255,90,100,.34)' : 'rgba(' + WARM + ',.34)', alert ? 'rgba(255,90,100,.06)' : 'rgba(255,214,160,.07)']);
    ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(rx + nx * wd, ry + ny * wd); ctx.lineTo(rx - nx * wd, ry - ny * wd); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.save(); ctx.translate(px, py); ctx.rotate(0.05 + Math.sin(tt / 30) * 0.03); ctx.scale(SC, SC); ctx.lineCap = 'round';
    ctx.strokeStyle = '#14172a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-12, 8); ctx.lineTo(-16, 17); ctx.moveTo(12, 8); ctx.lineTo(16, 17); ctx.moveTo(-22, 17); ctx.lineTo(22, 17); ctx.stroke();
    [-1, 1].forEach(q => {
        ctx.strokeStyle = '#23283f'; ctx.lineWidth = 3.4; ctx.beginPath(); ctx.moveTo(q * 14, -4); ctx.lineTo(q * 31, -9); ctx.stroke();
        ctx.fillStyle = '#11142a'; ctx.beginPath(); ctx.roundRect(q * 31 - 4, -15, 8, 8, 2); ctx.fill();
        ctx.fillStyle = 'rgba(190,205,240,.2)'; ctx.beginPath(); ctx.ellipse(q * 31, -16, 19, 2.2 + Math.abs(Math.sin(tt * 1.9 + q)) * 1.4, 0, 0, 7); ctx.fill();
        ctx.strokeStyle = 'rgba(20,24,44,.75)'; ctx.lineWidth = 1.6; const bl = 18 * Math.cos(tt * 1.9 + q); ctx.beginPath(); ctx.moveTo(q * 31 - bl, -16); ctx.lineTo(q * 31 + bl, -16); ctx.stroke();
    });
    ctx.fillStyle = LG(0, -10, 0, 10, ['#4a5070', '#2b3048', '#181b2e']); ctx.beginPath(); ctx.roundRect(-25, -9, 50, 18, 9); ctx.fill();
    ctx.save(); ctx.beginPath(); ctx.roundRect(-25, -9, 50, 18, 9); ctx.clip(); ctx.fillStyle = '#eef1f8'; ctx.fillRect(-26, -1.5, 52, 5); ctx.fillStyle = '#2f66ff'; ctx.fillRect(-26, 3.5, 52, 1.8); ctx.fillStyle = 'rgba(255,255,255,.14)'; ctx.fillRect(-26, -9, 52, 3); ctx.restore();
    ctx.fillStyle = '#1b2038'; ctx.font = '800 5px system-ui'; ctx.textAlign = 'center'; ctx.fillText('POLICE', -4, 2.7);
    ctx.fillStyle = '#262b44'; ctx.beginPath(); ctx.ellipse(3, -9, 10, 5, 0, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(3, -9, 8, Math.PI * 1.15, Math.PI * 1.55); ctx.stroke();
    ctx.fillStyle = '#0b0d1a'; ctx.beginPath(); ctx.arc(16, 10, 5.4, 0, 7); ctx.fill();
    ctx.fillStyle = alert ? '#ff5a64' : '#bfe3ff'; ctx.beginPath(); ctx.arc(17.2, 10.8, 2.4, 0, 7); ctx.fill();
    const sr = Math.sin(tt / 4) > 0; ctx.fillStyle = sr ? '#ff4a5a' : '#4a8bff'; ctx.beginPath(); ctx.arc(-9, -12, 2.6, 0, 7); ctx.fill();
    ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = sr ? 'rgba(255,70,90,.28)' : 'rgba(70,140,255,.28)'; ctx.beginPath(); ctx.arc(-9, -12, 9, 0, 7); ctx.fill();
    ctx.restore();
}

function taser() {
    const rx = RX + R.ox, ry = FY + R.oy - 36 * SC, x0 = D.x + 16 * SC, y0 = D.y + 10 * SC;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    [['rgba(120,170,255,.8)', 3.4], ['#fff', 1.4]].forEach(([c, w]) => {
        ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x0, y0);
        for (let i = 1; i < 8; i++) { const u = i / 8; ctx.lineTo(x0 + (rx - x0) * u + rnd(-9, 9), y0 + (ry - y0) * u + rnd(-9, 9)); }
        ctx.lineTo(rx, ry); ctx.stroke();
    });
    ctx.fillStyle = 'rgba(180,210,255,.6)'; ctx.beginPath(); ctx.arc(rx, ry, 12 + rnd(0, 6), 0, 7); ctx.fill();
    ctx.restore();
}

function drawObs(g, gx, tt) {
    if (g.hit && (g.k === 'crate' || g.k === 'barrel')) return;
    ctx.save(); ctx.translate(gx, FY + 2); ctx.scale(SC, SC);
    const K = g.k; ctx.lineJoin = 'round';
    ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(3, 1, g.w / SC * 0.52, 3.2, 0, 0, 7); ctx.fill();
    if (K === 'cones') {
        [-18, 0, 18].forEach(o => {
            ctx.fillStyle = '#2a2638'; ctx.fillRect(o - 8, -3, 16, 3);
            const gr = LG(o - 7, 0, o + 7, 0, ['#d4470f', '#ff7a2a', '#ff5d14']);
            ctx.fillStyle = gr; ctx.beginPath(); ctx.moveTo(o - 1.8, -26); ctx.lineTo(o + 1.8, -26); ctx.lineTo(o + 7, -3); ctx.lineTo(o - 7, -3); ctx.closePath(); ctx.fill();
            ctx.fillStyle = '#f4f6ff'; ctx.beginPath(); ctx.moveTo(o - 3.6, -17.5); ctx.lineTo(o + 3.6, -17.5); ctx.lineTo(o + 4.4, -12); ctx.lineTo(o - 4.4, -12); ctx.fill();
            ctx.fillStyle = 'rgba(255,200,140,.55)'; ctx.fillRect(o + 5, -10, 1.4, 6);
        });
    } else if (K === 'crate') {
        ctx.fillStyle = '#4a3420'; for (let i = 0; i < 4; i++) ctx.fillRect(-21 + i * 11, -6, 9, 6);
        ctx.fillStyle = '#2b1f14'; ctx.fillRect(-21, -1, 42, 1.4);
        const box = (x, y, w, h) => {
            ctx.fillStyle = LG(x, y, x + w, y + h, ['#c8935a', '#a8743f', '#8a5c30']); ctx.fillRect(x, y, w, h);
            ctx.strokeStyle = '#5c3b1c'; ctx.lineWidth = 1.2; ctx.strokeRect(x + 0.6, y + 0.6, w - 1.2, h - 1.2);
            ctx.beginPath(); for (let k = 1; k < 3; k++) { ctx.moveTo(x + 1, y + h * k / 3); ctx.lineTo(x + w - 1, y + h * k / 3); } ctx.stroke();
            ctx.fillStyle = '#3b3b4c'; ctx.fillRect(x + w * 0.22, y, 2.4, h); ctx.fillRect(x + w * 0.7, y, 2.4, h);
            ctx.fillStyle = 'rgba(255,200,140,.4)'; ctx.fillRect(x + w - 1.6, y, 1.6, h);
        };
        box(-21, -33, 26, 27); box(3, -26, 19, 20);
    } else if (K === 'barrel') {
        ctx.fillStyle = LG(-13, 0, 13, 0, ['#1e4670', '#3f7fb8', '#2a5d8e', '#1a3b5e']); ctx.beginPath(); ctx.roundRect(-13, -36, 26, 36, 4); ctx.fill();
        ctx.fillStyle = 'rgba(0,0,0,.28)'; [-27, -17, -7].forEach(y => ctx.fillRect(-13, y, 26, 2.4));
        ctx.fillStyle = 'rgba(255,255,255,.22)'; [-27, -17, -7].forEach(y => ctx.fillRect(-13, y - 1, 26, 1));
        ctx.fillStyle = '#16324f'; ctx.beginPath(); ctx.ellipse(0, -36, 13, 3, 0, 0, 7); ctx.fill();
        ctx.fillStyle = '#ffd23a'; ctx.beginPath(); ctx.moveTo(0, -26); ctx.lineTo(6, -19); ctx.lineTo(0, -12); ctx.lineTo(-6, -19); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#1b1220'; ctx.fillRect(-0.9, -23, 1.8, 5); ctx.fillRect(-0.9, -16.5, 1.8, 1.8);
        ctx.fillStyle = 'rgba(200,120,60,.35)'; ctx.beginPath(); ctx.ellipse(-6, -4, 4, 2.4, 0, 0, 7); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.3)'; ctx.fillRect(-9, -34, 2.4, 32);
    } else if (K === 'barrier') {
        ctx.fillStyle = LG(0, -32, 0, 0, ['#b2b1c8', '#8d8ca6', '#6c6b85']);
        ctx.beginPath(); ctx.moveTo(-31, 0); ctx.lineTo(-31, -9); ctx.lineTo(-24, -14); ctx.lineTo(-20, -30); ctx.lineTo(20, -30); ctx.lineTo(24, -14); ctx.lineTo(31, -9); ctx.lineTo(31, 0); ctx.closePath(); ctx.fill();
        ctx.save(); ctx.beginPath(); ctx.rect(-21, -30, 42, 13); ctx.clip();
        ctx.fillStyle = '#f4f4ff'; ctx.fillRect(-21, -30, 42, 13);
        ctx.fillStyle = '#e0284a'; for (let i = -34; i < 30; i += 12) { ctx.beginPath(); ctx.moveTo(i, -17); ctx.lineTo(i + 6, -17); ctx.lineTo(i + 14, -30); ctx.lineTo(i + 8, -30); ctx.fill(); }
        ctx.restore();
        ctx.strokeStyle = 'rgba(20,18,40,.4)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-12, -12); ctx.lineTo(-9, -6); ctx.lineTo(-13, -2); ctx.moveTo(14, -14); ctx.lineTo(11, -8); ctx.stroke();
        ctx.fillStyle = 'rgba(255,210,170,.45)'; ctx.fillRect(29, -9, 2, 9);
        const bl = Math.sin(tt / 6) > 0; ctx.fillStyle = bl ? '#ffc23a' : '#7a5a18'; ctx.beginPath(); ctx.arc(0, -33, 3.2, 0, 7); ctx.fill();
        if (bl) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,190,70,.35)'; ctx.beginPath(); ctx.arc(0, -33, 10, 0, 7); ctx.fill(); ctx.restore(); }
    } else {
        ctx.fillStyle = '#2c2b3d'; ctx.fillRect(-30, -24, 4, 24); ctx.fillRect(26, -24, 4, 24);
        ctx.fillStyle = 'rgba(255,200,140,.35)'; ctx.fillRect(29, -24, 1, 24);
        ctx.lineWidth = 1.9;
        for (let k = 0; k < 2; k++) { ctx.strokeStyle = k ? '#e1e6f5' : '#4b4f66'; ctx.beginPath(); for (let i = 0; i < 9; i++) { const cx = -24 + i * 6 + k * 1.2; ctx.moveTo(cx + 10, -13 + k * -1); ctx.ellipse(cx, -13 + k * -1, 10, 9.5, 0, 0, 7); } ctx.stroke(); }
        ctx.strokeStyle = '#cfd5e8'; ctx.lineWidth = 1; ctx.beginPath(); for (let i = 0; i < 9; i++) { const cx = -24 + i * 6; ctx.moveTo(cx - 3, -22); ctx.lineTo(cx - 1, -26); ctx.moveTo(cx + 3, -3); ctx.lineTo(cx + 5, 0); } ctx.stroke();
        const sp2 = Math.max(0, Math.sin(tt / 12 + g.d)); if (sp2 > 0.9) { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(6, -20, 1.6, 0, 7); ctx.fill(); }
    }
    ctx.restore();
}

function draw() {
    if (!ctx) return;
    const sx = W * 0.72, sy = FY - 20 * SC, BS = Math.min(1.1, SC);
    ctx.save(); if (shake > 0.5) ctx.translate(rnd(-1, 1) * shake * 0.5, rnd(-1, 1) * shake * 0.5);
    ctx.fillStyle = LG(0, 0, 0, FY, [[0, '#10154a'], [0.36, '#3c2a79'], [0.66, '#b84a74'], [0.86, '#ee7f58'], [1, '#ffc47a']]); ctx.fillRect(-10, -10, W + 20, FY + 14);
    ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = RG(sx, sy, 0, 300 * SC, ['rgba(255,244,214,.95)', [0.07, 'rgba(255,214,150,.75)'], [0.22, 'rgba(255,150,100,.3)'], 'rgba(255,120,90,0)']); ctx.fillRect(0, 0, W, FY + 10); ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#fff3d6'; ctx.beginPath(); ctx.arc(sx, sy, 24 * SC, 0, 7); ctx.fill();
    for (let i = 0; i < 6; i++) { const w = W + 500, cx = (((i * 330 - dist * 0.02 * (1 + i * 0.3)) % w) + w) % w - 250, cy = FY * (0.16 + 0.13 * i), L = 170 + (i * 53 % 140); ctx.fillStyle = 'rgba(30,16,60,.22)'; ctx.beginPath(); ctx.ellipse(cx, cy + 4, L, 5 + i % 3, 0, 0, 7); ctx.fill(); ctx.fillStyle = 'rgba(255,170,130,' + (0.2 + i * 0.05) + ')'; ctx.beginPath(); ctx.ellipse(cx, cy, L, 4 + i % 3, 0, 0, 7); ctx.fill(); }
    birds();
    layer(0.025, 70, 36 * BS, 100 * BS, '#9a5a8e', 0.5, 0, 0); layer(0.06, 90, 56 * BS, 160 * BS, '#74488e', 0.65, 0.1, 0);
    ctx.fillStyle = LG(0, FY - 190 * SC, 0, FY, ['rgba(255,150,100,0)', 'rgba(255,150,100,.28)']); ctx.fillRect(0, FY - 190 * SC, W, 190 * SC);
    layer(0.12, 112, 80 * BS, 220 * BS, '#4b3580', 0.8, 0.22, 0.5); powerlines(); layer(0.24, 150, 110 * BS, 300 * BS, '#2c2158', 1, 0.34, 0.7);
    ctx.fillStyle = LG(0, FY - 50, 0, FY, ['rgba(255,140,90,0)', 'rgba(255,140,90,.3)']); ctx.fillRect(0, FY - 50, W, 50);
    ctx.fillStyle = LG(0, FY, 0, H, ['#37324e', '#242036', '#121120']); ctx.fillRect(-10, FY, W + 20, H - FY + 10);
    ctx.fillStyle = '#8c8aa8'; ctx.fillRect(-10, FY, W + 20, 6 * SC); ctx.fillStyle = '#c0bed8'; ctx.fillRect(-10, FY, W + 20, 1.5); ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.fillRect(-10, FY + 6 * SC, W + 20, 3);
    for (let i = Math.floor(dist / 150) - 1; i < Math.floor(dist / 150) + Math.ceil(W / 150) + 2; i++) {
        const px = i * 150 - dist, q = hh(i, 8);
        ctx.fillStyle = 'rgba(0,0,0,' + (0.12 + q * 0.12) + ')'; ctx.fillRect(px + q * 60, FY + (14 + q * 30) * SC, 26 + q * 50, 2 + q * 3);
        if (q > 0.55) { ctx.fillStyle = 'rgba(255,170,120,.16)'; ctx.beginPath(); ctx.ellipse(px + 70, FY + (26 + q * 18) * SC, 30 + q * 22, 3.4, 0, 0, 7); ctx.fill(); ctx.fillStyle = 'rgba(255,230,200,.22)'; ctx.fillRect(px + 54, FY + (25 + q * 18) * SC, 16, 1.2); }
    }
    ctx.fillStyle = 'rgba(235,230,215,.55)'; for (let i = Math.floor(dist / 90) - 1; i < Math.floor(dist / 90) + Math.ceil(W / 90) + 2; i++) ctx.fillRect(i * 90 - dist, FY + 34 * SC, 46, 3);
    for (const g of gates) { const gx = RX + g.d - dist; if (gx < -90 || gx > W + 90) continue; drawObs(g, gx, t); }
    const rx = RX + R.ox, jh = R.air ? Math.sin(Math.PI * R.jt / 26) * (R.jmax || 58 * SC) : 0, ry = FY + R.oy - jh;
    const lean = phase === 'run' || phase === 'cashing' || phase === 'esc' ? 0.1 + Math.min(0.14, spd * 0.011) : 0;
    ctx.save(); ctx.beginPath(); ctx.rect(0, FY + 8 * SC, W, H); ctx.clip(); ctx.globalAlpha = 0.16; ctx.translate(0, 2 * FY + 6); ctx.scale(1, -1); runner(rx, ry, SC, -(R.rot + lean), t); ctx.restore();
    ctx.fillStyle = 'rgba(0,0,0,.34)'; ctx.beginPath(); ctx.ellipse(rx, FY + 4, 20 * SC * (1 - Math.min(0.6, jh / 160)), 3.6, 0, 0, 7); ctx.fill();
    drone(D.x, D.y, t, phase === 'caught' && !R.trip || phase === 'end' && !cashed && crashKind === 'drone');
    runner(rx, ry, SC, R.rot + lean, t);
    if (D.zap > 0) taser();
    for (const p of pa) {
        const a = Math.max(0, p.l / p.m); ctx.save(); ctx.translate(p.x, p.y); ctx.globalAlpha = Math.min(1, a * 1.6);
        if (p.ty === 's') { ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(0, 0, p.s * (0.3 + a * 0.7), 0, 7); ctx.fill(); }
        else if (p.ty === 'f') { ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(' + p.c + ',' + a + ')'; ctx.beginPath(); ctx.arc(0, 0, p.s * a + 1, 0, 7); ctx.fill(); }
        else if (p.ty === 'd') { ctx.fillStyle = 'rgba(' + p.c + ',' + a * 0.38 + ')'; ctx.beginPath(); ctx.arc(0, 0, p.s * (2.6 - a * 1.3), 0, 7); ctx.fill(); }
        else if (p.ty === 'k') { ctx.fillStyle = '#f6c744'; ctx.strokeStyle = '#8a5a10'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.ellipse(0, 0, p.s * Math.abs(Math.cos(p.l / 5)), p.s, 0, 0, 7); ctx.fill(); ctx.stroke(); }
        else { ctx.rotate(p.rot); ctx.fillStyle = p.c; ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); }
        ctx.restore();
    }
    ctx.fillStyle = 'rgba(255,210,160,.35)';
    for (let i = 0; i < 26; i++) { const w = W + 80, mx = (((hh(i, 1) * w * 2 - dist * (0.4 + hh(i, 2) * 0.9) + Math.sin(t / 60 + i) * 10) % w) + w) % w - 40, my = hh(i, 3) * FY + Math.sin(t / 50 + i * 2) * 8; ctx.beginPath(); ctx.arc(mx, my, 0.8 + hh(i, 4) * 1.2, 0, 7); ctx.fill(); }
    if (spd > 9) { ctx.strokeStyle = 'rgba(255,236,214,' + Math.min(0.22, (spd - 9) * 0.03) + ')'; ctx.lineWidth = 1.2; ctx.beginPath(); for (let i = 0; i < 12; i++) { const yy = hh(i, 9) * FY * 0.9 + 20, xx = ((hh(i, 4) * W * 2 - dist * 2.4) % (W * 1.5) + W * 1.5) % (W * 1.5) - 60; ctx.moveTo(xx, yy); ctx.lineTo(xx + 36 + spd * 3, yy); } ctx.stroke(); }
    for (let i = 0; i < 3; i++) {
        const w = W + 520, px = (((i * 540 - dist * 1.5) % w) + w) % w - 240;
        ctx.fillStyle = 'rgba(10,7,24,.78)'; ctx.fillRect(px, -10, 6, FY + 46); ctx.fillRect(px - 22, 22, 28, 4);
        ctx.fillStyle = '#ffd9a0'; ctx.fillRect(px - 24, 26, 12, 3);
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = RG(px - 18, 30, 0, 160, ['rgba(255,190,110,.4)', 'rgba(255,190,110,0)']); ctx.fillRect(px - 180, 0, 330, FY + 30);
        ctx.fillStyle = LG(0, 29, 0, FY + 20, ['rgba(255,200,130,.16)', 'rgba(255,200,130,0)']); ctx.beginPath(); ctx.moveTo(px - 18, 29); ctx.lineTo(px - 80, FY + 20); ctx.lineTo(px + 40, FY + 20); ctx.fill();
        ctx.restore();
    }
    ctx.restore();
    if (glitch > 0) for (let i = 0; i < 6; i++) { const yy = rnd(0, H), hgt = rnd(4, 30), off = rnd(-16, 16); ctx.drawImage(cv, 0, yy * (cv.height / H), cv.width, hgt * (cv.height / H), off, yy, W, hgt); }
    if (flash > 0.02) { ctx.fillStyle = 'rgba(255,244,230,' + flash * 0.75 + ')'; ctx.fillRect(0, 0, W, H); }
    if (PN) { ctx.save(); ctx.translate(rnd(0, 128), rnd(0, 128)); ctx.globalAlpha = 0.06; ctx.fillStyle = PN; ctx.fillRect(-128, -128, W + 256, H + 256); ctx.restore(); }
    ctx.fillStyle = RG(W / 2, H * 0.48, H * 0.3, H * 0.95, ['rgba(0,0,0,0)', 'rgba(6,4,18,.62)']); ctx.fillRect(0, 0, W, H);
    if (fade > 0) { ctx.fillStyle = 'rgba(8,6,20,' + fade + ')'; ctx.fillRect(0, 0, W, H); }
}

function step(d) {
    const targetSpd = (phase === 'run' || phase === 'cashing') ? Math.min(1, tRun / 40) * (6 + Math.min(11, Math.log2(Math.max(1, x)) * 2.2)) : phase === 'esc' ? 20 : 0;
    spd += (targetSpd - spd) * (phase === 'caught' ? 0.12 : 0.08) * d;
    dist += spd * d;
    if (phase === 'run') {
        tRun += d;
        const raw = Math.exp(0.11 * tRun / 60);
        x = Math.floor(Math.min(raw, crash) * 100) / 100;
        if (Math.floor(x) > tick) { tick = Math.floor(x); snd(600 + Math.min(900, tick * 40), 0.06, 'triangle', 0.03); }
        if (autoOn && autoX <= crash && raw >= autoX) cash(autoX);
        else if (raw >= crash && crash >= 1000) cash(1000);
        else if (crashKind === 'drone') { if (raw >= crash && tRun >= 45) caught(); }
        else { const f = gates.find(q => q.fatal); if (f && (RX + f.d - dist - f.w / 2 <= RX + 10 || tRun > crashT + 150)) crashObs(f); }
    } else if (phase === 'caught' || phase === 'esc') {
        endT += d;
        if (endT > (phase === 'esc' ? 130 : 110)) { phase = 'end'; endT = 0; }
    } else if (phase === 'end') {
        endT += d;
        if (endT > 20) { phase = 'idle'; fade = 1; resetScene(); lockUI(); }
    }
    const tx = RX - (phase === 'caught' && R.trip ? 50 : 88) * SC + Math.sin(t / 20) * 8, ty = FY - 155 * SC + Math.sin(t / 14) * 9;
    D.x += (tx - D.x) * 0.07 * d; D.y += (ty - D.y) * 0.1 * d;
    if (phase === 'idle' || phase === 'end') D.x += (RX - 420 - D.x) * 0.04 * d;
    if (phase === 'esc') { D.x -= 3 * d; D.y -= 0.2 * d; }
    if (D.zap > 0) D.zap = Math.max(0, D.zap - 0.04 * d);
    R.ph += d * (spd * 0.05 + 0.02);
    if ((phase === 'run' || phase === 'esc') && !R.air && Math.floor(t) % 3 === 0) pa.push({ x: RX + R.ox - 10, y: FY - 1, vx: -spd * 0.22, vy: rnd(-0.6, -0.1), g: 0, l: 26, m: 26, s: 2.6, c: '205,175,150', ty: 'd' });
    if (phase === 'run') {
        while (nextGate < dist + W + 200) {
            const f = gates.find(q => q.fatal);
            if (f && Math.abs(nextGate - f.d) < 400) { nextGate = f.d + 400; continue; }
            gates.push(mkGate(nextGate, 0)); nextGate += Math.max(rnd(300, 560), spd * 28 + 130);
        }
        for (const g of gates) {
            const gx = RX + g.d - dist;
            if (!R.air && gx - RX > 0 && gx - RX <= spd * 13 && gx > RX) { R.air = 1; R.jt = 0; R.jmax = g.fatal ? g.h * SC * 0.55 : 62 * SC; }
        }
    }
    if (R.air) { R.jt += d; if (R.jt >= 26) { R.air = 0; R.jt = 0; } }
    gates = gates.filter(g => g.d > dist - 300);
    if (phase === 'esc') {
        R.vx += 0.4 * d; R.vy -= 0.22 * d; R.ox += R.vx * d; R.oy += R.vy * d; R.rot = -0.5;
        pa.push({ x: RX + R.ox - 16, y: FY + R.oy - 34, vx: rnd(-4, -1), vy: rnd(-1, 1), g: 0, l: 22, m: 22, s: rnd(4, 8), c: '255,' + (120 + rnd(0, 120) | 0) + ',40', ty: 'f' });
    }
    if (phase === 'caught') {
        if (R.trip) { R.ox += R.tvx * d; R.oy += R.tvy * d; R.tvy += 0.4 * d; if (R.oy > 0) { R.oy = 0; R.tvy = -R.tvy * 0.35; R.tvx *= 0.6; } R.rot += (1.7 - R.rot) * 0.1 * d; }
        else { R.rot += ((-1.45) - R.rot) * 0.12 * d; R.ox += (-18 - R.ox) * 0.1 * d; }
    }
    for (const p of pa) { p.x += p.vx * d; p.y += p.vy * d; p.vy += (p.g || 0) * d; p.l -= d; if (p.vr) p.rot += p.vr * d; }
    pa = pa.filter(p => p.l > 0);
    for (const r of rain) { r.x -= (5 + spd * 0.35) * d; r.y += r.s * d; if (r.y > H || r.x < -30) { r.x = rnd(0, W + 100); r.y = rnd(-40, 0); } }
    shake *= 0.9; flash *= 0.92; if (glitch > 0) glitch -= d; if (fade > 0) fade = Math.max(0, fade - 0.05 * d);

    const xvEl = $('ve-xv'), wvEl = $('ve-wv'), goEl = $('ve-go');
    let shown;
    if (phase === 'idle') shown = 1;
    else if (phase === 'esc' || (phase === 'end' && cashed)) shown = cashed;
    else if (phase === 'caught' || (phase === 'end' && !cashed)) shown = crash;
    else shown = x;
    if (xvEl) {
        xvEl.textContent = phase === 'idle' ? '1.00x' : fmt(shown) + 'x';
        xvEl.style.setProperty('--xc', phase === 'caught' || (phase === 'end' && !cashed) ? '#ff4d5e' : xcol(shown));
    }
    if (wvEl) {
        wvEl.textContent = phase === 'idle' ? 'ГОТОВ К ПОБЕГУ'
            : phase === 'caught' || (phase === 'end' && !cashed) ? (crashKind === 'obs' ? 'АВАРИЯ' : 'ПОЙМАН')
            : phase === 'esc' || (phase === 'end' && cashed) ? '+' + fmt(bet * cashed) + ' GRAM'
            : 'ВЫИГРЫШ ' + fmt(bet * x) + ' GRAM';
    }
    if (goEl) {
        goEl.disabled = !(phase === 'idle' || (phase === 'run' && x >= 1.01));
        goEl.classList.toggle('cash', phase === 'run' || phase === 'cashing');
        goEl.textContent = phase === 'idle' ? 'СБЕЖАТЬ · ' + fmt(bet) + ' GRAM'
            : phase === 'cashing' ? '...'
            : phase === 'run' ? (x >= 1.01 ? 'ЗАБРАТЬ ' + fmt(bet * x) + ' GRAM' : 'ЗАБЕГ...')
            : '...';
    }
}

function loop(ts) {
    const d = Math.min(2.5, (ts - last) / 16.67 || 1);
    last = ts; t += d;
    step(d); draw();
    requestAnimationFrame(loop);
}

export function resetVescapeVisuals() {
    if (!cv) {
        cv = $('ve-canvas');
        if (!cv) return;
        ctx = cv.getContext('2d');
        initPattern();
        addEventListener('resize', layout);
    }
    layout();
    if (!engineRunning) { engineRunning = true; requestAnimationFrame(loop); }
    const betEl = $('ve-bet');
    if (betEl) betEl.textContent = bet.toFixed(1);
    const axEl = $('ve-ax');
    if (axEl) axEl.textContent = fmt(autoX);
    const aoEl = $('ve-ao');
    if (aoEl) { aoEl.classList.toggle('on', autoOn); aoEl.onclick = () => { autoOn = !autoOn; aoEl.classList.toggle('on', autoOn); }; }
    const sndBtn = $('ve-snd');
    if (sndBtn) { sndBtn.textContent = mute ? '🔇' : '🔊'; sndBtn.onclick = () => { mute = !mute; sndBtn.textContent = mute ? '🔇' : '🔊'; }; }
    const mEl = $('ve-m'); if (mEl) mEl.onclick = () => { if (phase !== 'idle') return; bet = Math.max(0.1, Math.round((bet - 0.1) * 10) / 10); if (betEl) betEl.textContent = bet.toFixed(1); };
    const pEl = $('ve-p'); if (pEl) pEl.onclick = () => { if (phase !== 'idle') return; bet = Math.min(3, Math.round((bet + 0.1) * 10) / 10); if (betEl) betEl.textContent = bet.toFixed(1); };
    const hEl = $('ve-half'); if (hEl) hEl.onclick = () => { if (phase !== 'idle') return; bet = Math.max(0.1, Math.round(bet * 5) / 10); if (betEl) betEl.textContent = bet.toFixed(1); };
    const dEl = $('ve-dbl'); if (dEl) dEl.onclick = () => { if (phase !== 'idle') return; bet = Math.min(3, Math.round(bet * 20) / 10); if (betEl) betEl.textContent = bet.toFixed(1); };
    const amEl = $('ve-am'); if (amEl) amEl.onclick = () => { const step = autoX < 2 ? 0.1 : autoX < 10 ? 0.5 : autoX < 100 ? 5 : 50; autoX = Math.max(1.1, Math.round((autoX - step) * 100) / 100); if (axEl) axEl.textContent = fmt(autoX); };
    const apEl = $('ve-ap'); if (apEl) apEl.onclick = () => { const step = autoX < 2 ? 0.1 : autoX < 10 ? 0.5 : autoX < 100 ? 5 : 50; autoX = Math.min(1000, Math.round((autoX + step) * 100) / 100); if (axEl) axEl.textContent = fmt(autoX); };
    const goEl = $('ve-go'); if (goEl) goEl.onclick = () => { if (phase === 'idle') start(); else if (phase === 'run') cash(); };
    if (phase === 'idle') resetScene();
}
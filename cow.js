// --- START OF FILE cow.js ---
import { tg, score, updateBalance, isDemoMode, showToast, apiCall } from './core.js';

const $ = id => document.getElementById(id);
const cv = $('cowC'), ctx = cv ? cv.getContext('2d') : null;
let W = 0, H = 0, CY = 0, G = null, last = 0, balance = 0, bet = .1;

const dpr = Math.min(2, window.devicePixelRatio || 1);
const MW = 72;
let LW = 84;
let PT = 156;
const N = 25;
const HOPF = 36;
const S = 0.9;
const INK = '#2b1b3a';

const fmt = n => n.toFixed(2), fx_ = x => x >= 100 ? x.toFixed(0) : x.toFixed(2), rnd = (a, b) => a + Math.random() * (b - a);
const hh = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

const PR = k => .94 - .51 * Math.pow((k - 1) / 24, 2.2);
const XS = [1];
{ let pr = 1; for (let k = 1; k <= N; k++) { pr *= PR(k); XS[k] = .97 / pr; } }

const ST = (g, s) => { s.forEach((c, i) => { const a = typeof c == 'string'; g.addColorStop(a ? i / (s.length - 1) : c[0], a ? c : c[1]); }); return g; };
const LG = (a, b, c, d, s) => ST(ctx.createLinearGradient(a, b, c, d), s);
const RG = (x, y, r0, r1, s) => ST(ctx.createRadialGradient(x, y, r0, x, y, r1), s);
const hap = (t = 'light') => { try { tg?.HapticFeedback?.impactOccurred(t); } catch (e) {} };

function mkPat(sz, fn) { const c = document.createElement('canvas'); c.width = c.height = sz; const x = c.getContext('2d'); fn(x, sz); return ctx.createPattern(c, 'repeat'); }
const PA = mkPat(96, (x, s) => { for (let i = 0; i < 160; i++) { x.fillStyle = Math.random() < .5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.1)'; x.fillRect(Math.random() * s, Math.random() * s, rnd(1, 3), rnd(1, 3)); } });
const PG = mkPat(80, (x, s) => { for (let i = 0; i < 50; i++) { const a = Math.random() * s, b = Math.random() * s; x.strokeStyle = Math.random() < .5 ? 'rgba(255,255,200,.22)' : 'rgba(20,90,30,.2)'; x.lineWidth = 2; x.beginPath(); x.moveTo(a, b); x.lineTo(a + rnd(-2, 2), b - rnd(4, 8)); x.stroke(); } });
const PS = mkPat(90, (x, s) => { for (let i = 0; i < 70; i++) { x.fillStyle = Math.random() < .5 ? 'rgba(130,170,225,.2)' : 'rgba(255,255,255,.9)'; x.beginPath(); x.arc(Math.random() * s, Math.random() * s, rnd(.8, 2.2), 0, 7); x.fill(); } });
const SN = Array.from({ length: 130 }, () => ({ x: Math.random(), y: Math.random(), r: rnd(1, 3.4), sp: rnd(.5, 1.6), ph: rnd(0, 6) }));
const FF = Array.from({ length: 26 }, () => ({ x: Math.random(), y: Math.random(), ph: rnd(0, 6), sp: rnd(.2, .6) }));

let TM = 'day';
try { TM = localStorage.getItem('kv_theme') || 'day'; } catch (e) {}
function setTheme(n) { TM = n; try { localStorage.setItem('kv_theme', n); } catch (e) {} document.querySelectorAll('.cow-th').forEach(b => b.classList.toggle('on', b.dataset.t === n)); }
document.querySelectorAll('.cow-th').forEach(b => b.onclick = () => { setTheme(b.dataset.t); hap(); });

const CT = [{ k: 'hatch', len: 78, w: 44 }, { k: 'taxi', len: 84, w: 44 }, { k: 'sport', len: 86, w: 42 }, { k: 'police', len: 88, w: 44 }, { k: 'bus', len: 150, w: 50 }, { k: 'truck', len: 130, w: 50 }];
const CC = ['#ff5a5f', '#3ec1ff', '#7d5cff', '#37d67a', '#ff8a2a', '#f45bb5', '#ffd23a'];
const cloudsS = Array.from({ length: 4 }, () => ({ x: rnd(0, 1), y: rnd(0, 1), rx: rnd(90, 170), ry: rnd(40, 80), s: rnd(.00008, .00016) }));

function fit() {
    if (!cv) return;
    const stage = cv.parentElement;
    const r = (stage || cv).getBoundingClientRect();
    if (r.width < 50 || r.height < 120) { setTimeout(fit, 80); return; }
    W = r.width; H = r.height;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const usable = Math.max(200, W - 12);
    LW = Math.max(72, Math.min(100, usable / 2.6 - MW));
    PT = LW + MW;
    CY = Math.round(Math.max(118, Math.min(H - 100, H * 0.58)));
}
addEventListener('resize', fit);
const lx = k => k * PT - (LW * 0.5);

function newCar(l, y, k) {
    const t = CT[k !== undefined ? k : Math.floor(Math.random() * CT.length)];
    return { y, v: l.v, len: t.len, w: t.w, ty: t.k, dir: l.dir, col: t.k === 'taxi' ? '#ffd23a' : t.k === 'police' ? '#f4f6fb' : CC[Math.floor(Math.random() * CC.length)] };
}

function mk(b) {
    const L = [];
    for (let k = 1; k <= N; k++) L[k] = { k, dir: k % 2 ? 1 : -1, v: rnd(3.6, 5.6) + k * .07, cars: [], acc: 0, gap: rnd(260, 520), init: false };
    return { bet: b, k: 0, phase: 'idle', L, pa: [], pops: [], sched: [], t: 0, shake: 0, flash: 0, cam: -W * .3, hop: 0, fail: false, hitDone: false, cow: { x: 0, dy: 22, h: 0, rot: 0, sx: 1, sy: 1, ph: 0, sw: 0, face: 'idle', vx: 0, vy: 0, vr: 0, shk: 0 } };
}

function sp(x, y, n, o) {
    for (let i = 0; i < n; i++) {
        const a = rnd(0, 6.283), v = rnd(.3, 1) * (o.v || 4);
        G.pa.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - (o.up || 0), g: o.g || 0, l: (o.l || 40) * rnd(.7, 1.1), m: o.l || 40, s: (o.s || 4) * rnd(.7, 1.2), ty: o.ty || 'c', c: Array.isArray(o.c) ? o.c[Math.floor(Math.random() * o.c.length)] : (o.c || '#fff'), rot: rnd(0, 6), vr: rnd(-.3, .3), grow: o.grow || 0 });
    }
}
const pop = (x, y, txt, col, burst, sz) => G.pops.push({ x, y, txt, col, burst, sz, l: 55, m: 55 });

function ui() {
    const r = G.phase === 'ready', k = G.k;
    const fwd = $('cowFwd'), cash = $('cowCash');
    if (fwd) { fwd.disabled = !r; fwd.innerHTML = 'ШАГ<small>x' + fx_(XS[Math.min(N, k + 1)]) + '</small>'; }
    if (cash) { cash.disabled = !(r && k > 0); cash.innerHTML = 'ЗАБРАТЬ<small>' + fmt(G.bet * XS[k]) + ' GRAM</small>'; }
    const ch = $('cowChance'); if (ch) ch.textContent = k < N ? 'Шанс перейти полосу ' + (k + 1) + ': ' + Math.round(PR(k + 1) * 100) + '%' : '';
    const xv = $('cowXv'), wv = $('cowWv'), ln = $('cowLn'), bar = $('cowBar'), bal = $('cowBal');
    if (xv) xv.textContent = 'x' + fx_(XS[k]); if (wv) wv.textContent = fmt(G.bet * XS[k]) + ' GRAM';
    if (ln) ln.textContent = 'Полоса ' + k + ' из ' + N;
    if (bar) bar.style.width = k / N * 100 + '%';
    if (bal) bal.textContent = fmt(balance);
}
function upd() {
    bet = Math.min(3, Math.max(.1, Math.round(bet * 10) / 10));
    const b = $('cowBet'); if (b) b.textContent = bet.toFixed(1);
    const st = $('cowStart'); if (st) st.textContent = 'Играть · ' + fmt(bet) + ' GRAM';
    const bal = $('cowBal'); if (bal) bal.textContent = fmt(balance);
    document.querySelectorAll('#cowChips .cow-chip').forEach(b => b.classList.toggle('on', +b.dataset.v === bet));
}

async function startCow() {
    if (bet > balance + 1e-9) { showToast('Недостаточно средств', false); return; }
    const res = await apiCall('/api/cow/start', { bet, is_demo: isDemoMode });
    if (res && res.error) { showToast(res.error, false); return; }
    updateBalance(res.new_balance); balance = res.new_balance;
    const t = G.t; G = mk(bet); G.t = t; G.phase = 'ready';
    $('cowSetup')?.classList.add('hide'); $('cowPlay')?.classList.remove('hide'); $('cowHud')?.classList.remove('off');
    requestAnimationFrame(() => { fit(); requestAnimationFrame(fit); });
    hap('medium'); ui();
}

async function pressFwd() {
    if (G.phase !== 'ready') return;
    G.phase = 'wait'; G.wait = 0; G.hitDone = false; ui(); hap();
    let res;
    try { res = await apiCall('/api/cow/step', { step: G.k + 1, is_demo: isDemoMode }); }
    catch (e) { res = { error: 'Ошибка сети' }; }
    if (res && res.error) {
        showToast(res.error, false);
        if (/активн|начните|No active/i.test(res.error)) {
            G.phase = 'over'; done('lose', 0);
        } else { G.phase = 'ready'; ui(); }
        return;
    }
    G.fail = !res.pass;
}

async function pressCash() {
    if (G.phase !== 'ready' || G.k < 1) return;
    G.phase = 'cash';
    const res = await apiCall('/api/cow/cash', { bet: G.bet, step: G.k, is_demo: isDemoMode });
    if (res && res.error) {
        showToast(res.error, false);
        if (/активн|начните|No active/i.test(res.error)) {
            G.phase = 'over'; done('lose', 0);
        } else { G.phase = 'ready'; ui(); }
        return;
    }
    updateBalance(res.new_balance); balance = res.new_balance;
    const pay = res.payout;
    G.cow.face = 'happy'; ui(); hap('medium');
    sp(G.cow.x, CY - 20, 40, { ty: 'k', c: '#ffc83d', v: 7, up: 9, g: .35, l: 70, s: 7 });
    sp(G.cow.x, CY - 20, 30, { ty: 'r', c: ['#ff5a5f', '#3ec1ff', '#ffd23a', '#7bf06a', '#f45bb5'], v: 6, up: 7, g: .2, l: 80, s: 7 });
    pop(G.cow.x, CY - 90, '+' + fmt(pay), '#ffe36a', 0, 26);
    G.sched.push({ d: 75, fn: () => done('cash', pay) });
}

function done(kind, pay) {
    let t, p;
    if (kind === 'lose') { t = 'Коровку сбили!'; p = 'Ставка ' + fmt(G.bet) + ' GRAM потеряна'; }
    else if (kind === 'finish') { t = 'Финиш! Дошла!'; p = 'x' + fx_(XS[G.k]) + ' → +' + fmt(pay) + ' GRAM'; }
    else { t = 'Молоко продано!'; p = 'Забрано x' + fx_(XS[G.k]) + ' → +' + fmt(pay) + ' GRAM'; }
    G.phase = 'over';
    const mt = $('cowMt'), mp = $('cowMp');
    if (mt) mt.textContent = t; if (mp) mp.textContent = p;
    $('cowMsg')?.style.setProperty('display', 'flex');
    const bal = $('cowBal'); if (bal) bal.textContent = fmt(balance);
}

function clearLane(l) {
    for (const c of l.cars) {
        const vy = l.dir * c.v, hl = c.len / 2 + 36;
        let a, b;
        if (vy > 0) { a = (CY - hl - c.y) / vy; b = (CY + hl - c.y) / vy; }
        else { a = (CY + hl - c.y) / vy; b = (CY - hl - c.y) / vy; }
        if (b > -4 && a < 46) return false;
    }
    return true;
}
function pick(l) { let b = null, bd = 1e9; for (const c of l.cars) { const d = l.dir * (CY - c.y); if (d > 0 && d < bd) { bd = d; b = c; } } return b; }

function beginHop() {
    G.phase = 'hop'; G.hop = 0;
    const l = G.L[G.k + 1], ent = l.dir > 0 ? -90 : H + 90, dist = Math.abs(CY - ent);
    let c = pick(l); G.hitCar = null;
    if (G.fail) {
        if (!c) { c = newCar(l, ent, 2); l.cars.push(c); }
        c.v = Math.abs(CY - c.y) / 16; c.tv = l.v; c.hit = 1; G.hitCar = c;
    } else if (c) {
        const D = Math.abs(CY - c.y);
        if (D / c.v > 52) c.v = D / 44;
        c.tv = l.v; c.near = 1;
    } else {
        const v = Math.max(22, dist / 34), dl = Math.max(0, 40 - dist / v);
        G.sched.push({ d: dl, fn: () => { const n = newCar(l, ent, 2); n.v = v; n.tv = l.v; n.near = 1; l.cars.push(n); } });
    }
}

function doHit() {
    const cw = G.cow, l = G.L[G.k + 1];
    G.phase = 'hit'; G.hitDone = true;
    if (G.hitCar) G.hitCar.dec = 1;
    cw.face = 'hit'; cw.vx = 5; cw.vy = l.dir * 22; cw.vr = .5 * l.dir;
    pop(cw.x + 30, CY - 40, 'БАМ!', '#e0283a', 1, 24);
    sp(cw.x, CY - 10, 16, { ty: 's', c: '#ffd23a', v: 8, l: 50, s: 9, g: .05 });
    sp(cw.x, CY + 10, 14, { c: '#fff4cf', v: 5, l: 40, s: 9, grow: 1 });
    G.shake = 28; G.flash = .7; hap('heavy');
    G.sched.push({ d: 65, fn: () => done('lose', 0) });
}
async function land() {
    const cw = G.cow; G.k++; cw.x = lx(G.k); cw.h = 0; cw.sx = 1.25; cw.sy = .75;
    sp(cw.x, CY + 22, 10, { c: '#f4f0d8', v: 3, l: 28, s: 8, grow: 1 }); hap();
    pop(cw.x, CY - 70, 'x' + fx_(XS[G.k]), '#fff', 0, 20);
    if (G.k === N) {
        const res = await apiCall('/api/cow/cash', { bet: G.bet, step: N, is_demo: isDemoMode });
        if (res && res.error) {
            showToast(res.error, false);
            if (/активн|начните|No active/i.test(res.error)) { G.phase = 'over'; done('lose', 0); }
            else { G.phase = 'ready'; ui(); }
            return;
        }
        updateBalance(res.new_balance); balance = res.new_balance;
        const pay = res.payout;
        cw.face = 'happy'; G.phase = 'cash';
        sp(cw.x, CY - 40, 90, { ty: 'r', c: ['#ff5a5f', '#3ec1ff', '#ffd23a', '#7bf06a', '#f45bb5'], v: 9, up: 8, g: .22, l: 110, s: 8 });
        sp(cw.x, CY - 20, 30, { ty: 'k', c: '#ffc83d', v: 7, up: 9, g: .35, l: 70, s: 7 });
        ui(); G.sched.push({ d: 90, fn: () => done('finish', pay) });
    } else { G.phase = 'ready'; ui(); }
}

function stepCow(d) {
    const cw = G.cow;
    for (const s of G.sched) s.d -= d;
    const due = G.sched.filter(s => s.d <= 0);
    G.sched = G.sched.filter(s => s.d > 0);
    due.forEach(s => s.fn());

    if (G.phase === 'wait') {
        G.wait += d; cw.sw = .2; cw.ph = G.t / 5;
        const l = G.L[G.k + 1];
        if (clearLane(l) || G.wait > 150) {
            if (!clearLane(l)) l.cars = l.cars.filter(c => Math.abs(c.y - CY) > 260);
            beginHop();
        }
    } else if (G.phase === 'hop') {
        G.hop += d;
        const p = Math.min(1, G.hop / HOPF), e = p * p * (3 - 2 * p);
        const startX = lx(G.k), endX = lx(G.k + 1);
        cw.x = startX + (endX - startX) * e;
        cw.h = 28 * Math.sin(Math.PI * p);
        cw.sw = 1.1 * Math.sin(Math.PI * p); cw.ph = 0; cw.face = 'hop';
        cw.sx = 1 - .1 * Math.sin(Math.PI * p); cw.sy = 1 + .12 * Math.sin(Math.PI * p);
        if (G.fail && !G.hitDone && G.hop >= 15) doHit();
        else if (!G.fail && p >= 1) { cw.face = 'idle'; land(); }
    } else if (G.phase === 'hit') {
        cw.x += cw.vx * d; cw.dy += cw.vy * d; cw.rot += cw.vr * d; cw.vy *= .99;
    } else {
        cw.sw = 0; cw.face = G.phase === 'cash' ? 'happy' : 'idle';
        if (G.phase === 'cash' && G.t % 30 < 3) cw.h = 14;
        else if (cw.h > 0 && G.phase !== 'hop') cw.h = Math.max(0, cw.h - 2 * d);
    }
    cw.sx += (1 - cw.sx) * .18 * d; cw.sy += (1 - cw.sy) * .18 * d;
    if (G.phase !== 'hit' && G.phase !== 'over') G.cam += (cw.x - W * .3 - G.cam) * .1 * d;
}

function loop(ts) {
    const d = Math.min(2.5, (ts - last) / 16.67 || 1); last = ts;
    if (!G) { requestAnimationFrame(loop); return; }
    if (W < 50 || H < 120) fit();
    G.t += d; G.shake *= .9; G.flash *= .92; stepCow(d);
    const kA = Math.max(1, Math.floor((G.cam - 200) / PT)), kB = Math.min(N, Math.ceil((G.cam + W + 200) / PT) + 1);
    for (let k = kA; k <= kB; k++) {
        const l = G.L[k];
        if (!l.init) { l.init = true; let y = rnd(-100, 200); while (y < H + 120) { l.cars.push(newCar(l, y)); y += rnd(260, 520); } }
        l.acc += l.v * d;
        if (l.acc >= l.gap) { l.acc = 0; l.gap = rnd(260, 520); l.cars.push(newCar(l, l.dir > 0 ? -90 : H + 90)); }
        for (const c of l.cars) {
            c.y += l.dir * c.v * d;
            if (c.dec) c.v += (c.tv - c.v) * .2 * d;
            if (c.near && Math.abs(c.y - CY) < 12) {
                c.near = 0; c.dec = 1;
                pop(lx(k) + 8, CY - 30, 'БИП!', '#fff', 0, 18);
                G.cow.shk = 12; G.cow.rot = 0;
                sp(lx(k) + 30, CY + 20, 8, { ty: 'l', c: '#fff', v: 2, l: 20, s: 20 });
            }
        }
        l.cars = l.cars.filter(c => c.y > -220 && c.y < H + 220);
    }
    G.cow.shk *= .9;
    for (const p of G.pa) { p.x += p.vx * d; p.y += p.vy * d; p.vy += p.g * d; p.rot += p.vr * d; p.l -= d; } G.pa = G.pa.filter(p => p.l > 0);
    for (const p of G.pops) p.l -= d; G.pops = G.pops.filter(p => p.l > 0);
    drawCow();
    requestAnimationFrame(loop);
}

/* ---------- рисование ---------- */
function rr(x, y, w, h, r, fill, sw) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (sw !== 0) { ctx.strokeStyle = INK; ctx.lineWidth = sw || 3; ctx.stroke(); } }

function fir(x, y, s, deco) {
    ctx.fillStyle = '#0002'; ctx.beginPath(); ctx.ellipse(x + 8, y + 34 * s, 34 * s, 10 * s, 0, 0, 7); ctx.fill(); rr(x - 6 * s, y + 8 * s, 12 * s, 28 * s, 3, '#8a5a30', 3);
    [[0, 28, 50], [-2, 6, 40], [-4, -14, 30]].forEach(([a, b, w], i) => {
        const hy = 34 * s, bx = x, by = y + b * s;
        ctx.fillStyle = ['#2b8a55', '#33a064', '#3bb673'][i]; ctx.strokeStyle = INK; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(bx, by - hy); ctx.lineTo(bx - w * s * .62, by + 8 * s); ctx.lineTo(bx + w * s * .62, by + 8 * s); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(bx, by - hy); ctx.lineTo(bx - w * s * .3, by - hy * .35); ctx.quadraticCurveTo(bx - w * s * .1, by - hy * .5, bx, by - hy * .3); ctx.quadraticCurveTo(bx + w * s * .12, by - hy * .5, bx + w * s * .3, by - hy * .35); ctx.closePath(); ctx.fill();
    });
    if (deco) { [['#ff5a5f', -10, 22], ['#ffd23a', 12, 10], ['#3ec1ff', -6, -2], ['#f45bb5', 8, -16]].forEach(([c, a, b]) => { ctx.fillStyle = c; ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x + a * s, y + b * s, 4 * s, 0, 7); ctx.fill(); ctx.stroke(); }); ctx.fillStyle = '#ffd23a'; ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 4 * s : 9 * s, an = i * Math.PI / 5; ctx.lineTo(x + Math.sin(an) * r, y - 38 * s - Math.cos(an) * r); } ctx.closePath(); ctx.fill(); ctx.stroke(); }
}
function snowman(x, y, s) {
    ctx.fillStyle = '#0002'; ctx.beginPath(); ctx.ellipse(x + 6, y + 14 * s, 30 * s, 8 * s, 0, 0, 7); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 3;
    [[0, 0, 20], [0, -30, 15], [0, -54, 11]].forEach(([a, b, r]) => { ctx.fillStyle = RG(x - r * .3, y + (b - r * .3) * s, 1, r * s * 1.2, ['#fff', '#cfe3f7']); ctx.beginPath(); ctx.arc(x + a * s, y + b * s, r * s, 0, 7); ctx.fill(); ctx.stroke(); });
    ctx.fillStyle = '#2b1b3a'; ctx.fillRect(x - 10 * s, y - 78 * s, 20 * s, 14 * s); ctx.fillRect(x - 14 * s, y - 65 * s, 28 * s, 4 * s);
    ctx.fillStyle = '#ff8a2a'; ctx.beginPath(); ctx.moveTo(x + 1 * s, y - 54 * s); ctx.lineTo(x + 16 * s, y - 51 * s); ctx.lineTo(x + 1 * s, y - 49 * s); ctx.fill(); ctx.stroke();
    ctx.fillStyle = INK; [-4, 4].forEach(a => { ctx.beginPath(); ctx.arc(x + a * s, y - 58 * s, 1.8 * s, 0, 7); ctx.fill(); });
    ctx.strokeStyle = '#e23b4a'; ctx.lineWidth = 5 * s; ctx.beginPath(); ctx.moveTo(x - 12 * s, y - 42 * s); ctx.lineTo(x + 12 * s, y - 42 * s); ctx.stroke();
    ctx.strokeStyle = '#7a4a2a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x - 14 * s, y - 30 * s); ctx.lineTo(x - 34 * s, y - 44 * s); ctx.moveTo(x + 14 * s, y - 30 * s); ctx.lineTo(x + 34 * s, y - 42 * s); ctx.stroke();
}
function tree(x, y, s) {
    if (TM === 'winter') return fir(x, y, s, (x | 0) % 3 === 0);
    ctx.fillStyle = '#0003'; ctx.beginPath(); ctx.ellipse(x + 8, y + 30 * s, 36 * s, 12 * s, 0, 0, 7); ctx.fill(); rr(x - 6 * s, y - 4 * s, 12 * s, 36 * s, 3, '#9a6234', 3);
    [[0, -26, 34], [-20, -8, 26], [20, -8, 26]].forEach(([a, b, r], i) => { ctx.fillStyle = ['#3fb34a', '#4cc455', '#3fb34a'][i]; ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x + a * s, y + b * s, r * s, 0, 7); ctx.fill(); ctx.stroke(); });
    ctx.fillStyle = '#ffffff30'; ctx.beginPath(); ctx.arc(x - 8 * s, y - 36 * s, 13 * s, 0, 7); ctx.fill();
}
function flower(x, y, c) { if (TM === 'winter') { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(x, y, 6, 2.6, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#b9d6f2'; ctx.beginPath(); ctx.ellipse(x + 1, y + 2, 5, 1.4, 0, 0, 7); ctx.fill(); return; } ctx.fillStyle = c; for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(x + Math.cos(i * 1.257) * 3.2, y + Math.sin(i * 1.257) * 3.2, 2.2, 0, 7); ctx.fill(); } ctx.fillStyle = '#ffd23a'; ctx.beginPath(); ctx.arc(x, y, 1.8, 0, 7); ctx.fill(); }
function bush(x, y, s) { ctx.fillStyle = '#0003'; ctx.beginPath(); ctx.ellipse(x + 4, y + 12 * s, 22 * s, 7 * s, 0, 0, 7); ctx.fill(); [[-10, 0, 12], [10, 0, 12], [0, -8, 13]].forEach(([a, b, r], i) => { ctx.fillStyle = i == 2 ? '#52c95a' : '#3fb34a'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(x + a * s, y + b * s, r * s, 0, 7); ctx.fill(); ctx.stroke(); }); if (TM === 'winter') { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(x, y - 14 * s, 17 * s, 6 * s, 0, 0, 7); ctx.fill(); } }
function barn(x, y) {
    ctx.fillStyle = '#0003'; ctx.beginPath(); ctx.ellipse(x + 10, y + 16, 70, 12, 0, 0, 7); ctx.fill(); rr(x - 55, y - 70, 110, 84, 4, '#e23b4a', 3.5); ctx.fillStyle = '#ffffff25'; ctx.fillRect(x - 52, y - 67, 12, 78);
    ctx.fillStyle = '#8a93a8'; ctx.strokeStyle = INK; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.moveTo(x - 64, y - 66); ctx.lineTo(x, y - 112); ctx.lineTo(x + 64, y - 66); ctx.closePath(); ctx.fill(); ctx.stroke();
    if (TM === 'winter') { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(x - 64, y - 66); ctx.lineTo(x, y - 112); ctx.lineTo(x + 64, y - 66); ctx.lineTo(x + 52, y - 67); ctx.lineTo(x, y - 100); ctx.lineTo(x - 52, y - 67); ctx.closePath(); ctx.fill(); ctx.stroke(); }
    rr(x - 22, y - 40, 44, 54, 3, '#f4eee0', 3); ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x - 22, y - 40); ctx.lineTo(x + 22, y + 14); ctx.moveTo(x + 22, y - 40); ctx.lineTo(x - 22, y + 14); ctx.stroke();
    ctx.fillStyle = '#ffe36a'; ctx.beginPath(); ctx.arc(x, y - 76, 8, 0, 7); ctx.fill(); ctx.stroke();
}
function sign(x, y, txt, w) { rr(x - 3, y, 6, 50, 2, '#9a6234', 3); rr(x - w / 2, y - 34, w, 34, 8, '#ffd23a', 3.5); ctx.fillStyle = INK; ctx.font = '900 17px "Trebuchet MS",system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(txt, x, y - 16); }

function pad(k, t) {
    const x = k * PT, y = CY + 20;
    const cur = k === G.k, nxt = k === G.k + 1, passed = k <= G.k && k > 0, fin = k === N;
    const pu = nxt && G.phase === 'ready' ? 1 + .06 * Math.sin(t / 8) : 1;
    ctx.save(); ctx.translate(x, y); ctx.scale(pu, pu);
    ctx.fillStyle = '#0003'; ctx.beginPath(); ctx.ellipse(3, 6, 31, 19, 0, 0, 7); ctx.fill();
    if (passed || k === 0) { ctx.shadowColor = '#ffc83d'; ctx.shadowBlur = cur ? 20 : 0; }
    ctx.fillStyle = k === 0 ? '#9be07a' : passed ? LG(0, -18, 0, 18, ['#fff0a0', '#ffc42e']) : fin ? LG(0, -18, 0, 18, ['#ffe36a', '#e8a010']) : LG(0, -18, 0, 18, ['#9aa0b4', '#5c6178']);
    ctx.strokeStyle = INK; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.ellipse(0, 0, 30, 18, 0, 0, 7); ctx.fill(); ctx.stroke(); ctx.shadowBlur = 0;
    ctx.strokeStyle = '#ffffff55'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(0, 0, 24, 13, 0, 0, 7); ctx.stroke();
    if (k > 0) { ctx.font = '900 ' + (fin ? 13 : 12) + 'px "Trebuchet MS",system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; const s = fin ? 'ФИНИШ' : 'x' + fx_(XS[k]); ctx.lineWidth = 3.5; ctx.strokeStyle = passed || fin ? '#7a4a00' : INK; ctx.strokeText(s, 0, 1); ctx.fillStyle = '#fff'; ctx.fillText(s, 0, 1); }
    ctx.restore();
}

function car(c, t) {
    const hl = c.len / 2, hw = c.w / 2, L = c.len;
    ctx.fillStyle = LG(0, -hl, 0, -hl - 95, ['#fff6b455', '#fff6b400']); ctx.beginPath(); ctx.moveTo(-hw + 6, -hl); ctx.lineTo(-hw - 14, -hl - 95); ctx.lineTo(hw + 14, -hl - 95); ctx.lineTo(hw - 6, -hl); ctx.fill();
    ctx.fillStyle = '#0003'; ctx.beginPath(); ctx.roundRect(-hw + 7, -hl + 9, c.w, L, 12); ctx.fill();
    ctx.fillStyle = '#1c1624'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
    (L > 100 ? [-hl + 18, 0, hl - 18] : [-hl + 16, hl - 16]).forEach(y => [-hw - 3, hw - 4].forEach(x => { ctx.beginPath(); ctx.roundRect(x, y - 9, 7, 18, 3); ctx.fill(); ctx.stroke(); }));
    const body = (x, y, w, h, r, col) => { rr(x, y, w, h, r, col, 3); ctx.fillStyle = LG(x, 0, x + w, 0, ['#ffffff66', '#ffffff00', '#00000040']); ctx.fill(); };
    const glass = (pts) => { ctx.fillStyle = LG(0, pts[0][1], 0, pts[2][1], ['#a8e0ff', '#2a4466']); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath(); ctx.fill(); ctx.stroke(); };
    if (c.ty === 'truck') {
        body(-hw - 1, -hl + 48, c.w + 2, L - 48, 6, '#f4f0e6'); ctx.fillStyle = c.col; for (let y = -hl + 60; y < hl - 8; y += 26) ctx.fillRect(-hw, y, c.w, 5);
        body(-hw, -hl, c.w, 46, 12, c.col); glass([[-hw + 5, -hl + 22], [hw - 5, -hl + 22], [hw - 8, -hl + 8], [-hw + 8, -hl + 8]]);
    } else if (c.ty === 'bus') {
        body(-hw, -hl, c.w, L, 12, c.col); glass([[-hw + 5, -hl + 26], [hw - 5, -hl + 26], [hw - 8, -hl + 8], [-hw + 8, -hl + 8]]);
        rr(-hw + 6, -hl + 34, c.w - 12, L - 46, 6, '#ffffff55', 2); ctx.fillStyle = '#ffffff90'; [0, 1, 2].forEach(i => ctx.fillRect(-8, -hl + 46 + i * 34, 16, 12));
    } else {
        body(-hw, -hl, c.w, L, 14, c.col); const cy = -hl * .25, ch = L * .36;
        rr(-hw + 5, cy, c.w - 10, ch, 8, '#ffffff40', 2.5);
        glass([[-hw + 6, cy], [hw - 6, cy], [hw - 9, cy - 15], [-hw + 9, cy - 15]]);
        glass([[-hw + 6, cy + ch], [hw - 6, cy + ch], [hw - 9, cy + ch + 11], [-hw + 9, cy + ch + 11]]);
        if (c.ty === 'sport') { ctx.fillStyle = '#fff'; ctx.fillRect(-6, -hl + 4, 4, L - 8); ctx.fillRect(2, -hl + 4, 4, L - 8); }
        if (c.ty === 'taxi') { rr(-9, cy + ch * .35, 18, 9, 3, '#fff', 2.5); ctx.fillStyle = INK; ctx.fillRect(-5, cy + ch * .35 + 3, 10, 3); }
        if (c.ty === 'police') { ctx.fillStyle = '#2a6cff'; ctx.fillRect(-hw + 1, cy + ch + 14, c.w - 2, 10); ctx.fillRect(-hw + 1, -hl + 8, c.w - 2, 8); const fl = Math.sin(t / 3) > 0; rr(-13, cy + ch * .3, 12, 8, 3, fl ? '#ff3b3b' : '#7a1a1a', 2); rr(1, cy + ch * .3, 12, 8, 3, fl ? '#1a2a7a' : '#3a8bff', 2); }
    }
    if (TM === 'winter') { ctx.fillStyle = '#ffffffd0'; ctx.beginPath(); if (c.ty === 'truck') ctx.roundRect(-hw + 3, -hl + 54, c.w - 6, L - 64, 6); else if (c.ty === 'bus') ctx.roundRect(-hw + 5, -hl + 34, c.w - 10, L - 48, 6); else ctx.roundRect(-hw + 7, -hl * .25 + 2, c.w - 14, L * .36 - 4, 6); ctx.fill(); }
    ctx.fillStyle = '#fff7c0'; [-hw + 8, hw - 8].forEach(x => { ctx.beginPath(); ctx.ellipse(x, -hl + 4, 5, 3.2, 0, 0, 7); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 1.5; ctx.stroke(); });
    ctx.fillStyle = '#ff3b3b'; [-hw + 4, hw - 13].forEach(x => ctx.fillRect(x, hl - 6, 9, 4));
}

function cow(x, y, o, t) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(o.rot); ctx.scale(S * o.sx, S * o.sy); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    const sw = o.sw;
    const leg = (lx_, ph, far) => { ctx.save(); ctx.translate(lx_, -20); ctx.rotate(Math.sin(ph) * sw); ctx.fillStyle = far ? '#d9d0e6' : '#fff'; ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.beginPath(); ctx.roundRect(-5, 0, 10, 19, 4); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#3a2a46'; ctx.beginPath(); ctx.roundRect(-5.5, 15, 11, 6, 3); ctx.fill(); ctx.stroke(); ctx.restore(); };
    leg(-22, o.ph + Math.PI, 1); leg(24, o.ph, 1);

    const tw = Math.sin(t / 9) * 5 + (o.shk || 0) * Math.sin(t);
    ctx.strokeStyle = INK; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.moveTo(-33, -42); ctx.quadraticCurveTo(-48, -40 + tw, -46, -24 + tw); ctx.stroke();
    ctx.fillStyle = INK; ctx.beginPath(); ctx.ellipse(-46, -21 + tw, 5, 7, .2, 0, 7); ctx.fill();

    const bp = () => { ctx.beginPath(); ctx.ellipse(0, -34, 36, 23 + Math.sin(t / 20), 0, 0, 7); };
    bp(); ctx.fillStyle = LG(0, -58, 0, -12, ['#fff', '#f3eef8', '#d4cae4']); ctx.fill();
    ctx.save(); ctx.clip();
    ctx.fillStyle = INK;
    [[-15, -46, 12, 8, .3], [11, -22, 10, 8, -.4], [-28, -30, 7, 10, 0], [22, -50, 7, 5, .5]].forEach(([a, b, rx, ry, r]) => { ctx.beginPath(); ctx.ellipse(a, b, rx, ry, r, 0, 7); ctx.fill(); });
    ctx.fillStyle = '#ffffff70'; ctx.beginPath(); ctx.ellipse(-4, -52, 22, 4.5, 0, 0, 7); ctx.fill();
    ctx.restore();
    bp(); ctx.strokeStyle = INK; ctx.lineWidth = 3.5; ctx.stroke();
    ctx.fillStyle = '#ffb3c6'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.ellipse(-8, -13, 8, 5.5, 0, 0, 7); ctx.fill(); ctx.stroke();

    leg(-20, o.ph, 0); leg(26, o.ph + Math.PI, 0);

    const hb = Math.sin(t / 14) * 1.2 + (o.face === 'hit' ? -3 : 0);
    ctx.save(); ctx.translate(0, hb);
    ctx.strokeStyle = '#e23b4a'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(24, -52); ctx.quadraticCurveTo(31, -42, 27, -30); ctx.stroke();
    ctx.fillStyle = '#ffc83d'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(28 + Math.sin(t / 6) * 1.5, -26, 5.5, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff3c8'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5; (TM === 'winter' ? [] : [[34, -66, .2], [46, -67, -.2]]).forEach(([a, b, r]) => { ctx.beginPath(); ctx.ellipse(a, b, 3.2, 7, r, 0, 7); ctx.fill(); ctx.stroke(); });
    ctx.fillStyle = '#e8e0f2'; ctx.beginPath(); ctx.ellipse(53, -62, 7, 4, -.6, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = LG(0, -68, 0, -32, ['#fff', '#e6def0']); ctx.beginPath(); ctx.arc(40, -50, 17.5, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(25, -56 + (o.shk ? Math.sin(t) * 2 : 0), 10, 5.5, -.5 + Math.sin(t / 12) * .08, 0, 7); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#ffb3c6'; ctx.beginPath(); ctx.ellipse(25, -56, 6, 2.8, -.5, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffb3c6'; ctx.strokeStyle = INK; ctx.lineWidth = 2.8; ctx.beginPath(); ctx.ellipse(52, -41, 12.5, 10, 0, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = INK; [[49, -43], [56, -43]].forEach(([a, b]) => { ctx.beginPath(); ctx.ellipse(a, b, 1.6, 2.2, 0, 0, 7); ctx.fill(); });
    ctx.fillStyle = '#ff9ab0aa'; ctx.beginPath(); ctx.ellipse(36, -43, 5, 3.2, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
    if (o.face === 'hop' || o.face === 'hit') { ctx.fillStyle = '#7a1530'; ctx.beginPath(); ctx.ellipse(53, -36, 5, 4.5, 0, 0, 7); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#ff7a96'; ctx.beginPath(); ctx.ellipse(53, -34, 3, 2, 0, 0, 7); ctx.fill(); }
    else { ctx.beginPath(); ctx.arc(53, -38, 5, .25, Math.PI - .25); ctx.stroke(); }
    const bl = (t % 200) < 7;
    if (o.face === 'hit') { ctx.lineWidth = 2.8; ctx.beginPath(); ctx.moveTo(40, -58); ctx.lineTo(49, -50); ctx.moveTo(49, -58); ctx.lineTo(40, -50); ctx.stroke(); }
    else if (o.face === 'happy') { ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(45, -53, 5, Math.PI, 0); ctx.stroke(); }
    else if (bl) { ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(40, -54); ctx.lineTo(50, -54); ctx.stroke(); }
    else { ctx.fillStyle = '#fff'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.ellipse(45, -54, 6, o.face === 'hop' ? 8 : 6.5, 0, 0, 7); ctx.fill(); ctx.stroke(); ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(46.5, -54, 3.2, 0, 7); ctx.fill(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(47.5, -55.5, 1.2, 0, 7); ctx.fill(); }
    if (TM === 'winter') { const w2 = Math.sin(t / 10) * 3; ctx.fillStyle = '#e23b4a'; ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(25, -61); ctx.quadraticCurveTo(26, -86, 14 + w2, -87 + w2 * .5); ctx.quadraticCurveTo(42, -84, 56, -62); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#ffffff40'; ctx.beginPath(); ctx.ellipse(36, -74, 3, 8, .5, 0, 7); ctx.fill(); ctx.fillStyle = '#fff'; ctx.strokeStyle = INK; ctx.beginPath(); ctx.ellipse(40, -61, 18, 6, -.08, 0, 7); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.arc(14 + w2, -87 + w2 * .5, 6.5, 0, 7); ctx.fill(); ctx.stroke(); }
    else { ctx.strokeStyle = '#7a4a2a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(38, -66); ctx.quadraticCurveTo(40, -74, 45, -69); ctx.stroke(); }
    ctx.restore(); ctx.restore();
}

function drawCow() {
    if (!ctx || W < 50 || H < 50 || !G) return;
    const cam = G.cam, t = G.t, cw = G.cow, gy = CY + cw.dy;
    const WIN = TM === 'winter', NI = TM === 'night';
    const GC = WIN ? '#eaf4ff' : NI ? '#1d5a47' : '#74d457';
    const RC = WIN ? '#586277' : NI ? '#363b4d' : '#4d5262';
    const GP = WIN ? PS : PG;
    ctx.save();
    if (G.shake > .5) ctx.translate(rnd(-1, 1) * G.shake * .4, rnd(-1, 1) * G.shake * .4);
    ctx.save(); ctx.translate(-cam, 0);

    ctx.fillStyle = GC; ctx.fillRect(cam - 10, -10, W + 20, H + 20);
    ctx.fillStyle = GP; ctx.fillRect(cam - 10, -10, W + 20, H + 20);

    const k0 = Math.max(0, Math.floor((cam - 120) / PT));
    const k1 = Math.min(N, Math.ceil((cam + W + 40) / PT));

    if (cam < 0) {
        for (let i = 0; i < 22; i++) { const x = -520 + hh(i, 1) * 480, y = hh(i, 2) * H; flower(x, y, ['#fff', '#ff8ab0', '#ffe36a', '#b99aff'][i % 4]); }
        ctx.strokeStyle = INK; ctx.lineWidth = 3;
        [H * .05, H * .95].forEach(y => { ctx.fillStyle = '#c98a4a'; for (let x = -420; x < -50; x += 46) { rr(x, y - 20, 8, 34, 2, '#c98a4a', 2.5); } rr(-424, y - 12, 380, 7, 2, '#d9a05c', 2.5); rr(-424, y + 2, 380, 7, 2, '#d9a05c', 2.5); });
        tree(-170, H * .16, 1.1); tree(-40, H * .9, 1); tree(-230, H * .86, 1.2); tree(-95, H * .12, .9);
        barn(-120, CY - 20); bush(-165, CY + 70, 1); sign(-105, CY + 125, 'СТАРТ', 88);
        if (TM === 'winter') snowman(-48, CY + 98, 1);
    }

    if (k1 >= N - 1) {
        for (let i = 0; i < 22; i++) { const x = N * PT + 60 + hh(i, 5) * 420, y = hh(i, 6) * H; flower(x, y, ['#fff', '#ff8ab0', '#ffe36a', '#b99aff'][i % 4]); }
        const fx = N * PT + 32;
        for (let y = 0; y < H; y += 16) for (let j = 0; j < 2; j++) { ctx.fillStyle = ((y / 16 + j) % 2) ? '#fff' : INK; ctx.fillRect(fx + j * 8, y, 8, 16); }
        tree(fx + 140, H * .15, 1.1); tree(fx + 100, H * .88, 1); tree(fx + 250, H * .5, 1.2);
        sign(fx + 110, CY + 30, 'ФИНИШ', 96);
        if (TM === 'winter') snowman(fx + 175, CY + 112, 1);
        [['#ff5a5f', -40], ['#3ec1ff', -16], ['#ffd23a', 10]].forEach(([c, o], i) => {
            const bx = fx + 190 + o * 2, by = CY - 90 - i * 6 + Math.sin(t / 20 + i) * 4;
            ctx.strokeStyle = '#fffc'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(bx, by + 22); ctx.lineTo(fx + 190, CY - 10); ctx.stroke();
            ctx.fillStyle = c; ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(bx, by, 15, 19, 0, 0, 7); ctx.fill(); ctx.stroke();
            ctx.fillStyle = '#ffffff55'; ctx.beginPath(); ctx.ellipse(bx - 5, by - 7, 4, 7, 0, 0, 7); ctx.fill();
        });
    }

    for (let k = k0; k <= Math.min(N, k1 + 1); k++) {
        if (k >= 1) {
            const l = G.L[k], x = k * PT - LW / 2;
            ctx.fillStyle = RC; ctx.fillRect(x, -5, LW, H + 10);
            ctx.fillStyle = PA; ctx.fillRect(x, -5, LW, H + 10);
            if (WIN) { ctx.globalAlpha = .4; ctx.fillStyle = PS; ctx.fillRect(x, -5, LW, H + 10); ctx.globalAlpha = 1; }
            ctx.fillStyle = LG(x, 0, x + LW, 0, ['#00000035', '#0000', '#0000', '#00000035']); ctx.fillRect(x, -5, LW, H + 10);
            ctx.fillStyle = '#ffd23a'; ctx.fillRect(x + 4, -5, 3, H + 10); ctx.fillRect(x + LW - 7, -5, 3, H + 10);
            ctx.fillStyle = '#ffffffaa';
            for (let y = -20; y < H; y += 50) ctx.fillRect(x + LW / 2 - 2, y, 4, 26);
            ctx.save(); ctx.translate(lx(k), 0);
            for (const c of l.cars) {
                ctx.save(); ctx.translate(0, c.y);
                if (c.v > 12) {
                    ctx.strokeStyle = '#ffffffb0'; ctx.lineWidth = 3; ctx.lineCap = 'round';
                    [-14, 0, 14].forEach((o, i) => { ctx.beginPath(); ctx.moveTo(o, -l.dir * (c.len / 2 + 8 + i * 6)); ctx.lineTo(o, -l.dir * (c.len / 2 + 55 + i * 10)); ctx.stroke(); });
                }
                if (l.dir > 0) ctx.rotate(Math.PI);
                car(c, t);
                ctx.restore();
            }
            ctx.restore();
        }
        if (k < N) {
            const mxk = k * PT + LW / 2 + MW / 2;
            const mxl = mxk - MW / 2;
            ctx.fillStyle = GC; ctx.fillRect(mxl, -5, MW, H + 10);
            ctx.fillStyle = GP; ctx.fillRect(mxl, -5, MW, H + 10);
            for (let y = 0; y < H; y += 24) { ctx.fillStyle = (y / 24) % 2 ? '#e8e4da' : '#e04a4a'; ctx.fillRect(mxl, y, 6, 24); ctx.fillRect(mxl + MW - 6, y, 6, 24); }
            ctx.fillStyle = INK; ctx.fillRect(mxl - 1.5, -5, 2.5, H + 10); ctx.fillRect(mxl + MW - 1, -5, 2.5, H + 10);
            for (let i = 0; i < 4; i++) {
                const y = hh(k, i) * H; if (Math.abs(y - CY) < 85) continue;
                const xx = mxk - 14 + hh(k, i + 9) * 28;
                i % 2 ? bush(xx, y, .8) : flower(xx, y, ['#fff', '#ff8ab0', '#ffe36a'][i % 3]);
            }
            if (WIN) { ctx.fillStyle = '#fff'; for (let y = -10; y < H; y += 34) [mxl + 1, mxl + MW - 1].forEach(xx => { ctx.beginPath(); ctx.ellipse(xx, y + hh(k, y) * 10, 7, 5, 0, 0, 7); ctx.fill(); }); }
        }
        pad(k, t);
    }

    ctx.fillStyle = '#0000002e'; ctx.beginPath(); ctx.ellipse(cw.x + 4, gy + 4, 36 * (1 - Math.min(.5, cw.h / 90)), 9, 0, 0, 7); ctx.fill();
    cow(cw.x, gy - cw.h, cw, t);

    if (NI) {
        ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = '#5b6ba8'; ctx.fillRect(cam - 10, -10, W + 20, H + 20);
        ctx.globalCompositeOperation = 'lighter';
        for (let k = k0; k <= Math.min(N, k1 + 1); k++) {
            const x = k * PT;
            [CY - 130, CY + 135].forEach(ly => { ctx.fillStyle = RG(x, ly, 0, 135, ['#ffd48aaa', '#ffd48a33', '#ffd48a00']); ctx.fillRect(x - 135, ly - 135, 270, 270); });
            if (k >= 1) {
                const l = G.L[k]; ctx.save(); ctx.translate(lx(k), 0);
                for (const c of l.cars) {
                    ctx.save(); ctx.translate(0, c.y); if (l.dir > 0) ctx.rotate(Math.PI);
                    const hl = c.len / 2, hw = c.w / 2;
                    ctx.fillStyle = LG(0, -hl, 0, -hl - 170, ['#fff2a8aa', '#fff2a800']); ctx.beginPath(); ctx.moveTo(-hw + 6, -hl); ctx.lineTo(-hw - 30, -hl - 170); ctx.lineTo(hw + 30, -hl - 170); ctx.lineTo(hw - 6, -hl); ctx.fill();
                    [-1, 1].forEach(q => { ctx.fillStyle = RG(q * (hw - 8), -hl + 3, 0, 16, ['#fffbd0', '#fff2a000']); ctx.fillRect(q * (hw - 8) - 16, -hl - 13, 32, 32); ctx.fillStyle = RG(q * (hw - 8), hl - 4, 0, 14, ['#ff4030aa', '#ff403000']); ctx.fillRect(q * (hw - 8) - 14, hl - 18, 28, 28); });
                    ctx.restore();
                }
                ctx.restore();
            }
        }
        ctx.fillStyle = RG(cw.x, gy - 30, 0, 95, ['#ffe6a077', '#ffe6a000']); ctx.fillRect(cw.x - 95, gy - 125, 190, 190);
        ctx.globalCompositeOperation = 'source-over';
    }

    for (const p of G.pa) { const a = Math.max(0, p.l / p.m); ctx.save(); ctx.translate(p.x, p.y); ctx.globalAlpha = Math.min(1, a * 1.6); if (p.ty === 'c') { ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(0, 0, p.s * (p.grow ? 2 - a : .5 + a * .5), 0, 7); ctx.fill(); } else if (p.ty === 's') { ctx.rotate(p.rot); ctx.fillStyle = p.c; ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? p.s * .45 : p.s, an = i * Math.PI / 5; ctx.lineTo(Math.sin(an) * r, -Math.cos(an) * r); } ctx.closePath(); ctx.fill(); ctx.stroke(); } else if (p.ty === 'r') { ctx.rotate(p.rot); ctx.fillStyle = p.c; ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); } else if (p.ty === 'k') { ctx.fillStyle = '#ffc83d'; ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(0, 0, p.s * Math.abs(Math.cos(p.rot)), p.s, 0, 0, 7); ctx.fill(); ctx.stroke(); } else { ctx.strokeStyle = p.c; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, p.s); ctx.stroke(); } ctx.restore(); }
    for (const p of G.pops) { const a = p.l / p.m, s = Math.min(1, (1 - a) * 6 + .2) * (1 + .1 * Math.sin((1 - a) * 18)); ctx.save(); ctx.translate(p.x, p.y - (1 - a) * 20); ctx.scale(s, s); ctx.rotate(p.burst ? -.12 : 0); ctx.globalAlpha = Math.min(1, a * 3); if (p.burst) { ctx.fillStyle = '#ffd23a'; ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.beginPath(); for (let i = 0; i < 20; i++) { const r = i % 2 ? 32 : 50, an = i * Math.PI / 10; ctx.lineTo(Math.cos(an) * r, Math.sin(an) * r); } ctx.closePath(); ctx.fill(); ctx.stroke(); } ctx.font = '900 ' + (p.sz || 22) + 'px "Trebuchet MS",system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = 5; ctx.strokeStyle = INK; ctx.strokeText(p.txt, 0, 0); ctx.fillStyle = p.col; ctx.fillText(p.txt, 0, 0); ctx.restore(); }
    ctx.restore();

    if (!NI) { ctx.fillStyle = WIN ? 'rgba(120,150,200,.1)' : 'rgba(20,40,70,.07)'; for (const c of cloudsS) { const x = ((c.x + t * c.s * 16.67) % 1.4 - .2) * W; ctx.beginPath(); ctx.ellipse(x, c.y * H, c.rx, c.ry, 0, 0, 7); ctx.fill(); } }
    ctx.fillStyle = RG(W * .15, H * .05, 0, H * .9, ['#ffffe033', '#ffffe000']); ctx.fillRect(0, 0, W, H);
    if (NI) { ctx.globalCompositeOperation = 'lighter'; for (const f of FF) { const x = ((f.x * W + Math.sin(t / 50 + f.ph) * 30 + t * f.sp) % W + W) % W, y = f.y * H * .9 + Math.cos(t / 60 + f.ph) * 20, a = .35 + .65 * Math.abs(Math.sin(t / 14 + f.ph)); ctx.fillStyle = 'rgba(255,240,140,' + a * .25 + ')'; ctx.beginPath(); ctx.arc(x, y, 7, 0, 7); ctx.fill(); ctx.fillStyle = 'rgba(255,250,190,' + a + ')'; ctx.beginPath(); ctx.arc(x, y, 1.8, 0, 7); ctx.fill(); } ctx.globalCompositeOperation = 'source-over'; }
    if (WIN) { ctx.fillStyle = 'rgba(170,205,255,.1)'; ctx.fillRect(0, 0, W, H); for (const f of SN) { const x = ((f.x * W + Math.sin(t / 40 + f.ph) * 14 + t * .4 * f.sp) % W + W) % W, y = (f.y * H + t * f.sp * 1.2) % H; ctx.fillStyle = 'rgba(255,255,255,' + (.5 + f.r / 7) + ')'; ctx.beginPath(); ctx.arc(x, y, f.r, 0, 7); ctx.fill(); } }
    if (G.flash > .02) { ctx.fillStyle = 'rgba(255,255,255,' + G.flash * .8 + ')'; ctx.fillRect(-10, -10, W + 20, H + 20); }
    ctx.fillStyle = RG(W / 2, H * .5, H * .4, H * .95, ['#0000', NI ? '#05061eaa' : '#2a104a55']); ctx.fillRect(-10, -10, W + 20, H + 20);
    ctx.restore();
}

function bindCowUI() {
    $('cowM')?.addEventListener('click', () => { bet -= .1; upd(); });
    $('cowP')?.addEventListener('click', () => { bet += .1; upd(); });
    document.querySelectorAll('#cowChips .cow-chip').forEach(b => b.onclick = () => { bet = +b.dataset.v; upd(); });
    $('cowStart')?.addEventListener('click', startCow);
    $('cowFwd')?.addEventListener('click', pressFwd);
    $('cowCash')?.addEventListener('click', pressCash);
    $('cowAgain')?.addEventListener('click', () => {
        $('cowMsg').style.display = 'none';
        const t = G.t; G = mk(bet); G.t = t;
        $('cowPlay')?.classList.add('hide'); $('cowSetup')?.classList.remove('hide'); $('cowHud')?.classList.add('off');
        requestAnimationFrame(() => { fit(); requestAnimationFrame(fit); });
        upd();
    });
}

export function resetCowVisuals() {
    if (!cv) return;
    balance = score; upd(); fit(); bindCowUI(); setTheme(TM);
    if (!G) G = mk(bet);
    requestAnimationFrame(() => { fit(); requestAnimationFrame(() => fit()); });
    requestAnimationFrame(loop);
}
// --- START OF FILE reis.js ---
import { score, isDemoMode, updateBalance, showToast, apiCall, tg } from './core.js';

const $ = id => document.getElementById(id);
const fmt = n => n.toFixed(2);
const rnd = (a, b) => a + Math.random() * (b - a);
const ST = (g, s) => { s.forEach((c, i) => { const a = typeof c == 'string'; g.addColorStop(a ? i / (s.length - 1) : c[0], a ? c : c[1]); }); return g; };
const hap = (t = 'light') => { try { tg?.HapticFeedback?.impactOccurred(t); } catch (e) {} };

let cv, ctx, W = 0, H = 0, WY = 0, G = null, rafId = null, last = 0;
let balance = 10, bet = 0.1, vest = false, running = false;
let ro = null, fitTimer = null;
const dpr = Math.min(2, window.devicePixelRatio || 1);
const PH = 30, VEST_K = 1.5, VMAX = 3;
const MAXX = 1000;
const MAXX_VEST = 10;
const MAX_MULT_SERVER = 200;
const GRAV = 0.030;          // мягче гравитация (было .045)

const LG = (a, b, c, d, s) => ST(ctx.createLinearGradient(a, b, c, d), s);
const RG = (x, y, r0, r1, s) => ST(ctx.createRadialGradient(x, y, r0, x, y, r1), s);

const stars = Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random() * .5, r: rnd(.4, 1.2), p: rnd(0, 6) }));
const clouds = Array.from({ length: 11 }, (_, i) => ({ wx: i * 240 + rnd(0, 120), y: rnd(.08, .6), w: rnd(130, 300), h: rnd(14, 30), par: .06 + (i % 4) * .07, a: rnd(.65, .95) }));

function fit() {
    if (!cv) return;
    const r = cv.getBoundingClientRect();
    if (r.width < 10 || r.height < 10) {
        clearTimeout(fitTimer);
        fitTimer = setTimeout(fit, 80);
        return;
    }
    W = r.width; H = r.height;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    WY = Math.max(120, H * 0.72);
}
window.addEventListener('resize', fit);

function upd() {
    bet = Math.min(VMAX, Math.max(0.1, Math.round(bet * 10) / 10));
    $('reis-bet').textContent = bet.toFixed(1);
    $('reis-vc').textContent = fmt(bet * VEST_K);
    $('reis-start').textContent = 'Взлёт · ' + fmt(bet + (vest ? bet * VEST_K : 0)) + ' GRAM';
    $('reis-bal').textContent = fmt(balance);
    $('reis-vest').classList.toggle('on', vest);
    document.querySelectorAll('#screen-reis .chip').forEach(b => b.classList.toggle('on', +b.dataset.v === bet));
}
window.reisBetStep = function(d) { bet = Math.round((bet + d) * 10) / 10; upd(); };
window.reisSetBet = function(v) { bet = v; upd(); };
window.reisToggleVest = function() { vest = !vest; upd(); };

function mk(b, v) {
    const takeoffX = rnd(185, 235), runAccel = rnd(.02, .035), flightVx = rnd(2.2, 3.0), launchVy = -rnd(1.6, 2.0);
    // Время полёта до сбора первого предмета — короче, чтобы первая платформа была ближе
    const postCollectAirtime = 8 / GRAV;
    const landingX = takeoffX + 70 + flightVx * postCollectAirtime * 0.68;
    return { bet: b, vest: v, win: b, vy: 0, rs: 0, px: 40, py: WY - 14 - PH, takeoffX, runAccel, flightVx, launchVy, items: [], plats: [{ x: 0, w: Math.max(340, takeoffX + 130), start: 1 }, { x: landingX, w: 190 }], nextItem: takeoffX + 260, nextPlat: landingX + 280, fx: [], P: [], R: [], over: false, t: 0, shake: 0, flash: 0, kind: '', phase: 'idle', guaranteedItem: false, firstItemCollected: false, serverResult: null, cost: 0, isDemo: false };
}

function showSetup() {
    $('reis-msg').style.display = 'none';
    $('reis-setup').classList.remove('hide');
    $('reis-hud').style.opacity = '0';
    $('reis-hud').classList.add('off');
}
function showHud() {
    $('reis-hud').style.opacity = '1';
    $('reis-hud').classList.remove('off');
}

export function resetReisVisuals() {
    cv = $('reis-canvas'); if (!cv) return;
    ctx = cv.getContext('2d');
    showSetup();
    balance = score;
    G = mk(bet, vest);
    G.phase = 'idle'; G.over = false;
    upd();
    requestAnimationFrame(() => { fit(); requestAnimationFrame(() => fit()); });
    if (ro) ro.disconnect();
    if (window.ResizeObserver) {
        ro = new ResizeObserver(() => fit());
        ro.observe(cv.parentElement);
    }
    if (!running) { running = true; last = performance.now(); requestAnimationFrame(loop); }
}

window.reisAgain = function() {
    showSetup();
    G = mk(bet, vest);
    G.phase = 'idle'; G.over = false;
    balance = score;
    upd();
    requestAnimationFrame(() => { fit(); requestAnimationFrame(() => fit()); });
};

window.reisStart = async function() {
    if (!G || G.phase !== 'idle' || G.over) return;
    const demoNow = localStorage.getItem(`gram_is_demo_${(window.__arcadeUserId || '83408')}`) === 'true';
    const isDemo = (typeof isDemoMode === 'boolean') ? isDemoMode : demoNow;
    const cost = bet + (vest ? bet * VEST_K : 0);
    if (cost > balance + 1e-9) { showToast('Недостаточно средств', false); return; }

    const betRes = await apiCall('/api/reis/bet', { bet: cost, is_demo: isDemo });
    if (!betRes || betRes.error) {
        showToast(betRes?.error || 'Ошибка ставки', false);
        return;
    }
    updateBalance(betRes.new_balance);
    balance = betRes.new_balance;

    $('reis-setup').classList.add('hide');
    showHud();
    hap('medium');
    G = mk(bet, vest);
    G.phase = 'roll'; G.over = false;
    G.cost = cost;
    G.isDemo = isDemo;
    $('reis-xv').textContent = 'x1.00';
    $('reis-wv').textContent = 'Забрать: ' + fmt(G.win) + ' GRAM';
    upd();
    requestAnimationFrame(() => { fit(); requestAnimationFrame(() => fit()); });
};

const curX = () => G.win / G.bet;
const maxX = () => G.vest ? MAXX_VEST : MAXX;

function burst(x, y, n, c, sp, g, l, s, add = 1, gr = 0) { for (let i = 0; i < n; i++) { const a = rnd(0, 6.283), v = rnd(.25, 1) * sp; G.P.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, l: l * rnd(.6, 1), m: l, c, g, s: rnd(.8, 1) * s, a: add, gr }); } }
const ring = (x, y, c, flat) => G.R.push({ x, y, r: 5, l: 32, m: 32, c, flat });
const fx = (x, y, t, c) => G.fx.push({ x, y, t, c, a: 1 });

function landChance(x) { return Math.max(0.15, 1 - x / 40); }

function pickMult(x) {
    if (x < 5) { const ms = [2, 2, 3, 5]; return ms[Math.floor(Math.random() * ms.length)]; }
    if (x < 15) { const ms = [2, 2, 3]; return ms[Math.floor(Math.random() * ms.length)]; }
    if (x < 30) { const ms = [2, 2, 3]; return ms[Math.floor(Math.random() * ms.length)]; }
    return 2;
}

function gen() {
    if (!G.guaranteedItem && G.phase === 'fly') {
        const dx = 85, frames = dx / G.flightVx;
        const targetY = G.py + G.vy * frames + .5 * GRAV * frames * frames;
        G.items.push({ x: G.px + dx, y: Math.max(25, Math.min(WY - 45, targetY)), r: 34, t: 'gram', v: .1 * G.bet, guaranteed: true });
        G.guaranteedItem = true;
    }
    while (G.nextItem < G.px + W * 1.3) {
        const x = curX();
        const pm = 0.18 / (1 + x / 8);
        const pmine = Math.min(0.5, 0.25 + x / 150);
        const r = Math.random();
        const it = { x: G.nextItem, y: rnd(H * .12, WY * .78), r: 26 };
        if (r < pm) { it.t = 'mult'; it.v = pickMult(x); }
        else if (r < pm + pmine) it.t = 'mine';
        else { it.t = 'gram'; it.v = [0.1, 0.2, 0.3, 0.5][Math.floor(Math.random() * 4)] * G.bet; }
        G.items.push(it); G.nextItem += rnd(80, 140);
    }
    while (G.nextPlat < G.px + W * 1.3) {
        if (Math.random() < 0.75) G.plats.push({ x: G.nextPlat, w: rnd(110, 140) });
        G.nextPlat += rnd(260, 400);
    }
}

async function finish(kind) {
    if (G.over) return;
    G.over = true; G.kind = kind;
    const x = curX(), sx = G.px;
    const mult = Math.max(0, Math.min(MAX_MULT_SERVER, x));
    const landed = (kind === 'land') || (kind === 'sink' && G.vest);

    let res = { win_amount: 0, new_balance: balance, error: null };
    res = await apiCall('/api/reis/play', { bet: G.bet, is_demo: G.isDemo, landed: landed, collected_multiplier: mult }) || res;

    let payout = 0;
    if (res && !res.error) {
        payout = res.win_amount || 0;
        updateBalance(res.new_balance);
        balance = res.new_balance;
        upd();
    } else if (res && res.error) {
        showToast(res.error, false);
    }

    let title, txt, col = '#fff';
    if (kind === 'boom') {
        title = 'Перегруз веса'; txt = 'Самолёт превысил x' + maxX(); col = '#ff6a5a';
        burst(sx, G.py, 60, '255,150,50', 10, .05, 70, 9); burst(sx, G.py, 40, '255,235,160', 6, .02, 40, 5);
        G.shake = 30; G.flash = 1; hap('heavy'); payout = 0;
    } else if (kind === 'land') {
        title = 'Посадка выполнена';
        if (payout > 0) { txt = 'Забрано x' + fmt(mult) + ' → +' + fmt(payout) + ' GRAM'; if (mult < 1) txt += ' (не покрыл ставку)'; }
        else txt = 'Ставка не сыграла';
        col = payout > 0 && mult >= 1 ? '#7dffb0' : '#ff9ab0';
        G.rs = 3.2; hap('medium');
    } else if (G.vest) {
        title = 'Приводнение';
        if (payout > 0) { txt = 'Жилеты сработали: x' + fmt(mult) + ' → +' + fmt(payout) + ' GRAM'; if (mult < 1) txt += ' (не покрыл ставку)'; }
        else txt = 'Жилеты сработали, но ставка не сыграла';
        col = payout > 0 && mult >= 1 ? '#ffb35a' : '#ff9ab0';
        hap('medium');
    } else {
        title = 'Падение в воду'; txt = 'Упал на x' + fmt(x) + '. Ставка потеряна'; col = '#ff9ab0';
        G.shake = 12; hap('heavy');
    }

    $('reis-mt').textContent = title;
    $('reis-mp').textContent = txt;
    $('reis-msg').style.setProperty('--rc', col);
    setTimeout(() => { $('reis-msg').style.display = 'flex'; }, kind === 'boom' ? 1100 : 700);
}

function step(d) {
    if (!G || G.over) return;
    if (G.phase === 'idle') return;
    if (G.phase === 'roll') {
        G.rs = Math.min(2.5 + G.runAccel * 28, G.rs + G.runAccel * d);
        G.px += G.rs * d;
        G.py = WY - 14 - PH + Math.sin(G.t * 1.7) * .5;
        G.P.push({ x: G.px - 44, y: G.py + 22, vx: -.6, vy: -.1, l: 26, m: 26, c: '240,215,190', g: 0, s: 2.5, a: 0, gr: 1 });
        if (G.px >= G.takeoffX) { G.phase = 'fly'; G.vy = G.launchVy; G.py -= rnd(0.5, 2); hap(); }
        return;
    }
    G.px += G.flightVx * d;
    G.vy = Math.min(3.0, G.vy + GRAV * d);
    G.py += G.vy * d;
    gen();
    G.P.push({ x: G.px - 44, y: G.py + 2, vx: -.5, vy: rnd(-.25, .1), l: 40, m: 40, c: '255,214,190', g: -.004, s: 3.4, a: 0, gr: 1 });
    for (const it of G.items) {
        if (it.hit) continue;
        if (Math.hypot(it.x - G.px, it.y - G.py) < it.r + (it.guaranteed ? 24 : 15)) {
            it.hit = true;
            if (it.t === 'gram') { if (it.guaranteed) G.firstItemCollected = true; G.win += it.v; G.vy = -3.2; fx(G.px, G.py, '+' + fmt(it.v), '#ffd66a'); burst(it.x, it.y, 28, '255,205,70', 4.6, .08, 40, 2.6); ring(it.x, it.y, '255,215,120'); hap(); }
            else if (it.t === 'mult') { G.win *= it.v; G.vy = -4.6; fx(G.px, G.py, '×' + it.v, '#e0b0ff'); burst(it.x, it.y, 40, '190,120,255', 6, .03, 50, 3); ring(it.x, it.y, '200,140,255'); ring(it.x, it.y, '140,200,255'); G.flash = .3; hap('medium'); }
            else { G.win /= 2; G.vy = 2.2; fx(G.px, G.py, '−50%', '#ff7b6b'); burst(it.x, it.y, 34, '255,130,50', 7, .06, 45, 6); G.shake = 14; G.flash = .25; hap('heavy'); }
        }
    }
    // Потолок мягче и ниже по высоте, чтобы не врезаться резко
    if (G.py < 24) { G.py = 24; G.vy = Math.max(G.vy, 0.8); }
    if (curX() > maxX()) { G.win = G.bet * maxX(); return finish('boom'); }
    if (G.vy > 0) {
        const on = G.firstItemCollected ? G.plats.find(p => !p.start && G.px > p.x + 4 && G.px < p.x + p.w - 4) : null;
        if (on && G.py + PH >= WY - 14) {
            G.py = WY - 14 - PH;
            if (Math.random() < landChance(curX())) { G.pl = on; return finish('land'); }
            else { return finish('sink'); }
        }
        if (!on && G.py + PH >= WY - 4) { G.py = WY - PH + 7; return finish('sink'); }
    }
    G.items = G.items.filter(i => i.x > G.px - W);
    G.plats = G.plats.filter(p => p.x + p.w > G.px - W);
}

function loop(t) {
    const d = Math.min(2.5, (t - last) / 16.67 || 1); last = t;
    if (!G) { requestAnimationFrame(loop); return; }
    if (W < 10 || H < 10) fit();
    if (G.phase === 'roll' || G.phase === 'fly') {
        if (!G.over) step(d);
        else if (G.kind === 'land') { G.rs *= Math.pow(.95, d); G.px = Math.min(G.px + G.rs * d, G.pl.x + G.pl.w - 34); }
    } else if (G.over && G.kind === 'land') {
        G.rs *= Math.pow(.95, d); G.px = Math.min(G.px + G.rs * d, G.pl.x + G.pl.w - 34);
    }
    G.t += d; G.shake *= .9; G.flash *= .93;
    for (const p of G.P) { p.x += p.vx * d; p.y += p.vy * d; p.vy += p.g * d; p.l -= d; } G.P = G.P.filter(p => p.l > 0);
    for (const r of G.R) { r.r += 2 * d; r.l -= d; } G.R = G.R.filter(r => r.l > 0);
    G.fx.forEach(f => { f.y -= .6 * d; f.a -= (G.over ? .01 : .015) * d; }); G.fx = G.fx.filter(f => f.a > 0);
    if (G.phase !== 'idle') {
        const x = curX();
        $('reis-xv').textContent = 'x' + fmt(x);
        $('reis-wv').textContent = 'Забрать: ' + fmt(G.win) + ' GRAM';
    }
    draw();
    requestAnimationFrame(loop);
}

/* ---------- рисование ---------- */
function cloud(x, y, w, h, a) {
    ctx.globalAlpha = a; ctx.fillStyle = LG(0, y - h, 0, y + h * .7, ['#ffcf94', '#e8688a', '#5a2468']); ctx.beginPath();
    [[0, 0, .5, 1], [.28, -.25, .32, .9], [-.3, -.1, .3, .7], [.12, .08, .45, .6], [-.12, .12, .4, .5]].forEach(([dx, dy, rx, ry]) => { ctx.moveTo(x + dx * w + rx * w, y + dy * h); ctx.ellipse(x + dx * w, y + dy * h, rx * w, ry * h, 0, 0, 7); }); ctx.fill();
    ctx.globalAlpha = a * .55; ctx.fillStyle = '#ffe6bb'; ctx.beginPath(); ctx.ellipse(x + w * .08, y - h * .6, w * .3, h * .13, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#2a0f3a'; ctx.globalAlpha = a * .3; ctx.beginPath(); ctx.ellipse(x, y + h * .55, w * .42, h * .15, 0, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
}
function ridge(cam, par, amp, base, col, fr) { ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(0, WY + 4); for (let x = 0; x <= W + 8; x += 6) { const u = (x + cam * par) / fr; ctx.lineTo(x, base - amp * (.5 + .3 * Math.sin(u) + .2 * Math.sin(u * 2.3 + 1) + .1 * Math.sin(u * 5.1))); } ctx.lineTo(W, WY + 4); ctx.fill(); }
function plane(x, y, ang, v, t) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.lineCap = 'round';
    ctx.strokeStyle = '#22252d'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(16, 8); ctx.lineTo(18, 23); ctx.moveTo(-2, 9); ctx.lineTo(-5, 23); ctx.moveTo(-38, 0); ctx.lineTo(-40, 11); ctx.stroke();
    ctx.fillStyle = '#6f788c'; ctx.beginPath(); ctx.moveTo(-8, -15); ctx.lineTo(24, -15); ctx.lineTo(33, -22); ctx.lineTo(1, -22); ctx.fill();
    ctx.fillStyle = LG(0, -26, 0, -4, ['#dde2ec', '#8a93a6']); ctx.beginPath(); ctx.moveTo(-42, -4); ctx.lineTo(-48, -26); ctx.lineTo(-35, -26); ctx.lineTo(-26, -7); ctx.fill();
    ctx.fillStyle = '#c62d3f'; ctx.beginPath(); ctx.moveTo(-44, -14); ctx.lineTo(-47, -26); ctx.lineTo(-36, -26); ctx.lineTo(-39, -14); ctx.fill();
    ctx.fillStyle = '#7f889c'; ctx.beginPath(); ctx.ellipse(-42, 0, 10, 2.2, -.1, 0, 7); ctx.fill();
    const body = () => { ctx.beginPath(); ctx.moveTo(-42, -4); ctx.bezierCurveTo(-28, -4, -14, -13, 6, -13); ctx.lineTo(20, -11); ctx.quadraticCurveTo(30, -9, 34, -4); ctx.lineTo(34, 6); ctx.quadraticCurveTo(28, 10, 16, 10); ctx.bezierCurveTo(-6, 11, -26, 5, -42, -1); ctx.closePath(); };
    body(); ctx.fillStyle = LG(0, -13, 0, 10, ['#f6f8fb', '#cbd3e0', '#7e889c']); ctx.fill();
    ctx.save(); body(); ctx.clip();
    ctx.fillStyle = '#c62d3f'; ctx.beginPath(); ctx.moveTo(-44, 0); ctx.lineTo(36, 2); ctx.lineTo(36, 5); ctx.lineTo(-44, 3); ctx.fill();
    ctx.fillStyle = '#e8b04a'; ctx.fillRect(-44, 3.4, 80, .8);
    ctx.fillStyle = LG(21, 0, 34, 0, ['#6b7384', '#2b2f3a']); ctx.fillRect(21, -12, 14, 22);
    ctx.fillStyle = '#14161c'; for (let k = 0; k < 3; k++) ctx.fillRect(25 + k * 3.2, -4, 1.4, 9);
    ctx.restore();
    ctx.fillStyle = LG(0, -11, 0, -2, ['#0c1a33', '#3d5f8c']); ctx.beginPath(); ctx.moveTo(-8, -10); ctx.lineTo(13, -10.5); ctx.lineTo(17, -3); ctx.lineTo(-10, -3); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffffff40'; ctx.beginPath(); ctx.moveTo(-2, -10); ctx.lineTo(3, -10.2); ctx.lineTo(-1, -3); ctx.lineTo(-6, -3); ctx.fill();
    ctx.strokeStyle = '#5d6678'; ctx.lineWidth = .8; ctx.beginPath(); ctx.moveTo(3, -10); ctx.lineTo(4, -3); ctx.stroke();
    ctx.strokeStyle = '#9aa3b3'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(4, 8); ctx.lineTo(14, -12); ctx.stroke();
    ctx.fillStyle = LG(0, -19, 0, -11, ['#f2f5fa', '#98a2b6']); ctx.beginPath(); ctx.moveTo(-18, -12); ctx.lineTo(24, -12); ctx.lineTo(35, -19); ctx.lineTo(-7, -19); ctx.fill();
    ctx.fillStyle = '#ffb46a66'; ctx.fillRect(-7, -19, 42, 1.2);
    [[18, 24], [-5, 24]].forEach(([wx, wy]) => {
        ctx.fillStyle = '#121418'; ctx.beginPath(); ctx.arc(wx, wy, 5.5, 0, 7); ctx.fill(); ctx.fillStyle = '#8f97a6'; ctx.beginPath(); ctx.arc(wx, wy, 2, 0, 7); ctx.fill();
        if (v) { ctx.fillStyle = LG(0, wy - 6, 0, wy + 6, ['#ffa040', '#ff6a10', '#b83c00']); ctx.beginPath(); ctx.roundRect(wx - 13, wy - 6, 26, 12, 6); ctx.fill(); ctx.fillStyle = '#ffffffd0'; ctx.fillRect(wx - 2, wy - 6, 4, 12); ctx.fillStyle = '#ffffff55'; ctx.beginPath(); ctx.roundRect(wx - 10, wy - 4.5, 20, 3, 1.5); ctx.fill(); }
    });
    ctx.fillStyle = 'rgba(235,238,246,.14)'; ctx.beginPath(); ctx.ellipse(36, -1, 3, 19, 0, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(18,20,26,.85)'; ctx.beginPath(); ctx.ellipse(36, -1, 1.8, 19 * Math.abs(Math.cos(t * .9)), 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#c9ccd4'; ctx.beginPath(); ctx.ellipse(35, -1, 3, 4, 0, 0, 7); ctx.fill();
    ctx.restore();
}
function platform(p, x, t) {
    const w = p.w, top = WY - 14;
    ctx.fillStyle = LG(0, WY, 0, WY + 20, ['#0a0a1acc', '#0a0a1a00']); ctx.fillRect(x + 6, WY, w - 12, 20);
    ctx.fillStyle = LG(0, top, 0, WY + 3, ['#9aa3b4', '#576078', '#2a3042']); ctx.beginPath(); ctx.roundRect(x, top, w, 17, 3); ctx.fill();
    ctx.fillStyle = '#e1e5ee'; ctx.fillRect(x, top, w, 2); ctx.fillStyle = '#ffb07a66'; ctx.fillRect(x, top, w, 2);
    ctx.fillStyle = '#d9a82a'; for (let k = 6; k < w - 12; k += 14) ctx.fillRect(x + k, WY - 5, 7, 3);
    ctx.fillStyle = '#00000030'; for (let k = 18; k < w; k += 36) ctx.fillRect(x + k, top + 3, 1, 9);
    ctx.fillStyle = LG(0, WY + 3, 0, WY + 30, ['#ff9a6a55', '#ff9a6a00']); ctx.fillRect(x, WY + 3, w, 28);
    for (let k = 8, i = 0; k < w - 4; k += 26, i++) { const on = Math.sin(t / 6 - i * .8) > 0; ctx.shadowColor = '#ffb04a'; ctx.shadowBlur = on ? 12 : 3; ctx.fillStyle = on ? '#ffd89a' : '#8a5a2a'; ctx.beginPath(); ctx.arc(x + k, top - 3, 2.2, 0, 7); ctx.fill(); }
    ctx.shadowBlur = 0;
    if (p.start) {
        const hx = x + 16;
        ctx.fillStyle = LG(0, top - 40, 0, top, ['#6a7288', '#2c3346']); ctx.fillRect(hx, top - 40, 78, 40);
        ctx.fillStyle = '#1d2232'; ctx.fillRect(hx - 3, top - 44, 84, 5); ctx.fillStyle = '#ffb46a55'; ctx.fillRect(hx - 3, top - 44, 84, 1.2);
        ctx.fillStyle = LG(0, top - 30, 0, top, ['#ffd58a', '#ff9a4a']); ctx.fillRect(hx + 8, top - 28, 28, 28); ctx.fillStyle = '#00000040'; ctx.fillRect(hx + 22, top - 28, 1.5, 28);
        ctx.fillStyle = '#ffe4b0'; ctx.fillRect(hx + 46, top - 30, 10, 9); ctx.fillRect(hx + 60, top - 30, 10, 9);
        const bl = Math.sin(t / 8) > 0; ctx.shadowColor = '#ff3030'; ctx.shadowBlur = bl ? 14 : 0; ctx.fillStyle = bl ? '#ff4a4a' : '#6a1818'; ctx.beginPath(); ctx.arc(hx + 70, top - 49, 2.5, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
        ctx.strokeStyle = '#2a3042'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(hx + 70, top - 44); ctx.lineTo(hx + 70, top - 48); ctx.stroke();
    }
}
function coin(x, y, v, t) {
    ctx.shadowColor = '#ffb020'; ctx.shadowBlur = 18; ctx.fillStyle = LG(x - 24, y - 24, x + 24, y + 24, ['#fff0a8', '#f3b91c', '#8a5606']); ctx.beginPath(); ctx.arc(x, y, 26, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
    ctx.strokeStyle = '#7a4a04'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 25, 0, 7); ctx.stroke();
    ctx.fillStyle = LG(x - 20, y - 20, x + 20, y + 20, ['#c98a0c', '#ffe38a', '#d99a14']); ctx.beginPath(); ctx.arc(x, y, 21, 0, 7); ctx.fill();
    ctx.strokeStyle = '#fff0b0aa'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(x, y, 17.5, 0, 7); ctx.stroke();
    ctx.fillStyle = '#8a5806'; ctx.beginPath(); ctx.moveTo(x - 8, y - 14); ctx.lineTo(x + 8, y - 14); ctx.lineTo(x, y - 1); ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#ffeaa8'; ctx.lineWidth = 1; ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '800 11px system-ui'; const s = '+' + (v < 1 ? v.toFixed(2) : v.toFixed(1));
    ctx.fillStyle = '#fff2b8'; ctx.fillText(s, x + .6, y + 10.8); ctx.fillStyle = '#5a3600'; ctx.fillText(s, x, y + 10);
    const sh = ((t / 60 + x / 300) % 2) - .5; ctx.save(); ctx.beginPath(); ctx.arc(x, y, 24, 0, 7); ctx.clip(); ctx.fillStyle = '#ffffff55'; ctx.beginPath(); ctx.moveTo(x - 30 + sh * 60, y - 30); ctx.lineTo(x - 20 + sh * 60, y - 30); ctx.lineTo(x - 4 + sh * 60, y + 30); ctx.lineTo(x - 14 + sh * 60, y + 30); ctx.fill(); ctx.restore();
}
function medal(x, y, v, t) {
    const pu = 1 + .06 * Math.sin(t / 8), hex = r => { ctx.beginPath(); for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3 + Math.PI / 6; ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } ctx.closePath(); };
    ctx.shadowColor = '#a060ff'; ctx.shadowBlur = 24 * pu; hex(29); ctx.fillStyle = LG(x - 28, y - 28, x + 28, y + 28, ['#f4f2fb', '#8f8aa6', '#d8d4e8', '#5c5874']); ctx.fill(); ctx.shadowBlur = 0;
    hex(24); ctx.fillStyle = RG(x, y, 2, 24, ['#e2b8ff', '#8a3cff', '#2a0c70', '#12063a']); ctx.fill();
    ctx.strokeStyle = '#ffffff88'; ctx.lineWidth = 1; hex(24); ctx.stroke();
    ctx.fillStyle = '#ffffff30'; ctx.beginPath(); ctx.ellipse(x - 5, y - 12, 13, 5, -.4, 0, 7); ctx.fill();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '800 18px system-ui'; ctx.shadowColor = '#c9a0ff'; ctx.shadowBlur = 10; ctx.fillStyle = '#fff'; ctx.fillText('×' + v, x, y + 1); ctx.shadowBlur = 0;
}
function mine(x, y, t) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(t / 90);
    for (let k = 0; k < 8; k++) { ctx.save(); ctx.rotate(k * Math.PI / 4); ctx.fillStyle = LG(0, -30, 0, -16, ['#d0d0d8', '#4a4a54']); ctx.beginPath(); ctx.moveTo(-4, -15); ctx.lineTo(0, -29); ctx.lineTo(4, -15); ctx.fill(); ctx.fillStyle = '#b8b8c4'; ctx.beginPath(); ctx.arc(0, -29, 1.8, 0, 7); ctx.fill(); ctx.restore(); }
    ctx.restore();
    ctx.fillStyle = RG(x - 6, y - 7, 2, 22, ['#a8aab4', '#50525c', '#16161c']); ctx.beginPath(); ctx.arc(x, y, 19, 0, 7); ctx.fill();
    ctx.fillStyle = '#8a4a2a30'; [[-8, 3, 5], [6, 8, 4], [9, -4, 3], [-3, -9, 3.5]].forEach(([a, b, r]) => { ctx.beginPath(); ctx.arc(x + a, y + b, r, 0, 7); ctx.fill(); });
    ctx.strokeStyle = '#0008'; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.ellipse(x, y, 19, 5, 0, 0, 7); ctx.stroke();
    ctx.fillStyle = '#9a9aa6'; [-12, -4, 4, 12].forEach(a => { ctx.beginPath(); ctx.arc(x + a, y + Math.sqrt(Math.max(0, 19 * 19 - a * a)) * .26, 1, 0, 7); ctx.fill(); });
    const bl = Math.sin(t / 6) > 0; ctx.shadowColor = '#ff2a2a'; ctx.shadowBlur = bl ? 20 : 0; ctx.fillStyle = bl ? '#ff4a3a' : '#661414'; ctx.beginPath(); ctx.arc(x, y - 4, 4.5, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
    ctx.fillStyle = '#ffffff55'; ctx.beginPath(); ctx.ellipse(x - 7, y - 9, 5, 2.5, -.6, 0, 7); ctx.fill();
}

function draw() {
    if (!ctx || W < 10 || H < 10) return;
    const cam = G.px - W * .28, t = G.t, sxp = W * .28, sx = W * .7, sy = WY - 24;
    ctx.save(); if (G.shake > .5) ctx.translate(rnd(-1, 1) * G.shake * .4, rnd(-1, 1) * G.shake * .4);
    ctx.fillStyle = LG(0, 0, 0, WY, ['#090b2b', [.25, '#2b1a64'], [.5, '#7a2f86'], [.72, '#d2476b'], [.88, '#ff8a4c'], '#ffd08a']); ctx.fillRect(-10, -10, W + 20, WY + 14);
    for (const s of stars) { ctx.fillStyle = 'rgba(255,240,255,' + (.25 + .5 * Math.abs(Math.sin(t / 40 + s.p))) * (1 - s.y * 2) + ')'; ctx.beginPath(); ctx.arc(s.x * W, s.y * WY, s.r, 0, 7); ctx.fill(); }
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = RG(sx, sy, 0, W * .95, ['#fff4c0ee', [.05, '#ffd078cc'], [.18, '#ff8a4c66'], [.5, '#c2406a22'], '#0000']); ctx.fillRect(0, 0, W, WY + 4);
    ctx.save(); ctx.translate(sx, sy); const rg = LG(0, 0, W * 1.2, 0, ['#ffd89a30', '#ffd89a00']); ctx.fillStyle = rg;
    for (let k = 0; k < 9; k++) { ctx.save(); ctx.rotate(-Math.PI * .95 + k * .35 + Math.sin(t / 300 + k) * .04); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(W * 1.3, -22 - k * 3); ctx.lineTo(W * 1.3, 22 + k * 3); ctx.fill(); ctx.restore(); }
    ctx.restore(); ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = RG(sx, sy, 0, 40, ['#fffdf0', '#ffe8a8', '#ffbe66']); ctx.beginPath(); ctx.arc(sx, sy, 38, 0, 7); ctx.fill();
    for (const c of clouds) { const w = W + 420; cloud((((c.wx - cam * c.par) % w) + w) % w - 210, c.y * WY, c.w, c.h, c.a); }
    ridge(cam, .05, 64, WY - 2, '#a85684', 130); ridge(cam, .12, 46, WY, '#5e2c78', 80); ridge(cam, .25, 28, WY + 1, '#2a1a4a', 55);
    ctx.fillStyle = LG(0, WY - 70, 0, WY, ['#ffb36a00', '#ffb36a55']); ctx.fillRect(0, WY - 70, W, 70);
    ctx.fillStyle = LG(0, WY, 0, H, ['#ffa66a', [.07, '#d9587a'], [.3, '#6a2a78'], [.7, '#2a1654'], '#0c0826']); ctx.fillRect(0, WY, W, H - WY);
    for (let i = 0; i < 14; i++) {
        const by = WY + Math.pow(i + 1, 1.55) * 3.4; if (by > H) break;
        ctx.strokeStyle = 'rgba(255,190,140,' + (.34 - i * .02) + ')'; ctx.lineWidth = .6 + i * .14; ctx.beginPath();
        for (let x = 0; x <= W + 12; x += 12) { const y = by + Math.sin((x + cam * (.5 + i * .08)) / (30 + i * 8) + t / (14 + i) + i) * (1 + i * .3); x ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.stroke();
    }
    ctx.globalCompositeOperation = 'lighter';
    for (let j = 0; j < 42; j++) { const yy = WY + 2 + j * j * .11; if (yy > H) break; const wd = 24 + j * 5.5 + Math.sin(t / 9 + j) * 8; ctx.fillStyle = 'rgba(255,' + (205 - j * 2) + ',' + (130 - j) + ',' + (.55 * (1 - j / 42) * (.5 + .5 * Math.sin(t / 7 + j * 1.7))) + ')'; ctx.fillRect(sx - wd / 2 + Math.sin(t / 11 + j) * 6, yy, wd, 1.4 + j * .07); }
    ctx.globalCompositeOperation = 'source-over';
    for (const p of G.plats) { const x = p.x - cam; if (x > W + 30 || x + p.w < -30) continue; platform(p, x, t); }
    const gone = G.over && (G.kind === 'boom' || (G.kind === 'sink' && !G.vest));
    const ang = G.over ? (G.kind === 'sink' ? Math.sin(t / 20) * .07 : 0) : G.phase === 'fly' ? Math.max(-.45, Math.min(.55, G.vy * .12)) : 0;
    const py = G.py + (G.over && G.kind === 'sink' ? Math.sin(t / 12) * 2 : 0);
    if (!gone) { ctx.save(); ctx.beginPath(); ctx.rect(0, WY + 3, W, H); ctx.clip(); ctx.globalAlpha = .22; ctx.translate(0, 2 * WY); ctx.scale(1, -1); plane(sxp, py, -ang, G.vest, t); ctx.restore(); }
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const it of G.items) { if (it.hit) continue; const x = it.x - cam; if (x < -50 || x > W + 50) continue; const y = it.y + Math.sin(t / 15 + it.x) * 4; it.t === 'gram' ? coin(x, y, it.v, t) : it.t === 'mult' ? medal(x, y, it.v, t) : mine(x, y, t); }
    if (!gone) plane(sxp, py, ang, G.vest, G.phase === 'idle' ? t * .5 : t);
    for (const p of G.P) { const a = Math.max(0, p.l / p.m); ctx.globalCompositeOperation = p.a ? 'lighter' : 'source-over'; ctx.fillStyle = 'rgba(' + p.c + ',' + (p.a ? a : a * .5) + ')'; ctx.beginPath(); ctx.arc(p.x - cam, p.y, p.s * (p.gr ? (2.3 - a * 1.4) : (.4 + a * .6)), 0, 7); ctx.fill(); }
    ctx.globalCompositeOperation = 'lighter';
    for (const r of G.R) { const a = r.l / r.m; ctx.strokeStyle = 'rgba(' + r.c + ',' + a * .8 + ')'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(r.x - cam, r.y, r.r * (r.flat ? 2.4 : 1.4), r.r * (r.flat ? .5 : 1.4), 0, 0, 7); ctx.stroke(); }
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = 'rgba(255,150,110,.1)'; ctx.beginPath(); ctx.moveTo(0, H); ctx.lineTo(0, WY + 10); for (let x = 0; x <= W + 12; x += 12) ctx.lineTo(x, WY + 10 + Math.sin((x + cam * 1.3) / 17 - t / 12) * 3); ctx.lineTo(W, H); ctx.fill();
    ctx.font = '700 22px system-ui';
    for (const f of G.fx) { ctx.globalAlpha = Math.max(0, f.a); ctx.strokeStyle = '#1a0830cc'; ctx.lineWidth = 4; ctx.strokeText(f.t, sxp, f.y - 34); ctx.fillStyle = f.c; ctx.fillText(f.t, sxp, f.y - 34); }
    ctx.globalAlpha = 1;
    if (G.flash > .02) { ctx.fillStyle = 'rgba(255,235,210,' + G.flash * .7 + ')'; ctx.fillRect(-10, -10, W + 20, H + 20); }
    ctx.fillStyle = RG(W / 2, H * .45, H * .35, H * .95, ['#0000', '#1a063a66']); ctx.fillRect(-10, -10, W + 20, H + 20);
    ctx.restore();
}
// --- START OF FILE pvp.js ---
// PVP Arena (Ice Arena) — глобальный мультиплеер через бекенд.
import * as core from './core.js';

/* ============ Константы ============ */
const PVP_WORLD = 800;
const PVP_RADIUS = 26;
const PVP_PEDESTAL = 70;
const PVP_MIN_BET = 0.25;
const PVP_MAX_BET = 2.0;
const PVP_TIMER_SEC = 15;
const PVP_LOCK_ADD_SEC = 5;
const PVP_JOIN_WINDOW_SEC = 10;
const PVP_CURSOR_START = 0.125;

const PVP_MODES = {
    quick: { label: 'Быстрая игра', hint: 'сектор = шанс победы' },
    br:    { label: 'Королевская битва', hint: 'сектор = шанс вылета' },
};

const PLAYER_COLORS = [
    '#f59e42','#f0607a','#9b72f2','#3dbf78','#e8704a','#c9a227',
    '#ec4899','#14b8a6','#8b5cf6','#f43f5e',
];

/* ============ State ============ */
const State = {
    mode: 'quick',
    screen: null,
    canvas: null,
    ctx: null,
    View: makeView('quick'),
    controllers: {},
    activeMode: 'quick',
    renderLoopStarted: false,
    currentUser: null,
    _listenersBound: false,
    watcherTimer: null,
    watcherData: null,
};

function makeView(mode) {
    return {
        players: [],
        puck: { x: PVP_WORLD/2, y: PVP_WORLD/2, trail: [], rot: 0, spawn: 1 },
        particles: [],
        shake: { x: 0, y: 0, i: 0 },
        phase: 'idle',
        arrowAngle: 0,
        spinning: false,
        zoneGeom: [],
        dividerGeom: [],
        mode,
        zoom: 1, zoomT: 1, camX: PVP_WORLD/2, camY: PVP_WORLD/2,
        confetti: [],
        targetChances: [],
        animChances: [],
        winnerAnim: null,
    };
}

/* ============ Utils ============ */
function hexA(hex, a) {
    let h = String(hex || '#000').replace('#', '');
    if (h.length === 3) h = h.split('').map(c => c + c).join('');
    const r = parseInt(h.substring(0, 2), 16);
    const g = parseInt(h.substring(2, 4), 16);
    const b = parseInt(h.substring(4, 6), 16);
    return `rgba(${r},${g},${b},${a})`;
}

function $(id) { return document.getElementById(id); }

/* ============ Звук ============ */
const Sfx = (() => {
    let ctxAudio = null, master = null, enabled = true, quiet = false;
    function ensure() {
        if (ctxAudio) return;
        try {
            ctxAudio = new (window.AudioContext || window.webkitAudioContext)();
            master = ctxAudio.createGain();
            master.gain.value = 0.2;
            master.connect(ctxAudio.destination);
        } catch(e) { enabled = false; }
    }
    function tone(freq, dur, type='sine', vol=0.3, slideTo=null) {
        if (!enabled || quiet) return;
        ensure(); if (!ctxAudio) return;
        if (ctxAudio.state === 'suspended') ctxAudio.resume();
        const o = ctxAudio.createOscillator();
        const g = ctxAudio.createGain();
        o.type = type;
        o.frequency.setValueAtTime(freq, ctxAudio.currentTime);
        if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, ctxAudio.currentTime + dur);
        g.gain.setValueAtTime(vol, ctxAudio.currentTime);
        g.gain.exponentialRampToValueAtTime(0.0001, ctxAudio.currentTime + dur);
        o.connect(g); g.connect(master);
        o.start(); o.stop(ctxAudio.currentTime + dur);
    }
    return {
        setQuiet(v) { quiet = v; },
        setEnabled(v) { enabled = v; },
        aim() { tone(880, 0.06, 'triangle', 0.12); },
        spinTick() { tone(1200, 0.03, 'square', 0.06); },
        throw() { tone(300, 0.18, 'sawtooth', 0.1, 120); },
        bounce() { tone(140, 0.09, 'square', 0.2, 60); },
        hit() { tone(420, 0.08, 'square', 0.2); setTimeout(() => tone(260, 0.14, 'square', 0.2), 60); },
        win() { [523,659,784,1046].forEach((f,i)=>setTimeout(()=>tone(f, 0.16, 'triangle', 0.22), i*90)); },
        lose() { [392,330,262,196].forEach((f,i)=>setTimeout(()=>tone(f, 0.18, 'sine', 0.2), i*110)); },
        click() { tone(660, 0.04, 'square', 0.1); },
    };
})();

/* ============ Рендер ============ */
function syncCanvas() {
    const cv = State.canvas;
    if (!cv) return;
    const rect = cv.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const size = Math.max(rect.width || 360, 320);
    if (cv.width !== size * dpr) cv.width = cv.height = size * dpr;
}

function buildZones(players, chances) {
    const V = State.View;
    V.zoneGeom = [];
    V.dividerGeom = [];
    V.targetChances = [];
    if (!players.length) return;

    const n = players.length;
    const cx = PVP_WORLD / 2, cy = PVP_WORLD / 2;
    const perim = 4 * PVP_WORLD;

    const perimPoint = (t) => {
        t = ((t % 1) + 1) % 1;
        const d = t * perim;
        const side = Math.floor(d / PVP_WORLD);
        const loc = d - side * PVP_WORLD;
        if (side === 0) return { x: loc, y: 0 };
        if (side === 1) return { x: PVP_WORLD, y: loc };
        if (side === 2) return { x: PVP_WORLD - loc, y: PVP_WORLD };
        return { x: 0, y: PVP_WORLD - loc };
    };

    const perimPath = (tStart, tEnd) => {
        const pts = [perimPoint(tStart)];
        const kStart = Math.floor(tStart * 4) + 1;
        const kEnd = Math.floor(tEnd * 4);
        for (let k = kStart; k <= kEnd; k++) pts.push(perimPoint(k / 4));
        pts.push(perimPoint(tEnd));
        return pts;
    };

    let ch = (chances && chances.length === n)
        ? chances.slice()
        : players.map(p => p.chance || (1 / n));
    const sum = ch.reduce((s, x) => s + x, 0) || 1;
    ch = ch.map(x => x / sum);

    let cursor = PVP_CURSOR_START;
    const zones = [];
    const dividers = [];

    players.forEach((p, idx) => {
        const c = ch[idx];
        const tStart = cursor;
        const tEnd = cursor + c;
        cursor = tEnd;
        const path = perimPath(tStart, tEnd);
        const pMid = perimPoint((tStart + tEnd) / 2);

        let px = Number.isFinite(p.x) ? p.x : pMid.x;
        let py = Number.isFinite(p.y) ? p.y : pMid.y;

        p.x = px; p.y = py;
        p.color = p.id === State.currentUser ? '#2ea6ff' : PLAYER_COLORS[idx % PLAYER_COLORS.length];
        if (p.out === undefined) p.out = false;
        if (p.win === undefined) p.win = false;
        p.chance = c;

        const poly = [{ x: cx, y: cy }, ...path];
        zones.push({ player: p, poly, color: p.color });
        if (n > 1) dividers.push({ a: { x: cx, y: cy }, b: perimPoint(tEnd) });
    });

    V.zoneGeom = zones;
    V.dividerGeom = dividers;
}

function drawZones(c) {
    const V = State.View;
    V.zoneGeom.forEach(z => {
        const p = z.player;
        c.beginPath();
        z.poly.forEach((q, i) => i ? c.lineTo(q.x, q.y) : c.moveTo(q.x, q.y));
        c.closePath();
        c.fillStyle = hexA(p.color, p.out ? 0.05 : p.win ? 0.6 : 0.32);
        c.fill();
    });
}

function drawDividers(c) {
    const V = State.View;
    if (V.dividerGeom.length < 2) return;
    c.strokeStyle = '#0b1017'; c.lineWidth = 7; c.lineCap = 'round';
    V.dividerGeom.forEach(d => {
        c.beginPath(); c.moveTo(d.a.x, d.a.y); c.lineTo(d.b.x, d.b.y); c.stroke();
    });
}

function drawPlayer(c, p) {
    const V = State.View;
    const win = p.win && V.winnerAnim && V.winnerAnim.id === p.id;
    const r = win ? 48 : 36;
    c.save();
    c.globalAlpha = p.out ? 0.35 : 1;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.beginPath(); c.arc(p.x, p.y, r, 0, 7); c.fillStyle = p.color; c.fill();
    c.lineWidth = 5; c.strokeStyle = win ? '#ffc94a' : '#fff'; c.stroke();
    c.fillStyle = '#fff'; c.font = `800 ${r}px system-ui`;
    c.fillText((p.name || '?')[0], p.x, p.y + 2);
    const label = Math.round((p.chance || 0) * 100) + '%';
    const y = p.y + r + 24 > PVP_WORLD - 20 ? p.y - r - 22 : p.y + r + 20;
    c.fillStyle = '#0b1017d9'; c.beginPath();
    if (c.roundRect) c.roundRect(p.x - 38, y - 17, 76, 34, 17); else c.rect(p.x - 38, y - 17, 76, 34);
    c.fill();
    c.fillStyle = '#fff'; c.font = '800 22px system-ui';
    c.fillText(label, p.x, y + 1);
    if (win) {
        c.font = '800 28px system-ui'; c.fillStyle = '#ffc94a';
        c.fillText('Победитель', Math.max(100, Math.min(PVP_WORLD - 100, p.x)),
            p.y - r - 28 > 24 ? p.y - r - 28 : p.y + r + 58);
    }
    c.restore();
}

function drawPuck(c, x, y, r, spawn = 1) {
    const rr = r * (0.4 + 0.6 * spawn);
    c.save(); c.translate(x, y);
    let g = c.createRadialGradient(0, 0, rr * 0.5, 0, 0, rr * 2.6);
    g.addColorStop(0, 'rgba(90,210,255,.55)'); g.addColorStop(1, 'rgba(90,210,255,0)');
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, rr * 2.6, 0, 7); c.fill();
    c.fillStyle = '#05080f'; c.beginPath(); c.arc(0, 7, rr, 0, 7); c.fill();
    g = c.createLinearGradient(-rr, -rr, rr, rr);
    g.addColorStop(0, '#4a5a75'); g.addColorStop(0.5, '#151d2e'); g.addColorStop(1, '#090d17');
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, rr, 0, 7); c.fill();
    c.lineWidth = 3; c.strokeStyle = '#cfefff'; c.stroke();
    c.rotate(State.View.puck.rot);
    c.strokeStyle = '#46d5ff'; c.lineWidth = 5; c.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
        c.beginPath(); c.arc(0, 0, rr * 0.64, i * 2.09, i * 2.09 + 1.35); c.stroke();
    }
    c.fillStyle = '#e9fbff'; c.shadowColor = '#46d5ff'; c.shadowBlur = 20;
    c.beginPath(); c.arc(0, 0, rr * 0.22, 0, 7); c.fill();
    c.restore();
}

function drawTrail(c) {
    const tr = State.View.puck.trail;
    c.save(); c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
    [[1.9, '40,130,255', 0.3], [1.1, '70,210,255', 0.6], [0.35, '235,252,255', 0.9]].forEach(([w, col, a]) => {
        for (let i = 1; i < tr.length; i++) {
            const k = i / tr.length;
            c.strokeStyle = `rgba(${col},${a * k * k})`;
            c.lineWidth = PVP_RADIUS * w * k;
            c.beginPath(); c.moveTo(tr[i-1].x, tr[i-1].y); c.lineTo(tr[i].x, tr[i].y); c.stroke();
        }
    });
    c.restore();
}

function drawAimer(c, x, y, r, ang, t) {
    c.save();
    c.translate(x, y);
    c.rotate(ang);
    const pulse = 0.75 + 0.25 * Math.sin(t / 150);
    const g = c.createLinearGradient(r, 0, r + 180, 0);
    g.addColorStop(0, `rgba(60,240,255,${0.65 * pulse})`);
    g.addColorStop(1, 'rgba(60,240,255,0)');
    c.fillStyle = g;
    c.beginPath(); c.moveTo(r + 4, 0); c.lineTo(r + 180, -36); c.lineTo(r + 180, 36); c.closePath(); c.fill();
    c.shadowColor = '#3cf0ff'; c.shadowBlur = 18 * pulse;
    c.strokeStyle = '#bffaff'; c.lineWidth = 5; c.lineCap = 'round'; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(r + 14, 0); c.lineTo(r + 58, 0); c.stroke();
    c.beginPath(); c.moveTo(r + 46, -18); c.lineTo(r + 74, 0); c.lineTo(r + 46, 18); c.stroke();
    c.restore();
}

function spawnConfetti() {
    const colors = ['#00f2fe', '#ffaa00', '#ff4d6d', '#a855f7', '#22c55e', '#ffd166', '#ffffff'];
    for (let i = 0; i < 140; i++) {
        State.View.confetti.push({
            x: PVP_WORLD / 2 + (Math.random() - 0.5) * PVP_WORLD * 0.5,
            y: PVP_WORLD / 2 + (Math.random() - 0.5) * PVP_WORLD * 0.4,
            vx: (Math.random() - 0.5) * 12, vy: -4 - Math.random() * 10,
            g: 0.25 + Math.random() * 0.25, r: 4 + Math.random() * 6,
            rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.5,
            color: colors[Math.floor(Math.random() * colors.length)],
            life: 180 + Math.random() * 80,
        });
    }
}

function drawConfetti(c) {
    for (let i = State.View.confetti.length - 1; i >= 0; i--) {
        const p = State.View.confetti[i];
        p.x += p.vx; p.y += p.vy; p.vy += p.g; p.vx *= 0.99; p.rot += p.vr; p.life--;
        if (p.life <= 0 || p.y > PVP_WORLD + 40) { State.View.confetti.splice(i, 1); continue; }
        c.save(); c.globalAlpha = Math.min(1, p.life / 50);
        c.translate(p.x, p.y); c.rotate(p.rot);
        c.fillStyle = p.color; c.fillRect(-p.r, -p.r * 0.5, p.r * 2, p.r);
        c.restore();
    }
}

function burst(x, y, n = 14, col = '220,245,255', sp = 5) {
    for (let i = 0; i < n; i++) {
        const a = Math.random() * 6.283, v = (0.3 + Math.random() * 0.7) * sp;
        State.View.particles.push({
            x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
            l: 30 + Math.random() * 26, m: 56, s: 1.5 + Math.random() * 3.5, c: col,
        });
    }
}

function drawFrame(t) {
    if (!State.ctx || !State.canvas) return;
    syncCanvas();
    const c = State.ctx, cv = State.canvas;
    const cw = cv.width, ch = cv.height;
    c.clearRect(0, 0, cw, ch);

    const V = State.View;

    c.save();
    const rb = 28 * (cw / 360);
    c.beginPath();
    if (c.roundRect) c.roundRect(0, 0, cw, ch, rb); else c.rect(0, 0, cw, ch);
    c.clip();

    c.save();
    c.translate(cw / 2 + V.shake.x, ch / 2 + V.shake.y);
    const scale = cw / PVP_WORLD;
    c.scale(scale, scale);
    V.zoom += (V.zoomT - V.zoom) * 0.05;
    const half = PVP_WORLD / 2 / V.zoom, fit = v => Math.max(half, Math.min(PVP_WORLD - half, v));
    if (V.zoomT > 1) {
        V.camX += (V.puck.x - V.camX) * 0.12;
        V.camY += (V.puck.y - V.camY) * 0.12;
    }
    c.scale(V.zoom, V.zoom);
    c.translate(-fit(V.camX), -fit(V.camY));

    let bg = c.createRadialGradient(PVP_WORLD * 0.55, PVP_WORLD * 0.4, 40, PVP_WORLD / 2, PVP_WORLD / 2, PVP_WORLD * 0.8);
    bg.addColorStop(0, '#1e4a78'); bg.addColorStop(0.55, '#0e2549'); bg.addColorStop(1, '#060d22');
    c.fillStyle = bg; c.fillRect(0, 0, PVP_WORLD, PVP_WORLD);
    c.fillStyle = '#0b1017a6'; c.fillRect(0, 0, PVP_WORLD, PVP_WORLD);

    drawZones(c);
    drawDividers(c);
    V.players.forEach(p => drawPlayer(c, p));

    if (V.phase !== 'idle') {
        drawTrail(c);
        if (V.phase === 'aiming') drawAimer(c, V.puck.x, V.puck.y, PVP_RADIUS, V.arrowAngle, t);
        drawPuck(c, V.puck.x, V.puck.y, PVP_RADIUS, V.puck.spawn);
    }

    c.save(); c.globalCompositeOperation = 'lighter';
    for (let i = V.particles.length - 1; i >= 0; i--) {
        const p = V.particles[i];
        p.x += p.vx; p.y += p.vy; p.vx *= 0.95; p.vy *= 0.95; p.l--;
        if (p.l <= 0) { V.particles.splice(i, 1); continue; }
        const a = p.l / p.m;
        c.fillStyle = 'rgba(' + p.c + ',' + a * 0.9 + ')';
        c.beginPath(); c.arc(p.x, p.y, p.s * (0.3 + a * 0.7), 0, 7); c.fill();
    }
    c.restore();

    drawConfetti(c);

    const vg = c.createRadialGradient(PVP_WORLD / 2, PVP_WORLD / 2, PVP_WORLD * 0.35, PVP_WORLD / 2, PVP_WORLD / 2, PVP_WORLD * 0.78);
    vg.addColorStop(0, 'rgba(2,6,18,0)'); vg.addColorStop(1, 'rgba(2,6,18,.55)');
    c.fillStyle = vg; c.fillRect(0, 0, PVP_WORLD, PVP_WORLD);

    c.restore();
    c.restore();
}

/* ============ API обёртки ============ */
async function pvpJoin(mode, bet) {
    try { return await core.apiCall('/api/pvp/queue/join', { mode, bet }); }
    catch (e) { return { error: 'Ошибка сети' }; }
}
async function pvpPoll(queue_id) {
    try { return await core.apiCall('/api/pvp/queue/poll', { queue_id }); }
    catch (e) { return { error: 'Ошибка сети' }; }
}
async function pvpCancel(queue_id) {
    try { return await core.apiCall('/api/pvp/queue/cancel', { queue_id }); }
    catch (e) { return { error: 'Ошибка сети' }; }
}
async function pvpAddBet(queue_id, delta) {
    try { return await core.apiCall('/api/pvp/queue/add_bet', { queue_id, delta }); }
    catch (e) { return { error: 'Ошибка сети' }; }
}
async function pvpHistory() {
    try { return await core.apiCall('/api/pvp/history', {}); }
    catch (e) { return { error: 'Ошибка сети' }; }
}
async function pvpWatch() {
    try { return await core.apiCall('/api/pvp/queue/watch', {}); }
    catch (e) { return { error: 'Ошибка сети' }; }
}

/* ============ UI ============ */
function uiSetLobby(show) { const e = $('pvp-lobby'); if (e) e.style.display = show ? 'block' : 'none'; }
function uiSetWaiting(show) { const e = $('pvp-wait'); if (e) e.style.display = show ? 'block' : 'none'; }
function uiSetMatch(show) { const e = $('pvp-match'); if (e) e.style.display = show ? 'block' : 'none'; }
function uiSetPlayers(show) { const e = $('pvp-players-panel'); if (e) e.style.display = show ? 'block' : 'none'; }

function uiSetTimer(timeLeft, show) {
    const wrap = $('pvp-timer-wrap');
    if (!wrap) return;
    wrap.style.display = show ? 'flex' : 'none';
    const fill = $('pvp-timer-fill'), txt = $('pvp-timer-txt');
    if (fill) fill.style.width = Math.max(0, Math.min(100, (timeLeft / PVP_TIMER_SEC) * 100)) + '%';
    if (txt) { txt.textContent = Math.ceil(Math.max(0, timeLeft)); txt.classList.toggle('warn', timeLeft <= PVP_LOCK_ADD_SEC); }
}

function uiRenderPlayers() {
    const box = $('pvp-players-list');
    if (!box) return;
    box.innerHTML = '';
    State.View.players.forEach(p => {
        const el = document.createElement('div');
        el.className = 'pvp-pl-item' + (p.id === State.currentUser ? ' me' : '') + (p.out ? ' out' : '') + (p.win ? ' win' : '');
        const pct = Math.round((p.chance || 0) * 100);
        const rule = State.View.mode === 'br' ? 'шанс вылета' : 'шанс победы';
        el.innerHTML = `
            <div class="pvp-pl-ava" style="background:${p.color || '#2ea6ff'}">${(p.name||'?')[0]}</div>
            <div class="pvp-pl-info">
                <div class="pvp-pl-name">${p.name}${p.id === State.currentUser ? ' (вы)' : ''}</div>
                <div class="pvp-pl-bet"><b>${p.bet.toFixed(2)} GRAM</b> · ${rule} ${pct}%</div>
            </div>
            <div class="pvp-pl-status">${p.win ? '🏆' : p.out ? '✖' : '…'}</div>`;
        box.appendChild(el);
    });
}

function uiShowResult(opts) {
    core.showResult({
        win: opts.win,
        bet: opts.bet,
        payout: opts.payout,
        title: opts.title,
        sub: opts.sub,
        btn1: 'Продолжить',
        btn2: null,
        onBtn1: opts.onClose,
    });
}

/* ============ WATCHER ============ */
function renderWatcher() {
    const activeC = State.controllers[State.activeMode];
    if (!activeC) return;
    if (activeC.state === 'QUEUE' || activeC.state === 'MATCH' || activeC.state === 'RESULT') return;

    const data = State.watcherData;
    if (!data || !data.queues) return;
    const q = data.queues[State.activeMode];
    if (!q) return;

    if (q.players && q.players.length) {
        State.View.players = q.players.map((p, i) => ({
            ...p,
            color: p.id === State.currentUser ? '#2ea6ff' : PLAYER_COLORS[i % PLAYER_COLORS.length],
            out: false, win: false, idx: i,
        }));
        buildZones(State.View.players, q.players.map(p => p.chance));
        uiRenderPlayers();
        uiSetPlayers(true);
    } else {
        State.View.players = [];
        State.View.zoneGeom = [];
        State.View.dividerGeom = [];
        uiRenderPlayers();
        uiSetPlayers(false);
    }
}

/* ============ Контроллер ============ */
function createPvPController(mode) {
    const C = {
        mode,
        state: 'IDLE',
        queueId: null,
        room: null,
        result: null,
        pollTimer: null,
        animId: null,
        queueInfo: null,
        currentBet: 0,
        _view: makeView(mode),
    };

    C.joinQueue = async (bet) => {
        if (C.state !== 'IDLE') return;
        if (!Number.isFinite(bet)) { core.showToast('Некорректная ставка', false); return; }
        if (bet < PVP_MIN_BET) { core.showToast(`Мин. ставка ${PVP_MIN_BET} GRAM`, false); return; }
        if (bet > PVP_MAX_BET) { core.showToast(`Макс. ставка ${PVP_MAX_BET} GRAM`, false); return; }

        C.state = 'QUEUE';
        C.currentBet = bet;
        State.View = C._view;
        State.View.mode = mode;
        State.View.players = [{
            id: State.currentUser, name: 'Вы', bet, chance: 1,
            x: PVP_WORLD / 2, y: PVP_WORLD / 2,
            color: '#2ea6ff', out: false, win: false, idx: 0,
        }];
        buildZones(State.View.players, [1]);
        uiRenderPlayers();
        uiSetLobby(false); uiSetWaiting(true); uiSetMatch(false); uiSetPlayers(true);
        Sfx.click();
        core.showToast('Ищем игроков…', true);

        const res = await pvpJoin(mode, bet);
        if (!res || res.error) {
            C.state = 'IDLE'; C.queueId = null; C.currentBet = 0;
            State.View.players = [];
            State.View.zoneGeom = []; State.View.dividerGeom = [];
            State.View.phase = 'idle';
            uiSetWaiting(false); uiSetLobby(true); uiSetPlayers(false);
            core.showToast(res?.error || 'Не удалось встать в очередь', false);
            return;
        }

        C.queueId = res.queue_id;
        if (res.already && Number.isFinite(Number(res.bet))) {
            C.currentBet = Number(res.bet);
        }

        // === Мгновенное обновление баланса (ставка уже списана на сервере) ===
        core.syncBalance();

        C.pollTimer = setInterval(async () => {
            if (C.state !== 'QUEUE') return;
            const r = await pvpPoll(C.queueId);
            if (C.state !== 'QUEUE') return;
            if (!r || r.error) return;
            C.queueInfo = r;

            if (r.players) {
                State.View.players = r.players.map((p, i) => ({
                    ...p,
                    color: p.id === State.currentUser ? '#2ea6ff' : PLAYER_COLORS[i % PLAYER_COLORS.length],
                    out: false, win: false, idx: i,
                }));
                buildZones(State.View.players, r.players.map(p => p.chance));
                uiRenderPlayers();
            }

            if (r.status === 'cancelled') {
                clearInterval(C.pollTimer); C.pollTimer = null;
                C.state = 'IDLE'; C.queueId = null; C.currentBet = 0;
                uiSetWaiting(false); uiSetLobby(true); uiSetPlayers(false);
                State.View.players = [];
                State.View.zoneGeom = []; State.View.dividerGeom = [];
                State.View.phase = 'idle';
                core.syncBalance();
                core.showToast('Очередь отменена', false);
                return;
            }

            if (r.timer_started) uiSetTimer(r.time_left, true); else uiSetTimer(0, false);

            const cancelBtn = $('pvp-cancel-btn'), addBtn = $('pvp-add-bet-btn');
            if (cancelBtn) cancelBtn.disabled = !r.can_cancel;
            if (addBtn) addBtn.disabled = !r.can_add_bet;

            if (r.status === 'matched' && r.room) {
                clearInterval(C.pollTimer); C.pollTimer = null;
                uiSetWaiting(false); uiSetMatch(true);
                await startMatch(r.room);
            }
        }, 500);
    };

    C.cancelQueue = async () => {
        if (C.state !== 'QUEUE') return;
        const r = await pvpCancel(C.queueId);
        if (r && r.error) { core.showToast(r.error, false); return; }
        clearInterval(C.pollTimer); C.pollTimer = null;
        C.state = 'IDLE'; C.queueId = null; C.currentBet = 0;
        uiSetWaiting(false); uiSetLobby(true); uiSetPlayers(false);
        State.View.players = [];
        State.View.zoneGeom = []; State.View.dividerGeom = []; State.View.phase = 'idle';
        core.syncBalance();
        core.showToast('Выход из очереди. Ставка возвращена.', true);
    };

    C.addBet = async (delta) => {
        if (C.state !== 'QUEUE') return;
        const r = await pvpAddBet(C.queueId, delta);
        if (r && r.error) { core.showToast(r.error, false); return; }
        C.currentBet = Number.isFinite(Number(r.bet)) ? Number(r.bet) : C.currentBet + delta;
        core.syncBalance();
        core.showToast(`Ставка +${delta.toFixed(2)} GRAM`, true);
    };

    C.reset = () => {
        clearInterval(C.pollTimer); C.pollTimer = null;
        cancelAnimationFrame(C.animId); C.animId = null;
        C.state = 'IDLE'; C.queueId = null; C.room = null; C.result = null; C.currentBet = 0;
        C.queueInfo = null;
        State.View.players = []; State.View.zoneGeom = []; State.View.dividerGeom = [];
        State.View.phase = 'idle'; State.View.zoom = State.View.zoomT = 1;
        State.View.winnerAnim = null; State.View.confetti = []; State.View.particles = [];
        State.View.puck = { x: PVP_WORLD / 2, y: PVP_WORLD / 2, trail: [], rot: 0, spawn: 1 };
        uiSetLobby(true); uiSetWaiting(false); uiSetMatch(false); uiSetPlayers(false);
    };

    return C;
}

/* ============ Матч / анимация ============ */
async function startMatch(room) {
    const C = State.controllers[room.mode];
    const V = C._view;
    State.View = V;
    V.mode = room.mode;
    C.state = 'MATCH';
    C.room = room;
    C.result = {
        mode: room.mode,
        winner_idx: room.winner_idx,
        payout: room.payout,
        bank: room.bank,
        chances: room.chances,
        rounds: room.rounds,
    };

    V.players = room.players.map((p, i) => ({
        ...p,
        color: p.id === State.currentUser ? '#2ea6ff' : PLAYER_COLORS[i % PLAYER_COLORS.length],
        out: false, win: false, idx: i,
    }));
    buildZones(V.players, room.chances);
    uiRenderPlayers();

    V.puck = { x: PVP_WORLD / 2, y: PVP_WORLD / 2, trail: [], rot: 0, spawn: 0 };
    V.particles = []; V.confetti = []; V.phase = 'aiming'; V.arrowAngle = 0;
    V.spinning = false; V.winnerAnim = null;

    runAnimation(room.mode, room);
}

function runAnimation(mode, room) {
    const C = State.controllers[mode];
    const V = State.View;
    const rounds = (C.result && C.result.rounds) || [];
    if (!rounds.length) { finishMatch(mode); return; }

    const FRAME_STEP = mode === 'br' ? 3 : 1;
    const SPIN_MS = mode === 'br' ? 650 : 1300;
    const AIM_TURNS = 3;

    let roundIdx = 0;
    let currentRound = rounds[0];
    let planFrame = 0;
    let phase = 'spin';
    let phaseStart = performance.now();
    let spawnStart = performance.now();
    let spawnDone = false;
    let spinStartAngle = 0, spinEndAngle = 0;

    const startRound = (idx) => {
        roundIdx = idx;
        currentRound = rounds[idx];
        if (!currentRound) return;
        planFrame = 0;
        V.zoomT = 1;
        V.puck.trail = [];
        const path = currentRound.path || [];
        V.puck.x = path[0] ? path[0][0] : PVP_WORLD / 2;
        V.puck.y = path[0] ? path[0][1] : PVP_WORLD / 2;
        V.puck.spawn = 0;
        spawnStart = performance.now(); spawnDone = false;

        spinStartAngle = Math.random() * Math.PI * 2;
        let delta = currentRound.angle - spinStartAngle;
        delta = ((delta % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        spinEndAngle = spinStartAngle + AIM_TURNS * Math.PI * 2 + delta;
        V.arrowAngle = spinStartAngle;
        V.spinning = true;
        phase = 'spin';
        V.phase = 'aiming';
        phaseStart = performance.now();
        Sfx.aim();
    };

    const tick = () => {
        const now = performance.now();
        if (!spawnDone) {
            const st = Math.min((now - spawnStart) / 250, 1);
            V.puck.spawn = st;
            if (st >= 1) spawnDone = true;
        }

        if (phase === 'spin') {
            const t = Math.min((now - phaseStart) / SPIN_MS, 1);
            const ease = 1 - Math.pow(1 - t, 3);
            V.arrowAngle = spinStartAngle + (spinEndAngle - spinStartAngle) * ease;
            V.spinning = true;
            if (t >= 1) {
                V.arrowAngle = spinEndAngle;
                phase = 'rolling';
                V.phase = 'rolling';
                V.spinning = false;
                Sfx.throw();
            }
        } else if (phase === 'rolling') {
            const path = currentRound.path || [];
            if (planFrame < path.length) {
                const left = path.length - planFrame;
                V.zoomT = left < 130 ? 1.9 : 1;
                for (let s = 0; s < (left < 130 ? 1 : FRAME_STEP); s++) {
                    if (planFrame >= path.length) break;
                    const pt = path[planFrame];
                    V.puck.x = pt[0]; V.puck.y = pt[1];
                    if (pt[2]) {
                        V.shake.i = 14;
                        burst(pt[0], pt[1], 8);
                        if (s === 0) Sfx.bounce();
                    }
                    if (planFrame % 2 === 0) {
                        V.puck.trail.push({ x: pt[0], y: pt[1] });
                        if (V.puck.trail.length > 22) V.puck.trail.shift();
                        V.puck.rot += 0.35;
                    }
                    planFrame++;
                }
            } else {
                const target = V.players.find(p => p.id === room.players[currentRound.target_idx]?.id) || V.players[currentRound.target_idx];
                if (mode === 'quick') {
                    if (target && !target.win) {
                        target.win = true;
                        burst(target.x, target.y, 80, '255,209,102', 10);
                        Sfx.hit();
                    }
                    uiRenderPlayers();
                    finishMatch(mode);
                    return;
                } else {
                    if (target && !target.out) {
                        target.out = true;
                        burst(target.x, target.y, 40, '255,176,32', 8);
                        Sfx.hit();
                    }
                    uiRenderPlayers();
                    const aliveNow = V.players.filter(p => !p.out);
                    if (aliveNow.length <= 1 || roundIdx >= rounds.length - 1) {
                        finishMatch(mode);
                        return;
                    }
                    const end = currentRound.end || [V.puck.x, V.puck.y];
                    V.puck.x = end[0]; V.puck.y = end[1];
                    startRound(roundIdx + 1);
                }
            }
        }

        if (V.shake.i > 0.1) {
            V.shake.x = (Math.random() - 0.5) * V.shake.i;
            V.shake.y = (Math.random() - 0.5) * V.shake.i;
            V.shake.i *= 0.85;
        } else { V.shake.x = V.shake.y = 0; }

        if (C.state === 'MATCH') C.animId = requestAnimationFrame(tick);
    };

    startRound(0);
    cancelAnimationFrame(C.animId);
    C.animId = requestAnimationFrame(tick);
}

function finishMatch(mode) {
    const C = State.controllers[mode];
    const V = State.View;
    C.state = 'RESULT';
    V.phase = 'finished';
    cancelAnimationFrame(C.animId);

    const winnerIdx = C.result?.winner_idx;
    const winner = C.room?.players?.[winnerIdx];
    if (!winner) {
        core.showToast('Ошибка результата', false);
        C.reset();
        return;
    }
    const isMe = winner.id === State.currentUser;

    V.players.forEach(p => { if (p.id === winner.id) p.win = true; });
    V.winnerAnim = { id: winner.id, start: performance.now() };
    uiRenderPlayers();

    spawnConfetti();
    burst(winner.x || PVP_WORLD / 2, winner.y || PVP_WORLD / 2, 60, '255,209,102', 10);

    if (isMe) { Sfx.win(); core.showToast(`Победа! +${C.result.payout.toFixed(2)} GRAM`, true); }
    else { Sfx.lose(); core.showToast(`Победил ${winner.name}`, false); }

    setTimeout(() => {
        uiShowResult({
            win: isMe,
            bet: C.currentBet,
            payout: isMe ? C.result.payout : 0,
            title: isMe ? 'Победа!' : 'Проигрыш',
            sub: isMe ? 'Выигрыш за вычетом 8% комиссии зачислен' : `Победитель: ${winner.name}`,
            onClose: async () => {
                await core.syncBalance();
                C.reset();
            },
        });
    }, 1600);
}

/* ============ Режим ============ */
function setMode(mode) {
    State.activeMode = mode;
    const mc = document.getElementById('pvp-mode-quick');
    const mb = document.getElementById('pvp-mode-br');
    if (mc) mc.classList.toggle('active', mode === 'quick');
    if (mb) mb.classList.toggle('active', mode === 'br');
    State.View = State.controllers[mode]._view;
    State.View.mode = mode;
    const hint = document.getElementById('pvp-hint');
    if (hint) hint.textContent = PVP_MODES[mode].label + ' · ' + PVP_MODES[mode].hint;
    renderWatcher();
}

/* ============ Публичный API экрана ============ */
export function initPvpScreen() {
    if (!State.canvas) {
        State.canvas = document.getElementById('pvp-canvas');
        if (State.canvas) State.ctx = State.canvas.getContext('2d');
    }

    try {
        const u = core.tg?.initDataUnsafe?.user;
        State.currentUser = u ? String(u.id) : 'me';
    } catch (e) { State.currentUser = 'me'; }

    if (!State.controllers._initialized) {
        State.controllers.quick = createPvPController('quick');
        State.controllers.br = createPvPController('br');
        State.controllers._initialized = true;
    }

    const q = (id) => document.getElementById(id);

    if (!State._listenersBound) {
        State._listenersBound = true;

        q('pvp-mode-quick')?.addEventListener('click', () => setMode('quick'));
        q('pvp-mode-br')?.addEventListener('click', () => setMode('br'));
        q('pvp-queue-btn')?.addEventListener('click', () => {
            const bet = parseFloat(q('pvp-bet-input')?.value || 0.25);
            State.controllers[State.activeMode].joinQueue(bet);
        });
        q('pvp-cancel-btn')?.addEventListener('click', () => State.controllers[State.activeMode].cancelQueue());
        q('pvp-add-bet-btn')?.addEventListener('click', () => {
            const d = parseFloat(q('pvp-addbet-input')?.value || 0.25);
            if (d > 0) State.controllers[State.activeMode].addBet(d);
        });

        document.querySelectorAll('[data-pvp-mult]').forEach(ch => {
            ch.addEventListener('click', () => {
                const inp = q('pvp-bet-input');
                let v = parseFloat(inp?.value || 0.25);
                v *= parseFloat(ch.dataset.pvpMult);
                v = Math.max(PVP_MIN_BET, Math.min(PVP_MAX_BET, +v.toFixed(2)));
                inp.value = v;
            });
        });
    }

    if (!State.renderLoopStarted) {
        State.renderLoopStarted = true;
        const loop = () => {
            drawFrame(performance.now());
            requestAnimationFrame(loop);
        };
        requestAnimationFrame(loop);
    }

    if (!State.watcherTimer) {
        State.watcherTimer = setInterval(async () => {
            const r = await pvpWatch();
            if (!r || r.error) return;
            State.watcherData = r;
            renderWatcher();
        }, 1500);
    }

    setMode(State.activeMode || 'quick');

    const activeC = State.controllers[State.activeMode];
    if (activeC.state === 'QUEUE') {
        uiSetLobby(false); uiSetWaiting(true); uiSetMatch(false); uiSetPlayers(true);
    } else if (activeC.state === 'MATCH' || activeC.state === 'RESULT') {
        uiSetLobby(false); uiSetWaiting(false); uiSetMatch(true); uiSetPlayers(true);
    } else {
        uiSetLobby(true); uiSetWaiting(false); uiSetMatch(false); uiSetPlayers(false);
    }
}

export function resetPvpScreen() {
    // Не сбрасываем — пусть игрок остаётся в очереди
}

export async function loadPvpHistory() {
    const box = document.getElementById('pvp-history-list');
    if (!box) return;
    box.innerHTML = '<div style="text-align:center;color:#7d8a9c;padding:10px;font-size:12px;">Загрузка…</div>';
    const r = await pvpHistory();
    if (!r || r.error) { box.innerHTML = `<div style="color:#fca5a5;padding:10px;">${r?.error || 'Ошибка'}</div>`; return; }
    const h = r.history || [];
    if (!h.length) { box.innerHTML = '<div style="text-align:center;color:#7d8a9c;padding:20px;font-size:12px;">Пока нет игр</div>'; return; }
    box.innerHTML = h.map(g => {
        const win = g.winner_id === parseInt(State.currentUser);
        return `<div class="pvp-hist-row ${win ? 'win' : ''}">
            <div class="pvp-hist-ico">${g.mode === 'br' ? '👑' : '⚡'}</div>
            <div class="pvp-hist-info">
                <div class="pvp-hist-name">${g.winner_name}</div>
                <div class="pvp-hist-meta">${g.mode === 'br' ? 'Битва' : 'Быстрая'} · ${g.players_count} игр. · банк ${g.bank.toFixed(2)} GRAM</div>
            </div>
            <div class="pvp-hist-pay">+${g.payout.toFixed(2)}</div>
        </div>`;
    }).join('');
}

window.initPvpScreen = initPvpScreen;
window.resetPvpScreen = resetPvpScreen;
window.loadPvpHistory = loadPvpHistory;
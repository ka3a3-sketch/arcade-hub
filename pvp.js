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

function esc(s) { return String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'); }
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
    if (G3) { G3.frame(State.View); return; }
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
            <div class="pvp-pl-ava" style="background:${p.color || '#2ea6ff'}">${esc((p.name||'?')[0])}</div>
            <div class="pvp-pl-info">
                <div class="pvp-pl-name">${esc(p.name)}${p.id === State.currentUser ? ' (вы)' : ''}</div>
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

/* ============ 3D-сцена и кат-сцены ============ */
let G3 = null, G3Loading = false;
function load3D() {
    if (G3 || G3Loading || !State.canvas) return;
    G3Loading = true;
    import('https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.module.js')
        .then(T => { G3 = create3D(T, State.canvas); })
        .catch(e => console.warn('3D недоступно, остаётся 2D', e));
}

function create3D(T, old) {
const PI=Math.PI,R=17.5,V=(x,y,z)=>new T.Vector3(x,y,z);
const COL=PLAYER_COLORS;
const box=document.createElement('div');
box.style.cssText='position:relative;width:100%;aspect-ratio:1/1;border-radius:20px;overflow:hidden;flex-shrink:0';
old.parentNode.insertBefore(box,old); old.style.display='none';
const ren=new T.WebGLRenderer({antialias:true});ren.setPixelRatio(Math.min(window.devicePixelRatio||1,2));
ren.shadowMap.enabled=true;ren.domElement.style.cssText='display:block;width:100%;height:100%';box.appendChild(ren.domElement);
const div=css=>{const d=document.createElement('div');d.style.cssText='position:absolute;left:0;right:0;pointer-events:none;'+css;box.appendChild(d);return d};
const bars=[div('top:0;height:0;background:#000;transition:height .5s'),div('bottom:0;height:0;background:#000;transition:height .5s')];
const cap=div('bottom:12%;text-align:center;color:#fff;font:900 24px system-ui;text-shadow:0 0 12px #000,0 0 24px #3cf;padding:0 8px');
box.addEventListener('click',()=>State.View.skipIntro?.());
const scene=new T.Scene();scene.fog=new T.Fog('#0a1638',60,130);
const cam=new T.PerspectiveCamera(55,1,.1,300),look=V(0,0,0);
const mat=(c,o={})=>new T.MeshStandardMaterial(Object.assign({color:c,roughness:.55},o));
function mesh(g,m,p,x=0,y=0,z=0){const o=new T.Mesh(g,m);o.position.set(x,y,z);o.castShadow=true;p.add(o);return o}
const ball=(r,m,p,x,y,z,sx=1,sy=1,sz=1)=>{const o=mesh(new T.SphereGeometry(r,24,18),m,p,x,y,z);o.scale.set(sx,sy,sz);return o};
const cyl=(a,b,h,m,p,x,y,z,s=32)=>mesh(new T.CylinderGeometry(a,b,h,s),m,p,x,y,z);
const ring=(r,t,c,y,p=scene)=>{const o=mesh(new T.TorusGeometry(r,t,10,128),new T.MeshBasicMaterial({color:c}),p,0,y,0);o.rotation.x=PI/2;return o};

/* свет, небо */
scene.add(new T.HemisphereLight('#bfe4ff','#16224a',.75));
const sun=new T.DirectionalLight('#fff',.85);sun.position.set(12,25,10);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);
Object.assign(sun.shadow.camera,{left:-18,right:18,top:18,bottom:-18});scene.add(sun);
const sky=new T.ShaderMaterial({side:T.BackSide,fog:false,uniforms:{t:{value:0}},
 vertexShader:'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:`varying vec3 p;uniform float t;void main(){vec3 d=normalize(p);
 vec3 c=mix(vec3(.04,.09,.22),vec3(.01,.02,.08),max(d.y,0.));float a=atan(d.z,d.x);
 float w=d.y-.28-.08*sin(a*3.+t*.3)-.04*sin(a*7.-t*.5);
 float g=exp(-w*w*90.)*(.6+.4*sin(a*24.+t));c+=g*mix(vec3(.1,.9,.6),vec3(.5,.3,1.),.5+.5*sin(a*2.));
 gl_FragColor=vec4(c,1.);}`});
scene.add(new T.Mesh(new T.SphereGeometry(150,32,24),sky));

/* арена, горы, трибуны */
mesh(new T.BoxGeometry(25,2,25),mat('#153066'),scene,0,-1.06,0).receiveShadow=true;
mesh(new T.BoxGeometry(24,.1,24),mat('#cfeeff',{roughness:.15,metalness:.25}),scene,0,-.05,0).receiveShadow=true;
[-1,1].forEach(s=>{const m=mat('#2fd8ff',{emissive:'#1590c0'});mesh(new T.BoxGeometry(25,.6,.4),m,scene,0,.25,s*12.3);mesh(new T.BoxGeometry(.4,.6,25),m,scene,s*12.3,.25,0)});
for(let i=0;i<30;i++){const a=i/30*PI*2,r=55+Math.random()*25,h=12+Math.random()*20;
 cyl(0,h*.7,h,mat('#24427c',{flatShading:true}),scene,Math.cos(a)*r,h/2-8,Math.sin(a)*r,6);
 cyl(0,h*.21,h*.3,mat('#e8f6ff',{flatShading:true}),scene,Math.cos(a)*r,h*.85-8+.05,Math.sin(a)*r,6)}
const crowd=new T.InstancedMesh(new T.SphereGeometry(.38,8,8),mat('#fff'),360),fans=[],M=new T.Matrix4();
for(let i=0;i<360;i++){const row=i%3,a=Math.floor(i/3)/120*PI*2,r=R+2.6+row*1.3;
 fans.push([Math.cos(a)*r,row*.8,Math.sin(a)*r,Math.random()*6]);crowd.setColorAt(i,new T.Color(COL[i*7%6]))}
scene.add(crowd);
for(let i=0;i<3;i++){const o=mesh(new T.RingGeometry(R+2+i*1.3,R+3.3+i*1.3,96),mat('#1b326b',{side:T.DoubleSide}),scene,0,i*.8-.5,0);o.rotation.x=-PI/2}
for(let i=0;i<6;i++){const a=i/6*PI*2+.4,x=Math.cos(a)*26,z=Math.sin(a)*26;
 cyl(.15,.25,9,mat('#9fc4ee'),scene,x,4,z,8);ball(.6,new T.MeshBasicMaterial({color:'#fff6d5'}),scene,x,8.7,z)}
const sg=new T.BufferGeometry(),sp=new Float32Array(2400);for(let i=0;i<2400;i++)sp[i]=(Math.random()-.5)*60;
sg.setAttribute('position',new T.BufferAttribute(sp,3));
const snow=new T.Points(sg,new T.PointsMaterial({color:'#fff',size:.12,transparent:true,opacity:.8}));snow.position.y=14;scene.add(snow);

/* пингвин-хоккеист */
function penguin(color){
 const g=new T.Group(),k=mat('#141c36'),w=mat('#f4f9ff'),o=mat('#ff9d1f'),c=mat(color,{emissive:color,emissiveIntensity:.18});
 ball(.8,k,g,0,1,0,1,1.25,.95);ball(.65,w,g,0,.9,.28,1,1.15,.85);ball(.58,k,g,0,2.15,0);
 [-1,1].forEach(s=>{ball(.19,w,g,s*.21,2.25,.45);ball(.09,k,g,s*.21,2.25,.62);ball(.3,o,g,s*.33,.12,.25,1,.4,1.5)});
 const beak=mesh(new T.ConeGeometry(.17,.45,16),o,g,0,2.05,.7);beak.rotation.x=PI/2;
 const sc=mesh(new T.TorusGeometry(.52,.15,10,32),c,g,0,1.72,0);sc.rotation.x=PI/2;
 cyl(.45,.55,.3,c,g,0,2.66,0);ball(.17,w,g,0,2.92,0);
 [-1,1].forEach(s=>{const a=ball(.25,k,g,s*.82,1.15,.05,.5,1.9,.8);a.rotation.z=s*.45});
 const st=new T.Group();st.position.set(.9,1.3,.25);g.add(st);
 cyl(.06,.06,1.6,mat('#c98f52'),st,0,-.5,.25,8).rotation.x=-.4;mesh(new T.BoxGeometry(.55,.16,.14),c,st,-.18,-1.24,.56);
 g.userData.stick=st;return g}

const to3=(x,y,h=0)=>V((x-PVP_WORLD/2)*.03,h,(y-PVP_WORLD/2)*.03);
const puck=new T.Group();cyl(.75,.75,.4,mat('#0b1020',{metalness:.5}),puck,0,.22,0);ring(.77,.06,'#4ef0ff',.42,puck);
const pl=new T.PointLight('#4ef0ff',1.5,8);pl.position.y=1.2;puck.add(pl);scene.add(puck);
const arrow=new T.Group();const am=new T.MeshBasicMaterial({color:'#ffd166'});
mesh(new T.BoxGeometry(3,.1,.25),am,arrow,2.4,0,0);mesh(new T.ConeGeometry(.55,1.1,16),am,arrow,4.4,0,0).rotation.z=-PI/2;scene.add(arrow);
const ref=penguin('#ff2d2d');scene.add(ref);
const zones=new T.Group();scene.add(zones);let zoneKey='';
const gold=mat('#ffd35a',{metalness:.8,roughness:.25,emissive:'#7a5200'});
const cup=new T.Group();cyl(.55,.25,.8,gold,cup,0,.9,0);cyl(.1,.1,.4,gold,cup,0,.35,0);cyl(.4,.45,.2,gold,cup,0,.1,0);scene.add(cup);
const conf=[...Array(220)].map((_,i)=>mesh(new T.PlaneGeometry(.25,.35),new T.MeshBasicMaterial({color:COL[i%COL.length],side:T.DoubleSide}),scene));
const actors=new Map();let time=0,last=0,width=0,outText='',outUntil=0,won=null;

function sync(S){
    const key=S.zoneGeom.map(z=>z.color+z.poly.map(p=>(p.x|0)+','+(p.y|0)).join()+z.player.out+z.player.win).join('|');
    if(key!==zoneKey){zoneKey=key;
        zones.children.forEach(m=>{m.geometry.dispose();m.material.dispose()});zones.clear();
        S.zoneGeom.forEach(z=>{const sh=new T.Shape(z.poly.map(p=>{const q=to3(p.x,p.y);return new T.Vector2(q.x,-q.z)}));
            const m=new T.Mesh(new T.ShapeGeometry(sh),new T.MeshBasicMaterial({color:z.player.out?'#223':z.color,transparent:true,opacity:z.player.win?.75:.35,depthWrite:false}));
            m.rotation.x=-PI/2;m.position.y=.03;zones.add(m)});
    }
    const ids=new Set(S.players.map(p=>String(p.id)));
    actors.forEach((a,id)=>{if(!ids.has(id)){scene.remove(a.g);actors.delete(id)}});
    S.players.forEach(p=>{const id=String(p.id);let a=actors.get(id);
        if(a&&a.color!==p.color){scene.remove(a.g);a=null}
        if(!a){a={g:penguin(p.color),color:p.color,outAt:0};scene.add(a.g);actors.set(id,a)}
        const pos=to3(p.x??400,p.y??400);pos.addScaledVector(pos.clone().normalize(),1.3);
        a.g.position.copy(pos);a.g.lookAt(0,0,0);a.g.scale.setScalar(1);
        if(p.out){if(!a.outAt){a.outAt=time;outText=p.name+' вылетает!';outUntil=time+1.5}
            const u=Math.min((time-a.outAt)/1.2,1);a.g.position.y=u*u*14;a.g.rotation.y+=u*20;a.g.scale.setScalar(1-u)}
        else a.outAt=0;
    });
}

function frame(S){
    const now=performance.now(),dt=Math.min((now-last)/1000,.05)||0;last=now;
    const w=box.clientWidth;if(!w)return;
    if(w!==width){width=w;ren.setSize(w,w,false)}
    time+=dt;sky.uniforms.t.value=time;sync(S);
    const at=to3(S.puck.x,S.puck.y),ang=S.arrowAngle,dir=V(Math.cos(ang),0,Math.sin(ang));
    puck.position.copy(at);puck.rotation.y=S.puck.rot;puck.scale.setScalar(Math.max(.01,S.puck.spawn??1));
    const aiming=S.phase==='aiming';
    arrow.visible=ref.visible=aiming;
    if(aiming){arrow.position.set(at.x,.6,at.z);arrow.rotation.y=-ang;
        ref.position.copy(at).addScaledVector(dir,-2.2);ref.lookAt(at.x+dir.x*9,0,at.z+dir.z*9);ref.translateX(-.8);
        ref.userData.stick.rotation.x=Math.sin(time*6)*.6+.6}

    let pos=V(Math.sin(time*.12)*28,21,Math.cos(time*.12)*28),tgt=V(0,-2,0),text='',cine=false;
    const champ=S.winnerAnim&&actors.get(String(S.winnerAnim.id));
    if(S.phase==='intro'){
        cine=true;const e=(now-S.introStart)/1000,i=Math.floor((e-2)/.9),p=S.players[i];
        if(e<2){const u=e/2;pos=V(-35+55*u,24-12*u,35-10*u);tgt=V(0,1,0);text=S.mode==='br'?'Королевская битва':'Ледовый поединок'}
        else if(p){const a=actors.get(String(p.id));pos=a.g.position.clone().multiplyScalar(.5).add(V(0,4,0));
            tgt=a.g.position.clone().add(V(0,1.7,0));a.g.position.y=Math.abs(Math.sin((e-2)/.9*PI))*1.1;
            text=p.name+' · '+Math.round((p.chance||0)*100)+'%'}
    }else if(aiming){pos=V(at.x*.4,19,at.z*.4+19);tgt=at}
    else if(S.phase==='rolling'){
        const near=S.zoomT>1;cine=near;
        pos=near?at.clone().add(V(5,6,8)):V(at.x*.4,17,at.z*.4+17);tgt=at;
    }else if(champ){
        cine=true;const m=champ.g,e=(now-S.winnerAnim.start)/1000,c=m.position.clone();
        m.position.y=Math.abs(Math.sin(e*5))*.8;m.rotation.y+=Math.sin(e*2)*.5;
        pos=c.clone().add(V(Math.sin(e*.9)*9,5,Math.cos(e*.9)*9));tgt=c.clone().add(V(0,2.2,0));
        cup.position.set(c.x,m.position.y+3.2,c.z);
        const p=S.players.find(q=>String(q.id)===String(S.winnerAnim.id));text=p?'🏆 '+p.name:'';
        if(won!==S.winnerAnim){won=S.winnerAnim;conf.forEach(f=>f.position.set(c.x+(Math.random()-.5)*12,6+Math.random()*10,c.z+(Math.random()-.5)*12))}
    }
    cup.visible=!!champ;
    conf.forEach(f=>{f.visible=!!champ&&f.position.y>.1;if(f.visible){f.position.y-=dt*3;f.rotation.x+=dt*5;f.rotation.y+=dt*3}});
    const k=Math.min(1,dt*5);cam.position.lerp(pos,k);look.lerp(tgt,k);cam.lookAt(look);
    cap.textContent=time<outUntil?outText:text;
    bars.forEach(b=>b.style.height=cine?'8%':'0');
    fans.forEach((f,i)=>{M.makeTranslation(f[0],f[1]+Math.abs(Math.sin(time*3+f[3]))*.25,f[2]);crowd.setMatrixAt(i,M)});crowd.instanceMatrix.needsUpdate=true;
    for(let i=1;i<2400;i+=3){sp[i]-=dt*1.5;if(sp[i]<-16)sp[i]+=32}sg.attributes.position.needsUpdate=true;
    ren.render(scene,cam);
}
return {frame};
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

    // Вступительная кат-сцена (по клику пропускается)
    const go = () => {
        clearTimeout(timer); V.skipIntro = null;
        if (C.state === 'MATCH' && C.room === room) runAnimation(room.mode, room);
    };
    let timer;
    if (!G3) { go(); return; }
    V.phase = 'intro'; V.introStart = performance.now(); V.skipIntro = go;
    timer = setTimeout(go, 2000 + V.players.length * 900);
}

function runAnimation(mode, room) {
    const C = State.controllers[mode];
    const V = C._view;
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
    const V = C._view;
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
    }, G3 ? 5500 : 1600);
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

    load3D();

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
                <div class="pvp-hist-name">${esc(g.winner_name)}</div>
                <div class="pvp-hist-meta">${g.mode === 'br' ? 'Битва' : 'Быстрая'} · ${g.players_count} игр. · банк ${g.bank.toFixed(2)} GRAM</div>
            </div>
            <div class="pvp-hist-pay">+${g.payout.toFixed(2)}</div>
        </div>`;
    }).join('');
}

window.initPvpScreen = initPvpScreen;
window.resetPvpScreen = resetPvpScreen;
window.loadPvpHistory = loadPvpHistory;
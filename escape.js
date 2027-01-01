// escape.js — 3D версия (Three.js). Физика и расчёт выигрыша прежние.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';
import { tg, score, updateBalance, addCashback, isDemoMode, showToast, initials } from './core.js';

const canvas = document.getElementById('escapeCanvas');
const betInput = document.getElementById('escapeBetInput');
const btn = document.getElementById('escapeActionBtn');
const balanceEl = document.getElementById('escapeBalanceDisplay');

const W = 380, H = 420, CX = W / 2, CY = 160;
const RING_RADIUS = 100, BALL_RADIUS = 12;
const GAP_START = -2.7, GAP_END = -2.1;
const FLOOR = CY - (H - 65);           // уровень посадки в 3D
const INTRO = 1.5, STEP = 1 / 60;

let gameState = 'IDLE', mult = 0, bet = 0.1, isEscaped = false;
let ball = { x: CX, y: CY, vx: 0, vy: 0 }, ringRotation = 0;
let running = false, last = 0, acc = 0, clock = 0;
let sceneT = 0, escapeT = 0, endT = 0, shake = 0, flash = 0, win = false, winAmount = 0;

const haptic = s => tg?.HapticFeedback?.impactOccurred(s);
const X = x => x - CX, Y = y => CY - y; // игровые координаты -> 3D

const avatar = new Image();
const photo = window.Telegram?.WebApp?.initDataUnsafe?.user?.photo_url;
if (photo) avatar.src = photo;

// ===== СЦЕНА =====
let renderer, scene, camera, ui, ctx, ring, hero, halo, orbit, stars, winPad, losePad, ringLight;
const sparks = [];
const camPos = new THREE.Vector3(0, -30, 700), camLook = new THREE.Vector3(0, -50, 0);

const mat = (color, glow = 0, metal = 0.7) => new THREE.MeshStandardMaterial({
    color, emissive: color, emissiveIntensity: glow, metalness: metal, roughness: 0.28 });

function add(geo, material, x = 0, y = 0, z = 0, parent = scene) {
    const m = new THREE.Mesh(geo, material);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
}

function glowSprite(color, size, parent = scene) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, color); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c),
        blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    s.scale.set(size, size, 1);
    parent.add(s);
    return s;
}

function buildPad(x, color, danger) {
    const g = new THREE.Group(); g.position.set(x, FLOOR - 12, 0); scene.add(g);
    add(new THREE.BoxGeometry(180, 16, 90), mat(0x1b2038), 0, -4, 0, g);
    add(new THREE.BoxGeometry(172, 3, 82), mat(color, 0.55), 0, 5, 0, g);
    if (danger) {
        for (let i = -3; i <= 3; i++) for (const z of [-22, 22])
            add(new THREE.ConeGeometry(6, 18, 6), mat(0xff3b5c, 0.5), i * 23, 14, z, g);
    } else {
        for (const r of [28, 48]) add(new THREE.TorusGeometry(r, 2, 8, 48), mat(color, 1), 0, 8, 0, g).rotation.x = Math.PI / 2;
    }
    const beam = add(new THREE.CylinderGeometry(55, 70, 130, 32, 1, true), new THREE.MeshBasicMaterial({
        color, transparent: true, opacity: 0.07, side: THREE.DoubleSide, depthWrite: false,
        blending: THREE.AdditiveBlending }), 0, 72, 0, g);
    return { beam };
}

function initScene() {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(W, H, false);
    Object.assign(canvas.style, { width: '100%', maxWidth: W + 'px', height: 'auto', aspectRatio: `${W}/${H}` });

    ui = document.createElement('canvas');
    ui.width = W * 2; ui.height = H * 2;
    ui.style.cssText = 'position:absolute;pointer-events:none';
    if (getComputedStyle(canvas.parentElement).position === 'static') canvas.parentElement.style.position = 'relative';
    canvas.after(ui);
    ctx = ui.getContext('2d'); ctx.scale(2, 2);

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x070a1c);
    scene.fog = new THREE.Fog(0x070a1c, 700, 1500);
    camera = new THREE.PerspectiveCamera(35, W / H, 1, 3000);

    scene.add(new THREE.HemisphereLight(0xaac4ff, 0x1a0f30, 1.4));
    const sun = new THREE.DirectionalLight(0xffffff, 2); sun.position.set(-200, 300, 400); scene.add(sun);
    ringLight = new THREE.PointLight(0x7b61ff, 3, 400, 0); ringLight.position.set(0, 0, 70); scene.add(ringLight);

    // Космос: звёзды и планета
    const p = [];
    for (let i = 0; i < 600; i++) p.push((Math.random() - .5) * 1400, (Math.random() - .5) * 1400, -150 - Math.random() * 700);
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xcfe0ff, size: 2.5 })); scene.add(stars);
    add(new THREE.SphereGeometry(150, 48, 32), mat(0x3a2a7a, 0.15, 0.2), 230, 180, -600);
    add(new THREE.TorusGeometry(215, 6, 8, 96), mat(0xff9d5c, 0.4), 230, 180, -600).rotation.x = 1.25;

    // Реактор-кольцо с выходом
    ring = new THREE.Group(); scene.add(ring);
    const arc = Math.PI * 2 - (GAP_END - GAP_START);
    add(new THREE.TorusGeometry(RING_RADIUS + 5, 7, 20, 120, arc), mat(0x39406b), 0, 0, 0, ring);
    add(new THREE.TorusGeometry(RING_RADIUS, 2, 10, 120, arc), mat(0x7b61ff, 1.3), 0, 0, 7, ring);
    for (let i = 0; i <= 14; i++) {
        const a = arc * i / 14, end = i === 0 || i === 14;
        const b = add(new THREE.BoxGeometry(end ? 24 : 12, 10, end ? 28 : 20), mat(end ? 0xffd36b : 0x555e99, end ? .9 : 0),
            Math.cos(a) * (RING_RADIUS + 9), Math.sin(a) * (RING_RADIUS + 9), 0, ring);
        b.rotation.z = a;
    }

    // Капсула игрока
    hero = new THREE.Group(); scene.add(hero);
    add(new THREE.SphereGeometry(BALL_RADIUS, 32, 24), mat(0xe8ecff, 0.15), 0, 0, 0, hero);
    orbit = add(new THREE.TorusGeometry(BALL_RADIUS + 5, 1.6, 8, 40), mat(0x4be3ff, 1.2), 0, 0, 0, hero);
    halo = glowSprite('rgba(123,97,255,.8)', 70, hero);

    winPad = buildPad(-95, 0x19e59a, false);
    losePad = buildPad(95, 0xff3b5c, true);

    for (let i = 0; i < 90; i++) {
        const m = add(new THREE.OctahedronGeometry(3), new THREE.MeshBasicMaterial({ color: 0xffffff }));
        m.visible = false; sparks.push({ m, v: new THREE.Vector3(), life: 0 });
    }
}

function burst(x, y, color, count) {
    for (const s of sparks) {
        if (count <= 0) break;
        if (s.life > 0) continue;
        count--; s.life = 1; s.m.visible = true; s.m.material.color.set(color);
        s.m.position.set(X(x), Y(y), 0);
        s.v.randomDirection().multiplyScalar(2 + Math.random() * 4);
    }
}

// ===== ИНТЕРФЕЙС =====
export function updateEscapeBalanceUI() {
    if (balanceEl) balanceEl.innerText = `${score.toFixed(2)} ${isDemoMode ? 'DEMO' : 'GRAM'}`;
}

window.multiplyEscapeBet = function(factor) {
    if (gameState === 'PLAYING' || !betInput) return;
    betInput.value = Math.max(0.1, parseFloat((parseFloat(betInput.value || 0.1) * factor).toFixed(2)));
    haptic('light');
};

window.maxEscapeBet = function() {
    if (gameState === 'PLAYING' || !betInput) return;
    if (score < 0.1) return showToast('Мин. ставка 0.10!', false);
    betInput.value = parseFloat(score.toFixed(2));
    haptic('light');
};

function setButton(playing) {
    if (!btn) return;
    btn.innerText = playing ? 'В ИГРЕ...' : 'ИГРАТЬ';
    Object.assign(btn.style, {
        background: playing ? '#1E2027' : 'linear-gradient(135deg,#10B981,#059669)',
        color: playing ? '#8E9299' : '#fff',
        boxShadow: playing ? 'none' : '0 6px 18px rgba(16,185,129,.35)',
        pointerEvents: playing ? 'none' : 'auto' });
}

export function resetEscapeVisuals() {
    if (!canvas) return;
    if (!renderer) initScene();
    if (gameState !== 'PLAYING') { // не обрываем идущий раунд
        gameState = 'IDLE'; mult = 0; isEscaped = false;
        ball = { x: CX, y: CY, vx: 0, vy: 0 };
    }
    updateEscapeBalanceUI();
    if (!running) { running = true; requestAnimationFrame(loop); }
}

window.startEscapeGame = function() {
    if (gameState === 'PLAYING' || !betInput) return;
    const value = parseFloat(parseFloat(betInput.value || 0.1).toFixed(2));
    if (!(value >= 0.1)) return showToast('Мин. ставка 0.10!', false);
    if (score < value) return showToast('Недостаточно средств!', false);

    bet = value;
    updateBalance(score - bet);
    updateEscapeBalanceUI();
    addCashback(bet * 0.15);

    gameState = 'PLAYING'; mult = 0; isEscaped = false;
    sceneT = escapeT = endT = 0;
    ball.x = CX + (Math.random() - 0.5) * 10;
    ball.y = CY + (Math.random() - 0.5) * 10;
    const angle = Math.random() * Math.PI * 2, speed = 9 + Math.random() * 2.5;
    ball.vx = Math.cos(angle) * speed;
    ball.vy = Math.sin(angle) * speed;
    setButton(true);
    haptic('medium');
};

// ===== ФИЗИКА (60 шагов в секунду на любом экране) =====
function updatePhysics() {
    ball.x += ball.vx; ball.y += ball.vy;
    const dx = ball.x - CX, dy = ball.y - CY, dist = Math.hypot(dx, dy);
    const nx = dx / dist, ny = dy / dist;

    if (!isEscaped) {
        if (dist + BALL_RADIUS < RING_RADIUS) return;
        let a = Math.atan2(dy, dx) - ringRotation;
        while (a <= -Math.PI) a += Math.PI * 2;
        while (a > Math.PI) a -= Math.PI * 2;

        if (a >= GAP_START && a <= GAP_END) {
            isEscaped = true; flash = 1;
            burst(ball.x, ball.y, 0xffd36b, 30);
            haptic('heavy');
        } else {
            const dot = ball.vx * nx + ball.vy * ny;
            const rvx = ball.vx - 2 * dot * nx, rvy = ball.vy - 2 * dot * ny;
            const speed = Math.hypot(rvx, rvy);
            const na = Math.atan2(rvy, rvx) + (Math.random() - 0.5) * 0.45;
            ball.vx = Math.cos(na) * speed; ball.vy = Math.sin(na) * speed;
            ball.x = CX + nx * (RING_RADIUS - BALL_RADIUS - 1.5);
            ball.y = CY + ny * (RING_RADIUS - BALL_RADIUS - 1.5);
            mult += 0.1; shake = 4; flash = 0.6;
            burst(ball.x, ball.y, 0x9fdcff, 6);
            haptic('light');
        }
        return;
    }

    ball.vy += 0.35;
    if (ball.x - BALL_RADIUS < 0) { ball.x = BALL_RADIUS; ball.vx *= -0.7; }
    else if (ball.x + BALL_RADIUS > W) { ball.x = W - BALL_RADIUS; ball.vx *= -0.7; }

    if (dist - BALL_RADIUS <= RING_RADIUS && dist > RING_RADIUS - BALL_RADIUS * 2) {
        const dot = ball.vx * nx + ball.vy * ny;
        if (dot < 0) {
            ball.vx -= 2 * dot * nx; ball.vy -= 2 * dot * ny;
            ball.x = CX + nx * (RING_RADIUS + BALL_RADIUS + 1);
            ball.y = CY + ny * (RING_RADIUS + BALL_RADIUS + 1);
        }
    }
    if (ball.y + BALL_RADIUS >= H - 65) { ball.y = H - 65 - BALL_RADIUS; finishRound(); }
}

function finishRound() {
    gameState = 'FINISHED';
    win = ball.x < CX;
    winAmount = win ? bet * mult : 0;
    if (winAmount > 0) updateBalance(score + winAmount);
    updateEscapeBalanceUI();
    burst(ball.x, ball.y, win ? 0x19e59a : 0xff3b5c, 60);
    shake = win ? 6 : 16;
    tg?.HapticFeedback?.notificationOccurred(win ? 'success' : 'error');
    setButton(false);
}

// ===== КАДР, КАМЕРА, КАТ-СЦЕНЫ =====
function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min((now - (last || now)) / 1000, 0.1); last = now; clock += dt;

    const playing = gameState === 'PLAYING';
    const intro = playing && sceneT < INTRO;
    if (playing) sceneT += dt;
    if (isEscaped && playing) escapeT += dt;
    if (gameState === 'FINISHED') endT += dt;

    const slow = isEscaped && escapeT < 0.9 ? 0.3 : 1; // замедление при побеге
    acc += dt * slow;
    while (acc >= STEP) {
        acc -= STEP;
        ringRotation = (ringRotation + 0.025) % (Math.PI * 2);
        if (gameState === 'PLAYING' && !intro) updatePhysics();
    }
    if (gameState === 'IDLE') { ball.x = CX; ball.y = CY + Math.sin(clock * 2.5) * 6; }

    const bx = X(ball.x), by = Y(ball.y);
    hero.position.set(bx, by, 0);
    orbit.rotation.set(clock * 3, clock * 2, 0);
    ring.rotation.z = -(GAP_START + ringRotation);
    stars.rotation.z = clock * 0.01;
    winPad.beam.material.opacity = gameState === 'FINISHED' && win ? 0.35 : 0.07;
    losePad.beam.material.opacity = gameState === 'FINISHED' && !win ? 0.35 : 0.07;
    flash = Math.max(0, flash - dt * 3);
    ringLight.intensity = 3 + flash * 8;

    for (const s of sparks) {
        if (s.life <= 0) continue;
        s.life -= dt * 1.2; s.v.y -= 0.12;
        s.m.position.add(s.v); s.m.scale.setScalar(Math.max(0.01, s.life));
        s.m.visible = s.life > 0;
    }

    // Режиссура камеры
    const pos = new THREE.Vector3(Math.sin(clock * 0.5) * 25, -30, 700);
    const look = new THREE.Vector3(0, -50, 0);
    if (intro) { // облёт: крупный план капсулы и отъезд
        const k = THREE.MathUtils.smoothstep(sceneT / INTRO, 0.25, 1);
        pos.lerpVectors(new THREE.Vector3(Math.cos(sceneT * 2) * 130, 50, 140), pos.clone(), k);
        look.lerpVectors(new THREE.Vector3(bx, by, 0), look.clone(), k);
    } else if (playing && isEscaped && escapeT < 1.3) { // побег
        pos.set(bx * 0.6 + 90, by + 30, 330); look.set(bx, by, 0);
    } else if (gameState === 'FINISHED' && endT < 1.8) { // посадка
        pos.set(bx + Math.sin(endT) * 120, FLOOR + 90, 370); look.set(bx, FLOOR + 30, 0);
    }
    const ease = 1 - Math.exp(-dt * 6);
    camPos.lerp(pos, ease); camLook.lerp(look, ease);
    camera.position.copy(camPos);
    shake *= Math.exp(-dt * 8);
    camera.position.x += (Math.random() - 0.5) * shake;
    camera.position.y += (Math.random() - 0.5) * shake;
    camera.lookAt(camLook);
    renderer.render(scene, camera);
    drawUI(intro);
}

function project(x, y, z) {
    const v = new THREE.Vector3(x, y, z).project(camera);
    return { x: (v.x + 1) * W / 2, y: (1 - v.y) * H / 2 };
}

function text(str, x, y, size, color) {
    ctx.font = `800 ${size}px -apple-system, "Segoe UI", sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = color; ctx.shadowColor = 'rgba(0,0,0,.8)'; ctx.shadowBlur = 10;
    ctx.fillText(str, x, y);
    ctx.shadowBlur = 0;
}

function drawUI(intro) {
    Object.assign(ui.style, { left: canvas.offsetLeft + 'px', top: canvas.offsetTop + 'px',
        width: canvas.offsetWidth + 'px', height: canvas.offsetHeight + 'px' });
    ctx.clearRect(0, 0, W, H);

    const c = project(0, 0, 0);
    if (!intro) text(mult.toFixed(2) + 'x', c.x, c.y, 46 + flash * 8, '#fff');
    for (const [x, label, color] of [[-95, 'WIN', '#19e59a'], [95, 'LOSE', '#ff3b5c']]) {
        const p = project(x, FLOOR - 16, 46);
        text(label, p.x, p.y, 15, color);
    }

    // Аватар на капсуле (2D-слой: Telegram CDN не отдаёт CORS для WebGL)
    const b = project(X(ball.x), Y(ball.y), BALL_RADIUS);
    const e = project(X(ball.x) + BALL_RADIUS, Y(ball.y), BALL_RADIUS);
    const r = Math.hypot(e.x - b.x, e.y - b.y) * 0.85;
    ctx.save(); ctx.beginPath(); ctx.arc(b.x, b.y, r, 0, Math.PI * 2); ctx.clip();
    if (avatar.complete && avatar.naturalWidth) ctx.drawImage(avatar, b.x - r, b.y - r, r * 2, r * 2);
    else {
        ctx.fillStyle = '#7b61ff'; ctx.fillRect(b.x - r, b.y - r, r * 2, r * 2);
        text(initials || 'U', b.x, b.y, r, '#fff');
    }
    ctx.restore();

    // Киношные полосы и титры
    const movie = intro || (gameState === 'PLAYING' && isEscaped && escapeT < 1.3);
    if (movie) {
        ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, 34); ctx.fillRect(0, H - 34, W, 34);
        text(intro ? (sceneT < 1 ? 'Запуск реактора' : 'Вперёд!') : 'Побег!', CX, 66, 24, '#ffd36b');
    }
    if (gameState === 'FINISHED') {
        const k = Math.min(1, endT * 3);
        ctx.globalAlpha = k;
        text(win ? 'Победа!' : 'Крушение', CX, 62, 28 + 8 * k, win ? '#19e59a' : '#ff3b5c');
        if (win) text(`+${winAmount.toFixed(2)} ${isDemoMode ? 'DEMO' : 'GRAM'}`, CX, 100, 22, '#fff');
        ctx.globalAlpha = 1;
    }
}

resetEscapeVisuals();

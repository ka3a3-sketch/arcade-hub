// --- START OF FILE iceUpgrade.js ---
import { tg, score, updateBalance, addCashback, isDemoMode, showToast, apiCall, showResult } from './core.js';

const upgradeCanvas = document.getElementById('upgradeCanvas');
const upgradeCtx = upgradeCanvas ? upgradeCanvas.getContext('2d') : null;
const upgradeBetInput = document.getElementById('upgradeBetInput');
const upgradeChanceRange = document.getElementById('upgradeChanceRange');
const upgradeChanceVal = document.getElementById('upgradeChanceVal');
const upgradeMultVal = document.getElementById('upgradeMultVal');
const upgradeActionBtn = document.getElementById('upgradeActionBtn');

let upgradeState = 'IDLE';
let upgradeChance = 50;
let upgradeMultiplier = 1.96;
let lastBet = 0;

const WORLD_SIZE = 800;
const S_TOTAL = WORLD_SIZE * WORLD_SIZE;

let upgradePuck = { x: -1000, y: -1000, radius: 26, trail: [] };
let upgradeAnimId = null;

let currentZoom = 1.0;
let cameraX = WORLD_SIZE / 2;
let cameraY = WORLD_SIZE / 2;
let screenShake = { x: 0, y: 0, intensity: 0 };

let aimStartTime = 0;
let targetAngle = 0;
let calculatedPath = [];
let currentPlaybackFrame = 0;

const COLOR_USER = '#00f2fe';
const COLOR_BOT = '#ffaa00';

let iceScratches = [];
for (let i = 0; i < 150; i++) {
    iceScratches.push({
        x1: Math.random() * WORLD_SIZE, y1: Math.random() * WORLD_SIZE,
        x2: Math.random() * WORLD_SIZE, y2: Math.random() * WORLD_SIZE,
        a: Math.random() * 0.05
    });
}

let userAvatarImg = new Image();
let isUserAvatarLoaded = false;
let botAvatarImg = new Image();
let isBotAvatarLoaded = false;
botAvatarImg.src = "bot-logo.png";
botAvatarImg.onload = function() { isBotAvatarLoaded = true; if (upgradeState === 'IDLE') redraw(); };

if (tg && tg.initDataUnsafe && tg.initDataUnsafe.user && tg.initDataUnsafe.user.photo_url) {
    userAvatarImg.src = tg.initDataUnsafe.user.photo_url;
    userAvatarImg.onload = function() { isUserAvatarLoaded = true; if (upgradeState === 'IDLE') redraw(); };
}

function syncCanvasSize() {
    if (!upgradeCanvas) return;
    const rect = upgradeCanvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const displaySize = Math.max(rect.width || 360, 320);
    if (upgradeCanvas.width !== displaySize * dpr) {
        upgradeCanvas.width = displaySize * dpr;
        upgradeCanvas.height = displaySize * dpr;
    }
}

function redraw() {
    syncCanvasSize();
    drawFrame(WORLD_SIZE / 2, WORLD_SIZE / 2, 1.0);
}
window.addEventListener('resize', redraw);

window.updateUpgradeChance = function(val) {
    if (upgradeState !== 'IDLE') return;
    let parsedVal = parseInt(val);
    if (parsedVal < 30) parsedVal = 30;
    if (parsedVal > 75) parsedVal = 75;
    upgradeChance = parsedVal;
    if (upgradeChanceRange && upgradeChanceRange.value != upgradeChance) upgradeChanceRange.value = upgradeChance;
    upgradeMultiplier = parseFloat((98 / upgradeChance).toFixed(2));
    if (upgradeChanceVal) upgradeChanceVal.innerText = upgradeChance;
    if (upgradeMultVal) upgradeMultVal.innerText = upgradeMultiplier + 'x';
    redraw();
};

window.multiplyUpgradeBet = function(factor) {
    if (upgradeState !== 'IDLE' || !upgradeBetInput) return;
    let val = parseFloat((parseFloat(upgradeBetInput.value || 0.25) * factor).toFixed(2));
    if (val < 0.25) val = 0.25;
    if (val > 2.0) val = 2.0;
    upgradeBetInput.value = val;
    if (tg && tg.HapticFeedback) tg.HapticFeedback.impactOccurred('light');
};

window.maxUpgradeBet = function() {
    if (upgradeState !== 'IDLE' || !upgradeBetInput) return;
    let maxAllowed = score > 2.0 ? 2.0 : score;
    if (maxAllowed < 0.25) { showToast('Недостаточно средств!', false); return; }
    upgradeBetInput.value = parseFloat(maxAllowed.toFixed(2));
    if (tg && tg.HapticFeedback) tg.HapticFeedback.impactOccurred('light');
};

function getSectorGeometry(chance) {
    const pBot = Math.max(0.01, Math.min(0.99, (100 - chance) / 100));
    const legBot = Math.sqrt(2 * S_TOTAL * pBot);
    const W = WORLD_SIZE, H = WORLD_SIZE;
    const botCentroid = { x: legBot / 3, y: H - legBot / 3 };
    const botRadius = Math.max(22, Math.min(65, legBot * 0.28));
    const greenCentroid = { x: W - (W - legBot * 0.5) * 0.42, y: (H - legBot * 0.5) * 0.42 };
    const lineStart = { x: 0, y: H - legBot };
    const lineEnd = { x: legBot, y: H };
    return { legBot, botCentroid, botRadius, greenCentroid, lineStart, lineEnd };
}

function isPointInBotZone(x, y, legBot) {
    return (x <= legBot && y >= x + WORLD_SIZE - legBot);
}

function simulatePhysicsPath(startX, startY, angle, speed) {
    let path = [];
    let x = startX, y = startY;
    let vx = Math.cos(angle) * speed;
    let vy = Math.sin(angle) * speed;
    let r = 26;
    const FRICTION = 0.985;
    for (let frame = 0; frame < 1000; frame++) {
        vx *= FRICTION; vy *= FRICTION;
        x += vx; y += vy;
        let bounced = false;
        if (x - r < 0) { x = r; vx *= -1; bounced = true; }
        if (x + r > WORLD_SIZE) { x = WORLD_SIZE - r; vx *= -1; bounced = true; }
        if (y - r < 0) { y = r; vy *= -1; bounced = true; }
        if (y + r > WORLD_SIZE) { y = WORLD_SIZE - r; vy *= -1; bounced = true; }
        path.push({ x: x, y: y, bounced: bounced });
        if (Math.hypot(vx, vy) < 0.05) break;
    }
    return path;
}

function findWinningPath(startX, startY, isUserWin) {
    const geo = getSectorGeometry(upgradeChance);
    const MAX_ATTEMPTS = 2000;
    for (let i = 0; i < MAX_ATTEMPTS; i++) {
        let testAngle = Math.random() * Math.PI * 2;
        let testSpeed = 30 + Math.random() * 25;
        let path = simulatePhysicsPath(startX, startY, testAngle, testSpeed);
        let finalPoint = path[path.length - 1];
        let inBotZone = isPointInBotZone(finalPoint.x, finalPoint.y, geo.legBot);
        if (isUserWin && !inBotZone) return { path, angle: testAngle };
        if (!isUserWin && inBotZone) return { path, angle: testAngle };
    }
    return { path: simulatePhysicsPath(startX, startY, 0, 30), angle: 0 };
}

window.startIceUpgrade = async function startIceUpgrade() {
    if (upgradeState !== 'IDLE') return;
    let betVal = parseFloat(parseFloat(upgradeBetInput.value || 0.25).toFixed(2));
    if (betVal < 0.25) betVal = 0.25;
    if (betVal > 2.0) betVal = 2.0;
    upgradeBetInput.value = betVal;
    lastBet = betVal;

    if (score < betVal) { showToast('Недостаточно GRAM на балансе!', false); return; }

    if (upgradeChanceRange) upgradeChanceRange.disabled = true;
    if (upgradeBetInput) upgradeBetInput.disabled = true;
    if (upgradeActionBtn) {
        upgradeActionBtn.innerText = "Подготовка арены...";
        upgradeActionBtn.style.background = "#4b5563";
        upgradeActionBtn.disabled = true;
    }

    let response = await apiCall('/api/upgrade/play', { bet: betVal, chance: upgradeChance, is_demo: isDemoMode });
    if (!response || response.error) {
        showToast(response?.error || "Ошибка соединения", false);
        resetUpgradeVisuals();
        return;
    }

    updateBalance(response.new_balance - response.win_amount);
    addCashback(betVal * 0.15);

    upgradePuck.x = 100 + Math.random() * (WORLD_SIZE - 200);
    upgradePuck.y = 100 + Math.random() * (WORLD_SIZE - 200);
    upgradePuck.trail = [];

    let simulationResult = findWinningPath(upgradePuck.x, upgradePuck.y, response.is_win);
    calculatedPath = simulationResult.path;
    targetAngle = simulationResult.angle;
    currentPlaybackFrame = 0;

    upgradeState = 'AIMING';
    aimStartTime = performance.now();

    if (tg && tg.HapticFeedback) tg.HapticFeedback.impactOccurred('medium');
    cancelAnimationFrame(upgradeAnimId);
    runGameLoop(response);
};

function runGameLoop(serverResponse) {
    if (upgradeState === 'IDLE') return;
    let targetCamX = WORLD_SIZE / 2, targetCamY = WORLD_SIZE / 2, targetCamZoom = 1.0, arrowAngle = null;
    if (upgradeState === 'AIMING') {
        let elapsed = performance.now() - aimStartTime;
        let t = Math.min(elapsed / 3000, 1.0);
        let ease = 1 - Math.pow(1 - t, 4);
        arrowAngle = targetAngle - (Math.PI * 2 * 12) * (1 - ease);
        targetCamX = upgradePuck.x; targetCamY = upgradePuck.y; targetCamZoom = 1.3;
        drawFrame(targetCamX, targetCamY, targetCamZoom, arrowAngle);
        if (t >= 1.0) { upgradeState = 'ROLLING'; if (tg && tg.HapticFeedback) tg.HapticFeedback.impactOccurred('heavy'); }
    } else if (upgradeState === 'ROLLING') {
        if (currentPlaybackFrame < calculatedPath.length) {
            let frameData = calculatedPath[currentPlaybackFrame];
            upgradePuck.x = frameData.x; upgradePuck.y = frameData.y;
            if (frameData.bounced) { screenShake.intensity = 18; iceBurst(frameData.x, frameData.y); if (tg && tg.HapticFeedback) tg.HapticFeedback.impactOccurred('light'); }
            if (currentPlaybackFrame % 2 === 0) { upgradePuck.trail.push({ x: upgradePuck.x, y: upgradePuck.y }); if (upgradePuck.trail.length > 12) upgradePuck.trail.shift(); }
            let framesLeft = calculatedPath.length - currentPlaybackFrame;
            if (framesLeft < 240) { targetCamX = upgradePuck.x; targetCamY = upgradePuck.y; targetCamZoom = 1.6; }
            else { targetCamX = WORLD_SIZE / 2; targetCamY = WORLD_SIZE / 2; targetCamZoom = 1.0; }
            currentPlaybackFrame++;
            drawFrame(targetCamX, targetCamY, targetCamZoom);
        } else { resolveWinner(serverResponse); return; }
    }
    upgradeAnimId = requestAnimationFrame(() => runGameLoop(serverResponse));
}

function resolveWinner(serverResponse) {
    upgradeState = 'FINISHED';
    let currencyName = isDemoMode ? "DEMO" : "GRAM";
    window.dispatchEvent(new CustomEvent('upgrade:end', { detail: { win: serverResponse.is_win, amount: serverResponse.win_amount, mult: upgradeMultiplier, bet: lastBet } }));
    drawFrame(WORLD_SIZE / 2, WORLD_SIZE / 2, 1.0);
    updateBalance(serverResponse.new_balance);

    if (serverResponse.is_win) {
        showToast(`Победа! +${serverResponse.win_amount} ${currencyName}`, true);
        if (tg && tg.HapticFeedback) tg.HapticFeedback.notificationOccurred('success');
        showResult({
            win: true,
            bet: lastBet,
            mult: upgradeMultiplier,
            payout: serverResponse.win_amount,
            name: 'ICE UPGRADE',
            emoji: '❄️',
            sub: 'Выигрыш зачислен на баланс',
            btn1: 'Забрать',
            btn2: null
        });
    } else {
        showToast(`Шайба в зоне бота.`, false);
        if (tg && tg.HapticFeedback) tg.HapticFeedback.notificationOccurred('error');
        showResult({
            win: false,
            bet: lastBet,
            mult: 0,
            payout: 0,
            emoji: '❄️',
            title: 'Проигрыш',
            btn1: 'Продолжить'
        });
    }
    setTimeout(resetUpgradeVisuals, 2500);
}

export function resetUpgradeVisuals() {
    upgradeState = 'IDLE';
    currentZoom = 1.0; cameraX = WORLD_SIZE / 2; cameraY = WORLD_SIZE / 2;
    upgradePuck.x = -1000; upgradePuck.y = -1000; upgradePuck.trail = [];
    if (upgradeChanceRange) upgradeChanceRange.disabled = false;
    if (upgradeBetInput) upgradeBetInput.disabled = false;
    if (upgradeActionBtn) {
        upgradeActionBtn.innerText = "Сделать ставку";
        upgradeActionBtn.style.background = "linear-gradient(135deg, #00f2fe, #4facfe)";
        upgradeActionBtn.disabled = false;
    }
    redraw();
}

/* ===== НОВАЯ ОТРИСОВКА ===== */
const PT = []; let ICE = null, lastPuck = null, puckRot = 0;
window.iceBurst = function(x, y, n = 14, col = '220,245,255', sp = 5) {
    for (let i = 0; i < n; i++) {
        const a = Math.random() * 6.283, v = (.3 + Math.random() * .7) * sp;
        PT.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, l: 30 + Math.random() * 26, m: 56, s: 1.5 + Math.random() * 3.5, c: col });
    }
};
function iceTex() {
    if (ICE) return ICE;
    const S = 2, W = WORLD_SIZE, cv = document.createElement('canvas');
    cv.width = cv.height = W * S;
    const c = cv.getContext('2d'); c.scale(S, S);
    let g = c.createRadialGradient(W * .55, W * .4, 40, W / 2, W / 2, W * .8);
    g.addColorStop(0, '#1e4a78'); g.addColorStop(.55, '#0e2549'); g.addColorStop(1, '#060d22');
    c.fillStyle = g; c.fillRect(0, 0, W, W);
    for (let i = 0; i < 26; i++) {
        const x = Math.random() * W, y = Math.random() * W, r = 60 + Math.random() * 140;
        g = c.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, 'rgba(140,200,255,' + (.04 + Math.random() * .05) + ')');
        g.addColorStop(1, 'rgba(140,200,255,0)');
        c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
    }
    c.lineCap = 'round';
    for (let i = 0; i < 70; i++) {
        const x = Math.random() * W, y = Math.random() * W, a = Math.random() * 6.28, l = 150 + Math.random() * 350;
        c.strokeStyle = 'rgba(220,240,255,' + (.025 + Math.random() * .05) + ')';
        c.lineWidth = .6 + Math.random() * 1.4;
        c.beginPath(); c.moveTo(x, y);
        c.quadraticCurveTo(x + Math.cos(a + .6) * l * .5, y + Math.sin(a + .6) * l * .5, x + Math.cos(a) * l, y + Math.sin(a) * l);
        c.stroke();
    }
    const crack = (x, y, a, l, d) => {
        c.strokeStyle = 'rgba(190,230,255,' + (.1 + d * .04) + ')';
        c.lineWidth = .5 + d * .35;
        c.beginPath(); c.moveTo(x, y);
        let px = x, py = y;
        for (let k = 0; k < 5; k++) {
            a += (Math.random() - .5) * .7;
            px += Math.cos(a) * l / 5; py += Math.sin(a) * l / 5;
            c.lineTo(px, py);
            if (d > 0 && Math.random() < .35) crack(px, py, a + (Math.random() - .5) * 2, l * .5, d - 1);
        }
        c.stroke();
    };
    for (let i = 0; i < 9; i++) crack(Math.random() * W, Math.random() * W, Math.random() * 6.28, 80 + Math.random() * 120, 2);
    for (let i = 0; i < 2600; i++) {
        c.fillStyle = 'rgba(255,255,255,' + Math.random() * .1 + ')';
        c.fillRect(Math.random() * W, Math.random() * W, Math.random() * 1.8, Math.random() * 1.8);
    }
    c.strokeStyle = 'rgba(120,190,255,.14)'; c.lineWidth = 3; c.beginPath(); c.arc(W / 2, W / 2, 96, 0, 7); c.stroke();
    c.fillStyle = 'rgba(120,190,255,.16)'; c.beginPath(); c.arc(W / 2, W / 2, 6, 0, 7); c.fill();
    [[220, 220], [580, 220], [220, 580], [580, 580]].forEach(p => {
        c.fillStyle = 'rgba(120,190,255,.1)'; c.beginPath(); c.arc(p[0], p[1], 11, 0, 7); c.fill();
        c.beginPath(); c.arc(p[0], p[1], 46, 0, 7); c.stroke();
    });
    const fr = (x0, y0, x1, y1, rx, ry, rw, rh) => {
        const q = c.createLinearGradient(x0, y0, x1, y1);
        q.addColorStop(0, 'rgba(200,235,255,.3)'); q.addColorStop(1, 'rgba(200,235,255,0)');
        c.fillStyle = q; c.fillRect(rx, ry, rw, rh);
    };
    fr(0, 0, 0, 70, 0, 0, W, 70); fr(0, W, 0, W - 70, 0, W - 70, W, 70);
    fr(0, 0, 70, 0, 0, 0, 70, W); fr(W, 0, W - 70, 0, W - 70, 0, 70, W);
    return ICE = cv;
}
function userPoly(c, geo) { c.beginPath(); c.moveTo(0, 0); c.lineTo(WORLD_SIZE, 0); c.lineTo(WORLD_SIZE, WORLD_SIZE); c.lineTo(geo.lineEnd.x, WORLD_SIZE); c.lineTo(0, geo.lineStart.y); c.closePath(); }
function botPoly(c, geo) { c.beginPath(); c.moveTo(0, geo.lineStart.y); c.lineTo(geo.lineEnd.x, WORLD_SIZE); c.lineTo(0, WORLD_SIZE); c.closePath(); }
function zones(c, geo, t) {
    const W = WORLD_SIZE;
    c.save(); userPoly(c, geo); c.clip();
    let g = c.createLinearGradient(W, 0, 0, W);
    g.addColorStop(0, 'rgba(60,240,255,.16)'); g.addColorStop(1, 'rgba(60,240,255,.02)');
    c.fillStyle = g; c.fillRect(0, 0, W, W);
    const sx = ((t / 18) % (W * 2.4)) - W * .7;
    g = c.createLinearGradient(sx, 0, sx + 160, 160);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(.5, 'rgba(255,255,255,.07)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, W, W);
    c.restore();
    c.save(); botPoly(c, geo); c.clip();
    c.fillStyle = 'rgba(255,170,0,.17)'; c.fillRect(0, 0, W, W);
    c.strokeStyle = 'rgba(255,176,32,.2)'; c.lineWidth = 7; c.beginPath();
    for (let i = -W; i < W * 2; i += 26) { c.moveTo(i, W); c.lineTo(i + W, 0); }
    c.stroke(); c.restore();
}
function divider(c, geo, t) {
    const a = geo.lineStart, b = geo.lineEnd, dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy), nx = -dy / L, ny = dx / L;
    c.save(); c.globalCompositeOperation = 'lighter';
    c.strokeStyle = 'rgba(255,170,0,.28)'; c.lineWidth = 18; c.lineCap = 'round';
    c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke(); c.restore();
    c.strokeStyle = '#ffb020'; c.lineWidth = 5; c.lineCap = 'round';
    c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
    c.strokeStyle = '#fff3c8'; c.lineWidth = 1.6; c.stroke();
    c.strokeStyle = 'rgba(255,200,90,.6)'; c.lineWidth = 2; c.beginPath();
    const off = (t / 40) % 26;
    for (let d = off; d < L; d += 26) {
        const px = a.x + dx * d / L, py = a.y + dy * d / L;
        c.moveTo(px, py); c.lineTo(px + nx * 9, py + ny * 9);
    }
    c.stroke();
}
function pedestal(c, x, y, r, col, t, rot) {
    c.save(); c.translate(x, y);
    let g = c.createRadialGradient(0, 0, r * .2, 0, 0, r * 1.5);
    g.addColorStop(0, col + '55'); g.addColorStop(1, col + '00');
    c.globalCompositeOperation = 'lighter'; c.fillStyle = g; c.fillRect(-r * 1.5, -r * 1.5, r * 3, r * 3);
    c.globalCompositeOperation = 'source-over';
    g = c.createRadialGradient(0, -r * .3, r * .2, 0, 0, r);
    g.addColorStop(0, '#13213a'); g.addColorStop(1, '#060b16');
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill();
    c.strokeStyle = col; c.lineWidth = 3; c.globalAlpha = .9; c.beginPath(); c.arc(0, 0, r, 0, 7); c.stroke(); c.globalAlpha = 1;
    c.rotate(rot * (t / 1800)); c.lineWidth = 5; c.setLineDash([r * .5, r * .35]); c.strokeStyle = col; c.globalAlpha = .55;
    c.beginPath(); c.arc(0, 0, r + 11, 0, 7); c.stroke();
    c.rotate(-rot * (t / 900)); c.lineWidth = 2; c.setLineDash([6, 10]); c.globalAlpha = .4;
    c.beginPath(); c.arc(0, 0, r + 22, 0, 7); c.stroke(); c.restore();
}
function avatar(c, img, loaded, x, y, r, col, user) {
    c.save(); c.beginPath(); c.arc(x, y, r, 0, 7); c.clip();
    if (loaded && img.complete && img.naturalWidth > 0) c.drawImage(img, x - r, y - r, r * 2, r * 2);
    else {
        let g = c.createLinearGradient(x, y - r, x, y + r);
        g.addColorStop(0, user ? '#14405a' : '#4a3210'); g.addColorStop(1, '#0a1220');
        c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
        c.fillStyle = col; c.globalAlpha = .9;
        if (user) { c.beginPath(); c.arc(x, y - r * .2, r * .3, 0, 7); c.fill(); c.beginPath(); c.ellipse(x, y + r * .72, r * .62, r * .5, 0, Math.PI, 0); c.fill(); }
        else {
            c.beginPath(); c.roundRect(x - r * .5, y - r * .32, r, r * .76, r * .16); c.fill();
            c.fillStyle = '#0a1220'; c.beginPath(); c.arc(x - r * .2, y + r * .02, r * .1, 0, 7); c.arc(x + r * .2, y + r * .02, r * .1, 0, 7); c.fill();
            c.fillRect(x - r * .18, y + r * .22, r * .36, r * .06);
            c.fillStyle = col; c.fillRect(x - r * .03, y - r * .6, r * .06, r * .28);
            c.beginPath(); c.arc(x, y - r * .62, r * .09, 0, 7); c.fill();
        }
        c.globalAlpha = 1;
    }
    const g2 = c.createLinearGradient(x, y - r, x, y + r);
    g2.addColorStop(0, 'rgba(255,255,255,.22)'); g2.addColorStop(.5, 'rgba(255,255,255,0)');
    c.fillStyle = g2; c.fillRect(x - r, y - r, r * 2, r * 2); c.restore();
    c.save(); c.lineWidth = 4; c.strokeStyle = col; c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke(); c.restore();
}
function tag(c, txt, x, y, col) {
    c.save(); c.font = '800 22px system-ui,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    const w = c.measureText(txt).width + 26;
    c.fillStyle = 'rgba(5,10,24,.85)'; c.strokeStyle = col; c.lineWidth = 2;
    c.beginPath(); c.roundRect(x - w / 2, y - 17, w, 34, 17); c.fill(); c.stroke();
    c.fillStyle = '#fff'; c.fillText(txt, x, y + 1); c.restore();
}
function puck3d(c, x, y, r) {
    c.save();
    c.fillStyle = 'rgba(0,0,0,.45)'; c.beginPath(); c.ellipse(x + 5, y + r * .55 + 9, r * .95, r * .62, 0, 0, 7); c.fill();
    let g = c.createLinearGradient(x, y, x, y + r * 1.3);
    g.addColorStop(0, '#2a3550'); g.addColorStop(1, '#080c18');
    c.fillStyle = g; c.beginPath(); c.ellipse(x, y + 8, r, r, 0, 0, 7); c.fill();
    g = c.createRadialGradient(x - r * .35, y - r * .4, r * .1, x, y, r * 1.1);
    g.addColorStop(0, '#8393b3'); g.addColorStop(.35, '#3a4764'); g.addColorStop(1, '#0c1226');
    c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
    c.strokeStyle = '#d6e4f8'; c.lineWidth = 2.4; c.beginPath(); c.arc(x, y, r - 1, 0, 7); c.stroke();
    c.translate(x, y); c.rotate(puckRot);
    c.strokeStyle = 'rgba(180,210,255,.4)'; c.lineWidth = 2; c.beginPath();
    for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; c.moveTo(Math.cos(a) * r * .62, Math.sin(a) * r * .62); c.lineTo(Math.cos(a) * r * .82, Math.sin(a) * r * .82); }
    c.stroke(); c.rotate(-puckRot);
    c.shadowColor = '#3cf0ff'; c.shadowBlur = 18; c.fillStyle = '#3cf0ff';
    c.beginPath(); c.arc(0, 0, r * .34, 0, 7); c.fill(); c.shadowBlur = 0;
    c.fillStyle = '#e8ffff'; c.beginPath(); c.arc(-r * .08, -r * .1, r * .14, 0, 7); c.fill();
    c.strokeStyle = 'rgba(255,255,255,.65)'; c.lineWidth = 3; c.lineCap = 'round';
    c.beginPath(); c.arc(0, 0, r * .9, Math.PI * 1.1, Math.PI * 1.45); c.stroke(); c.restore();
}
function aimer(c, x, y, r, ang, t) {
    c.save(); c.translate(x, y); const p = .7 + .3 * Math.sin(t / 150);
    c.strokeStyle = 'rgba(60,240,255,.4)'; c.lineWidth = 2; c.beginPath();
    for (let i = 0; i < 28; i++) { const a = i * Math.PI / 14, l = i % 7 === 0 ? 10 : 5; c.moveTo(Math.cos(a) * (r + 14), Math.sin(a) * (r + 14)); c.lineTo(Math.cos(a) * (r + 14 + l), Math.sin(a) * (r + 14 + l)); }
    c.stroke(); c.rotate(ang);
    let g = c.createLinearGradient(r, 0, r + 170, 0);
    g.addColorStop(0, 'rgba(60,240,255,.5)'); g.addColorStop(1, 'rgba(60,240,255,0)');
    c.fillStyle = g; c.beginPath(); c.moveTo(r + 4, 0); c.lineTo(r + 170, -34); c.lineTo(r + 170, 34); c.closePath(); c.fill();
    c.shadowColor = '#3cf0ff'; c.shadowBlur = 14 * p;
    c.strokeStyle = '#bffaff'; c.lineWidth = 5; c.lineCap = 'round'; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(r + 14, 0); c.lineTo(r + 54, 0); c.stroke();
    c.beginPath(); c.moveTo(r + 44, -16); c.lineTo(r + 70, 0); c.lineTo(r + 44, 16); c.stroke(); c.restore();
}
function drawFrame(targetCamX, targetCamY, targetZoom = 1.0, arrowAngle = null) {
    if (!upgradeCtx || !upgradeCanvas) return;
    syncCanvasSize();
    const c = upgradeCtx, w = upgradeCanvas.width, h = upgradeCanvas.height, t = performance.now(), W = WORLD_SIZE;
    cameraX += (targetCamX - cameraX) * 0.08;
    cameraY += (targetCamY - cameraY) * 0.08;
    currentZoom += (targetZoom - currentZoom) * 0.05;
    if (screenShake.intensity > 0.1) {
        screenShake.x = (Math.random() - .5) * screenShake.intensity;
        screenShake.y = (Math.random() - .5) * screenShake.intensity;
        screenShake.intensity *= 0.85;
    } else { screenShake.x = 0; screenShake.y = 0; }
    c.clearRect(0, 0, w, h);
    c.save();
    c.beginPath();
    const rb = 28 * (w / 360);
    c.roundRect ? c.roundRect(0, 0, w, h, rb) : c.rect(0, 0, w, h);
    c.clip();
    c.save();
    c.translate(w / 2 + screenShake.x, h / 2 + screenShake.y);
    const bs = w / W;
    c.scale(bs * currentZoom, bs * currentZoom);
    c.translate(-cameraX, -cameraY);
    const geo = getSectorGeometry(upgradeChance);
    c.drawImage(iceTex(), 0, 0, W, W);
    zones(c, geo, t);
    divider(c, geo, t);
    if (upgradeState === 'FINISHED') {
        c.fillStyle = 'rgba(4,8,20,.74)';
        if (!isPointInBotZone(upgradePuck.x, upgradePuck.y, geo.legBot)) botPoly(c, geo); else userPoly(c, geo);
        c.fill();
    }
    pedestal(c, geo.greenCentroid.x, geo.greenCentroid.y, 72, COLOR_USER, t, 1);
    avatar(c, userAvatarImg, isUserAvatarLoaded, geo.greenCentroid.x, geo.greenCentroid.y, 60, COLOR_USER, true);
    pedestal(c, geo.botCentroid.x, geo.botCentroid.y, geo.botRadius + 10, COLOR_BOT, t, -1);
    avatar(c, botAvatarImg, isBotAvatarLoaded, geo.botCentroid.x, geo.botCentroid.y, geo.botRadius, COLOR_BOT, false);
    tag(c, 'ВЫ · ' + upgradeChance + '%', geo.greenCentroid.x, geo.greenCentroid.y + 104, COLOR_USER);
    tag(c, 'БОТ · ' + (100 - upgradeChance) + '%', Math.max(geo.botCentroid.x, 70), Math.min(geo.botCentroid.y + geo.botRadius + 36, W - 26), COLOR_BOT);
    if (upgradeState !== 'IDLE') {
        if (upgradeState === 'ROLLING') {
            const tr = upgradePuck.trail;
            c.save(); c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
            for (let i = 1; i < tr.length; i++) {
                const k = i / tr.length;
                c.strokeStyle = 'rgba(60,240,255,' + k * .55 + ')';
                c.lineWidth = upgradePuck.radius * 1.5 * k;
                c.beginPath(); c.moveTo(tr[i - 1].x, tr[i - 1].y); c.lineTo(tr[i].x, tr[i].y); c.stroke();
            }
            c.restore();
            if (lastPuck && Math.hypot(upgradePuck.x - lastPuck.x, upgradePuck.y - lastPuck.y) > 2) {
                puckRot += .35;
                for (let i = 0; i < 2; i++) PT.push({ x: upgradePuck.x, y: upgradePuck.y, vx: (lastPuck.x - upgradePuck.x) * .08 + (Math.random() - .5) * 2.2, vy: (lastPuck.y - upgradePuck.y) * .08 + (Math.random() - .5) * 2.2, l: 22, m: 22, s: 1.5 + Math.random() * 2.5, c: '200,240,255' });
            }
        }
        lastPuck = { x: upgradePuck.x, y: upgradePuck.y };
        if (upgradeState === 'AIMING' && arrowAngle !== null) aimer(c, upgradePuck.x, upgradePuck.y, upgradePuck.radius, arrowAngle, t);
        puck3d(c, upgradePuck.x, upgradePuck.y, upgradePuck.radius);
    }
    c.save(); c.globalCompositeOperation = 'lighter';
    for (let i = PT.length - 1; i >= 0; i--) {
        const p = PT[i];
        p.x += p.vx; p.y += p.vy; p.vx *= .95; p.vy *= .95; p.l--;
        if (p.l <= 0) { PT.splice(i, 1); continue; }
        const a = p.l / p.m;
        c.fillStyle = 'rgba(' + p.c + ',' + a * .9 + ')';
        c.beginPath(); c.arc(p.x, p.y, p.s * (.3 + a * .7), 0, 7); c.fill();
    }
    c.restore();
    c.restore();
    let g = c.createRadialGradient(w / 2, h / 2, w * .35, w / 2, h / 2, w * .78);
    g.addColorStop(0, 'rgba(2,6,18,0)'); g.addColorStop(1, 'rgba(2,6,18,.55)');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    g = c.createLinearGradient(0, 0, w * .6, h * .6);
    g.addColorStop(0, 'rgba(255,255,255,.07)'); g.addColorStop(.35, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.restore();
}

(function idle() {
    if (upgradeState === 'IDLE' || upgradeState === 'FINISHED') drawFrame(WORLD_SIZE / 2, WORLD_SIZE / 2, 1.0);
    requestAnimationFrame(idle);
})();

/* ===== СЛОЙ ИНТЕРФЕЙСА ===== */
const sp = document.getElementById('spill');
const arena = document.getElementById('arena');
const potWin = document.getElementById('potWin');
const rk = document.getElementById('rk');
const histEl = document.getElementById('hist');
function ui() {
    const range = document.getElementById('upgradeChanceRange');
    const bet = parseFloat(document.getElementById('upgradeBetInput')?.value) || 0.25;
    const v = +range.value;
    range.style.setProperty('--p', ((v - 30) / 45 * 100) + '%');
    if (potWin) potWin.textContent = (bet * 98 / v).toFixed(2);
    if (rk) rk.textContent = 'риск ' + (v < 40 ? 'очень высокий' : v < 50 ? 'высокий' : v < 60 ? 'средний' : 'низкий');
}
const chVal = document.getElementById('upgradeChanceVal');
if (chVal) new MutationObserver(ui).observe(chVal, { childList: true, characterData: true, subtree: true });
const betInp = document.getElementById('upgradeBetInput');
if (betInp) betInp.addEventListener('input', ui);
const chanceInp = document.getElementById('upgradeChanceRange');
if (chanceInp) chanceInp.addEventListener('input', ui);
setInterval(() => {
    const s = upgradeState;
    if (sp) sp.classList.toggle('on', s === 'AIMING' || s === 'ROLLING');
    if (sp) sp.textContent = s === 'AIMING' ? 'ПРИЦЕЛИВАНИЕ…' : 'БРОСОК';
    if (arena && (s === 'AIMING' || s === 'ROLLING')) arena.classList.remove('won', 'lost');
}, 100);
function banner(t, s, c) {
    const b = document.getElementById('banner'); if (!b) return;
    b.querySelector('b').textContent = t;
    b.querySelector('b').style.color = c;
    const x = b.querySelector('span'); x.textContent = s; x.style.setProperty('--c', c);
    b.classList.remove('on'); void b.offsetWidth; b.classList.add('on');
}
window.addEventListener('upgrade:end', e => {
    const d = e.detail;
    if (arena) arena.classList.add(d.win ? 'won' : 'lost');
    iceBurst(upgradePuck.x, upgradePuck.y, 90, d.win ? '60,240,255' : '255,176,32', 9);
    d.win ? banner('ПОБЕДА', '+' + d.amount + ' · x' + d.mult, '#3cf0ff') : banner('ЗОНА БОТА', '−' + (+d.bet).toFixed(2), '#ffb020');
    const h = document.createElement('div');
    h.className = 'iu-hc ' + (d.win ? 'w' : '');
    h.style.setProperty('--c', d.win ? '#3cf0ff' : '#ffb020');
    h.textContent = d.win ? 'x' + d.mult : 'x0';
    if (histEl) { histEl.prepend(h); while (histEl.children.length > 8) histEl.lastChild.remove(); }
});
try { tg && (tg.ready(), tg.expand()); } catch (e) {}
ui(); redraw();
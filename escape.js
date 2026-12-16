// --- START OF FILE escape.js ---

import { tg, score, updateBalance, addCashback, isDemoMode, showToast, initials } from './core.js';

const escapeCanvas = document.getElementById('escapeCanvas');
const escapeCtx = escapeCanvas ? escapeCanvas.getContext('2d') : null;
const escapeBetInput = document.getElementById('escapeBetInput');
const escapeActionBtn = document.getElementById('escapeActionBtn');
const escapeBalanceDisplay = document.getElementById('escapeBalanceDisplay');

const W = 380;
const H = 420;
const CX = W / 2;
const CY = 160;
const RING_RADIUS = 100;
const BALL_RADIUS = 12;

const GAP_START = -2.7;
const GAP_END = -2.1;

if (escapeCanvas) {
    escapeCanvas.width = W;
    escapeCanvas.height = H;
}

let gameState = 'IDLE';
let escapeMultiplier = 0.00;
let currentBetAmount = 0.10;
let isEscaped = false;
let engineRunning = false;

// ФИЗИКА — НЕ ТРОГАЕМ
let ball = { x: CX, y: CY, vx: 0, vy: 0 };
let ringRotation = 0;

// ЭФФЕКТЫ (упрощённые)
let trail = [];
let particles = [];
let ringFlash = 0;
let multScale = 1.0;
let floatingUI = { active: false, text: "", color: "", y: 0, alpha: 0 };

let avatarLoaded = false;
const avatarImg = new Image();
avatarImg.crossOrigin = "Anonymous";
try {
    const tgUser = window.Telegram?.WebApp?.initDataUnsafe?.user;
    if (tgUser && tgUser.photo_url) {
        avatarImg.onload = () => { avatarLoaded = true; };
        avatarImg.onerror = () => { avatarLoaded = false; };
        avatarImg.src = tgUser.photo_url;
    }
} catch (e) {
    avatarLoaded = false;
}

export function updateEscapeBalanceUI() {
    if (escapeBalanceDisplay) {
        let currency = isDemoMode ? "DEMO" : "GRAM";
        escapeBalanceDisplay.innerText = `${score.toFixed(2)} ${currency}`;
    }
}

window.multiplyEscapeBet = function(factor) {
    if (gameState === 'PLAYING') return;
    let val = parseFloat((parseFloat(escapeBetInput?.value || 0.10) * factor).toFixed(2));
    if (val < 0.10) val = 0.10;
    if (escapeBetInput) escapeBetInput.value = val;
    if (tg && tg.HapticFeedback) tg.HapticFeedback.impactOccurred('light');
};

window.maxEscapeBet = function() {
    if (gameState === 'PLAYING') return;
    if (score < 0.10) { showToast('Мин. ставка 0.10!', false); return; }
    if (escapeBetInput) escapeBetInput.value = parseFloat(score.toFixed(2));
    if (tg && tg.HapticFeedback) tg.HapticFeedback.impactOccurred('light');
};

export function resetEscapeVisuals() {
    if (!escapeCtx) return;
    gameState = 'IDLE';
    escapeMultiplier = 0.00;
    isEscaped = false;
    trail = [];
    particles = [];
    floatingUI.active = false;
    ball = { x: CX, y: CY, vx: 0, vy: 0 };
    updateEscapeBalanceUI();
    if (!engineRunning) {
        engineRunning = true;
        requestAnimationFrame(physicsEngineLoop);
    }
}

window.startEscapeGame = function() {
    if (gameState === 'PLAYING' || !escapeBetInput) return;

    currentBetAmount = parseFloat(parseFloat(escapeBetInput.value || 0.10).toFixed(2));
    if (currentBetAmount < 0.10) { showToast('Мин. ставка 0.10!', false); return; }
    if (score < currentBetAmount) { showToast('Недостаточно средств!', false); return; }

    updateBalance(score - currentBetAmount);
    updateEscapeBalanceUI();
    addCashback(currentBetAmount * 0.15);

    gameState = 'PLAYING';
    escapeMultiplier = 0.00;
    isEscaped = false;
    trail = [];
    particles = [];
    floatingUI.active = false;
    ringFlash = 0;
    multScale = 1.0;

    if (escapeActionBtn) {
        escapeActionBtn.innerText = "В ИГРЕ...";
        escapeActionBtn.style.background = "#1E2027";
        escapeActionBtn.style.color = "#8E9299";
        escapeActionBtn.style.boxShadow = "none";
        escapeActionBtn.style.pointerEvents = "none";
    }

    ball.x = CX + (Math.random() - 0.5) * 10;
    ball.y = CY + (Math.random() - 0.5) * 10;
    let angle = Math.random() * Math.PI * 2;
    let speed = 9.0 + Math.random() * 2.5;
    ball.vx = Math.cos(angle) * speed;
    ball.vy = Math.sin(angle) * speed;

    if (tg && tg.HapticFeedback) tg.HapticFeedback.impactOccurred('medium');
};

function physicsEngineLoop() {
    try {
        ringRotation += 0.025;
        if (ringRotation > Math.PI * 2) ringRotation -= Math.PI * 2;

        if (gameState === 'IDLE') {
            ball.x = CX;
            ball.y = CY + Math.sin(Date.now() / 400) * 6;
        } else if (gameState === 'PLAYING') {
            updatePhysics();
        }

        updateEffects();
        renderGraphics();
    } catch (error) {
        console.error("Canvas Render Error:", error);
    }
    requestAnimationFrame(physicsEngineLoop);
}

function updatePhysics() {
    ball.x += ball.vx;
    ball.y += ball.vy;

    let dx = ball.x - CX;
    let dy = ball.y - CY;
    let dist = Math.hypot(dx, dy);

    if (!isEscaped) {
        if (dist + BALL_RADIUS >= RING_RADIUS) {
            let globalAngle = Math.atan2(dy, dx);
            let localAngle = globalAngle - ringRotation;

            while (localAngle <= -Math.PI) localAngle += Math.PI * 2;
            while (localAngle > Math.PI) localAngle -= Math.PI * 2;

            if (localAngle >= GAP_START && localAngle <= GAP_END) {
                isEscaped = true;
                createExplosion(ball.x, ball.y, '#7B61FF', 16);
                if (tg && tg.HapticFeedback) tg.HapticFeedback.impactOccurred('heavy');
            } else {
                let nx = dx / dist;
                let ny = dy / dist;
                let dot = ball.vx * nx + ball.vy * ny;

                let rvx = ball.vx - 2 * dot * nx;
                let rvy = ball.vy - 2 * dot * ny;

                let speed = Math.hypot(rvx, rvy);
                let currentAngle = Math.atan2(rvy, rvx);
                let chaoticJitter = (Math.random() - 0.5) * 0.45;
                let newAngle = currentAngle + chaoticJitter;

                ball.vx = Math.cos(newAngle) * speed;
                ball.vy = Math.sin(newAngle) * speed;

                ball.x = CX + nx * (RING_RADIUS - BALL_RADIUS - 1.5);
                ball.y = CY + ny * (RING_RADIUS - BALL_RADIUS - 1.5);

                escapeMultiplier += 0.10;

                ringFlash = 1.0;
                multScale = 1.18;
                createExplosion(ball.x, ball.y, '#FFFFFF', 5);

                if (tg && tg.HapticFeedback) tg.HapticFeedback.impactOccurred('light');
            }
        }
    } else {
        ball.vy += 0.35;

        if (ball.x - BALL_RADIUS < 0) {
            ball.x = BALL_RADIUS; ball.vx *= -0.7;
        } else if (ball.x + BALL_RADIUS > W) {
            ball.x = W - BALL_RADIUS; ball.vx *= -0.7;
        }

        if (dist - BALL_RADIUS <= RING_RADIUS && dist > RING_RADIUS - BALL_RADIUS * 2) {
            let nx = dx / dist;
            let ny = dy / dist;
            let dot = ball.vx * nx + ball.vy * ny;
            if (dot < 0) {
                ball.vx -= 2 * dot * nx;
                ball.vy -= 2 * dot * ny;
                ball.x = CX + nx * (RING_RADIUS + BALL_RADIUS + 1);
                ball.y = CY + ny * (RING_RADIUS + BALL_RADIUS + 1);
            }
        }

        if (ball.y + BALL_RADIUS >= H - 65) {
            ball.y = H - 65 - BALL_RADIUS;
            finishRound();
        }
    }

    trail.unshift({ x: ball.x, y: ball.y, alpha: 1.0 });
    if (trail.length > 16) trail.pop();
}

function updateEffects() {
    trail.forEach(t => t.alpha -= 0.06);

    particles.forEach(p => {
        p.x += p.vx; p.y += p.vy;
        p.vy += 0.15;
        p.life -= p.decay;
    });
    particles = particles.filter(p => p.life > 0);

    if (ringFlash > 0) ringFlash -= 0.06;
    if (multScale > 1.0) multScale += (1.0 - multScale) * 0.25;

    if (floatingUI.active) {
        floatingUI.y -= 1.0;
        floatingUI.alpha -= 0.015;
    }
}

function finishRound() {
    gameState = 'FINISHED';

    let isWin = ball.x < CX;
    let winAmount = isWin ? currentBetAmount * escapeMultiplier : 0;

    if (isWin) {
        createExplosion(ball.x, ball.y, '#10B981', 20);
    } else {
        createExplosion(ball.x, ball.y, '#EF4444', 30);
    }

    if (tg && tg.HapticFeedback) tg.HapticFeedback.notificationOccurred(isWin ? 'success' : 'error');

    if (isWin && winAmount > 0) {
        updateBalance(score + winAmount);
    }
    updateEscapeBalanceUI();

    let currencyName = isDemoMode ? "DEMO" : "GRAM";
    floatingUI = {
        active: true,
        text: isWin ? `+${winAmount.toFixed(2)} ${currencyName}` : `CRASHED`,
        color: isWin ? '#10B981' : '#EF4444',
        y: ball.y - 35,
        alpha: 1.0
    };

    if (escapeActionBtn) {
        escapeActionBtn.innerText = "ИГРАТЬ";
        escapeActionBtn.style.background = "linear-gradient(135deg, #10B981, #059669)";
        escapeActionBtn.style.color = "#fff";
        escapeActionBtn.style.boxShadow = "0 6px 18px rgba(16,185,129,.35)";
        escapeActionBtn.style.pointerEvents = "auto";
    }
}

function createExplosion(x, y, color, count) {
    for (let i = 0; i < count; i++) {
        let angle = Math.random() * Math.PI * 2;
        let speed = Math.random() * 5 + 2;
        particles.push({
            x: x, y: y,
            vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
            color: color, life: 1.0, decay: Math.random() * 0.02 + 0.01
        });
    }
}

// ==== НОВЫЙ РЕНДЕР (минимализм / premium) ====
function renderGraphics() {
    if (!escapeCtx) return;

    // 1. Фон — однородный, почти чёрный
    escapeCtx.fillStyle = '#0A0B0F';
    escapeCtx.fillRect(0, 0, W, H);

    // Мягкий верхний акцент
    const bgGrad = escapeCtx.createLinearGradient(0, 0, 0, H);
    bgGrad.addColorStop(0, 'rgba(123, 97, 255, 0.05)');
    bgGrad.addColorStop(0.4, 'rgba(123, 97, 255, 0)');
    bgGrad.addColorStop(1, 'rgba(123, 97, 255, 0)');
    escapeCtx.fillStyle = bgGrad;
    escapeCtx.fillRect(0, 0, W, H);

    // 2. Landing zones (минимализм)
    const zoneH = 60;
    escapeCtx.fillStyle = 'rgba(16, 185, 129, 0.06)';
    escapeCtx.fillRect(0, H - zoneH, CX, zoneH);
    escapeCtx.fillStyle = 'rgba(239, 68, 68, 0.06)';
    escapeCtx.fillRect(CX, H - zoneH, CX, zoneH);

    escapeCtx.strokeStyle = 'rgba(255,255,255,0.05)';
    escapeCtx.lineWidth = 1;
    escapeCtx.beginPath();
    escapeCtx.moveTo(0, H - zoneH);
    escapeCtx.lineTo(W, H - zoneH);
    escapeCtx.stroke();

    escapeCtx.beginPath();
    escapeCtx.moveTo(CX, H - zoneH);
    escapeCtx.lineTo(CX, H);
    escapeCtx.stroke();

    escapeCtx.font = '600 10px -apple-system, "SF Pro Text", sans-serif';
    escapeCtx.textAlign = 'center';
    escapeCtx.textBaseline = 'middle';
    escapeCtx.fillStyle = '#10B981';
    escapeCtx.fillText('WIN', CX / 2, H - zoneH / 2);
    escapeCtx.fillStyle = '#EF4444';
    escapeCtx.fillText('LOSE', CX + CX / 2, H - zoneH / 2);

    // 3. Кольцо
    const gapStart = GAP_START + ringRotation;
    const gapEnd = GAP_END + ringRotation;

    // Тонкое кольцо (база)
    escapeCtx.beginPath();
    escapeCtx.arc(CX, CY, RING_RADIUS, gapEnd, gapStart, false);
    escapeCtx.strokeStyle = '#2A2E3A';
    escapeCtx.lineWidth = 3;
    escapeCtx.stroke();

    // Акцентная обводка
    escapeCtx.beginPath();
    escapeCtx.arc(CX, CY, RING_RADIUS, gapEnd, gapStart, false);
    escapeCtx.strokeStyle = ringFlash > 0.3 ? '#FFFFFF' : '#7B61FF';
    escapeCtx.lineWidth = 2.5;
    escapeCtx.shadowColor = '#7B61FF';
    escapeCtx.shadowBlur = 8 + ringFlash * 20;
    escapeCtx.stroke();
    escapeCtx.shadowBlur = 0;

    // Кончики разрыва
    escapeCtx.fillStyle = '#FFFFFF';
    escapeCtx.beginPath();
    escapeCtx.arc(CX + Math.cos(gapStart) * RING_RADIUS, CY + Math.sin(gapStart) * RING_RADIUS, 3.5, 0, Math.PI * 2);
    escapeCtx.fill();
    escapeCtx.beginPath();
    escapeCtx.arc(CX + Math.cos(gapEnd) * RING_RADIUS, CY + Math.sin(gapEnd) * RING_RADIUS, 3.5, 0, Math.PI * 2);
    escapeCtx.fill();

    // 4. Множитель (крупный, чистый)
    escapeCtx.save();
    escapeCtx.translate(CX, CY);
    escapeCtx.scale(multScale, multScale);
    escapeCtx.fillStyle = '#FFFFFF';
    escapeCtx.font = '700 56px -apple-system, "SF Pro Display", sans-serif';
    escapeCtx.textAlign = 'center';
    escapeCtx.textBaseline = 'middle';
    escapeCtx.fillText(escapeMultiplier.toFixed(2) + 'x', 0, 0);
    escapeCtx.restore();

    // 5. Trail (тонкая линия)
    if (trail.length > 1 && gameState !== 'IDLE') {
        escapeCtx.beginPath();
        escapeCtx.moveTo(trail[0].x, trail[0].y);
        for (let i = 1; i < trail.length; i++) {
            escapeCtx.lineTo(trail[i].x, trail[i].y);
        }
        escapeCtx.strokeStyle = 'rgba(255,255,255,0.18)';
        escapeCtx.lineWidth = 2;
        escapeCtx.lineCap = 'round';
        escapeCtx.lineJoin = 'round';
        escapeCtx.stroke();
    }

    // 6. Партиклы (минимальные)
    particles.forEach(p => {
        escapeCtx.globalAlpha = Math.max(0, p.life);
        escapeCtx.fillStyle = p.color;
        escapeCtx.beginPath();
        escapeCtx.arc(p.x, p.y, 2, 0, Math.PI * 2);
        escapeCtx.fill();
    });
    escapeCtx.globalAlpha = 1.0;

    // 7. Шарик (белый + аватар + мягкая тень)
    escapeCtx.save();
    escapeCtx.translate(ball.x, ball.y);

    // Мягкая тень
    escapeCtx.beginPath();
    escapeCtx.arc(0, 0, BALL_RADIUS + 3, 0, Math.PI * 2);
    escapeCtx.fillStyle = 'rgba(123, 97, 255, 0.25)';
    escapeCtx.filter = 'blur(8px)';
    escapeCtx.fill();
    escapeCtx.filter = 'none';

    // Белый фон
    escapeCtx.beginPath();
    escapeCtx.arc(0, 0, BALL_RADIUS, 0, Math.PI * 2);
    escapeCtx.fillStyle = '#FFFFFF';
    escapeCtx.fill();

    // Аватар внутри
    escapeCtx.beginPath();
    escapeCtx.arc(0, 0, BALL_RADIUS - 1, 0, Math.PI * 2);
    escapeCtx.clip();
    if (avatarLoaded) {
        escapeCtx.drawImage(avatarImg, -BALL_RADIUS, -BALL_RADIUS, BALL_RADIUS * 2, BALL_RADIUS * 2);
    } else {
        escapeCtx.fillStyle = '#7B61FF';
        escapeCtx.fillRect(-BALL_RADIUS, -BALL_RADIUS, BALL_RADIUS * 2, BALL_RADIUS * 2);
        escapeCtx.fillStyle = '#FFFFFF';
        escapeCtx.font = '600 11px -apple-system, sans-serif';
        escapeCtx.textAlign = 'center';
        escapeCtx.textBaseline = 'middle';
        escapeCtx.fillText(initials || "U", 0, 0);
    }
    escapeCtx.restore();

    // Тонкая обводка шарика
    escapeCtx.beginPath();
    escapeCtx.arc(ball.x, ball.y, BALL_RADIUS, 0, Math.PI * 2);
    escapeCtx.strokeStyle = 'rgba(255,255,255,0.4)';
    escapeCtx.lineWidth = 1;
    escapeCtx.stroke();

    // 8. Floating результат
    if (floatingUI.active && floatingUI.alpha > 0) {
        escapeCtx.globalAlpha = Math.max(0, floatingUI.alpha);
        escapeCtx.fillStyle = floatingUI.color;
        escapeCtx.font = '700 30px -apple-system, "SF Pro Display", sans-serif';
        escapeCtx.textAlign = 'center';
        escapeCtx.fillText(floatingUI.text, ball.x, floatingUI.y);
        escapeCtx.globalAlpha = 1.0;
    }
}

resetEscapeVisuals();

// --- END OF FILE escape.js ---
// --- START OF FILE arena.js ---
import { tg, score, updateBalance, isDemoMode, showToast, API_BASE_URL, apiCall } from './core.js';

let arenaState = 'WAITING';       // WAITING | SPINNING | FINISHED
let arenaPlayers = [];
let arenaTotalBank = 0;
let arenaTimer = 15;
let arenaWinner = null;
let myId = (tg && tg.initDataUnsafe && tg.initDataUnsafe.user) ? String(tg.initDataUnsafe.user.id) : null;

const arenaCanvas = document.getElementById('arenaCanvas');
const arenaCtx = arenaCanvas ? arenaCanvas.getContext('2d') : null;
const arenaBetInput = document.getElementById('arenaBetInput');
const arenaActionBtn = document.getElementById('arenaActionBtn');
const arenaTimerText = document.getElementById('arenaTimerText');
const arenaTotalBankEl = document.getElementById('arenaTotalBank');
const arenaPlayersListEl = document.getElementById('arenaPlayersList');
const arenaWinModal = document.getElementById('arenaWinModal');

const WORLD_SIZE = 800;
let puck = { x: WORLD_SIZE / 2, y: WORLD_SIZE / 2, vx: 0, vy: 0, radius: 32, holeRadius: 18, trail: [] };
let arenaAnimId = null;
let currentZoom = 1.0;
let cameraX = WORLD_SIZE / 2;
let cameraY = WORLD_SIZE / 2;

const WS_URL = API_BASE_URL.replace(/^http/, 'ws') + '/api/arena/ws';
let socket = null;
let joinedThisRound = false;

function connectWS() {
    if (socket && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)) return;
    socket = new WebSocket(WS_URL);

    socket.onopen = () => {
        console.log('[Arena] WS connected');
        if (tg && tg.initData) {
            socket.send(JSON.stringify({ type: 'AUTH', initData: tg.initData }));
        } else {
            showToast('Откройте игру через Telegram', false);
        }
    };

    socket.onmessage = (ev) => {
        let data;
        try { data = JSON.parse(ev.data); } catch (e) { return; }

        if (data.type === 'AUTH_OK') {
            console.log('[Arena] Авторизованы');
        }
        else if (data.type === 'ROOM_UPDATE') {
            arenaPlayers = data.players || [];
            arenaTotalBank = data.totalBank || 0;
            arenaState = data.state || 'WAITING';
            if (arenaState === 'WAITING') { joinedThisRound = arenaPlayers.some(p => String(p.id) === myId); }
            updatePlayersUI();
            updateArenaActionButton();
            redrawArena();
        }
        else if (data.type === 'TIMER_UPDATE') {
            arenaTimer = data.timer;
            if (arenaTimerText) arenaTimerText.innerText = `Старт через: ${arenaTimer}с`;
        }
        else if (data.type === 'SPIN_START') {
            arenaState = 'SPINNING';
            if (arenaActionBtn) arenaActionBtn.style.display = 'none';
            if (arenaTimerText) arenaTimerText.innerText = 'Шайба запущена!';
            arenaWinner = arenaPlayers.find(p => String(p.id) === String(data.winnerId)) || null;
            startPuckFlightAnimation(data.stopX, data.netWin, data.winnerId);
        }
        else if (data.type === 'RESET_ROOM') {
            resetArenaVisuals();
        }
        else if (data.type === 'BALANCE_UPDATE') {
            updateBalance(data.new_balance);
        }
        else if (data.type === 'ERROR') {
            showToast(data.message || 'Ошибка', false);
            if (arenaActionBtn) {
                arenaActionBtn.disabled = false;
                arenaActionBtn.style.background = '';
                updateArenaActionButton();
            }
            joinedThisRound = false;
        }
    };

    socket.onclose = () => {
        console.log('[Arena] WS closed, reconnect in 3s');
        setTimeout(connectWS, 3000);
    };
    socket.onerror = (e) => console.error('[Arena] WS error', e);
}

export function initArenaOnOpen() {
    connectWS();
    resetArenaVisuals();
}

export function resetArenaVisuals() {
    arenaWinner = null;
    if (arenaWinModal) arenaWinModal.style.display = 'none';
    currentZoom = 1.0; cameraX = WORLD_SIZE / 2; cameraY = WORLD_SIZE / 2;
    puck.x = WORLD_SIZE / 2; puck.y = WORLD_SIZE / 2; puck.vx = 0; puck.vy = 0; puck.trail = [];

    if (arenaBetInput) arenaBetInput.value = "0.25";
    if (arenaActionBtn) {
        arenaActionBtn.style.display = 'block';
        arenaActionBtn.disabled = false;
        arenaActionBtn.style.background = '';
        updateArenaActionButton();
        arenaActionBtn.onclick = joinArenaGame;
    }
    if (arenaTimerText) arenaTimerText.innerText = "Ожидание игроков...";
    redrawArena();
}

function updateArenaActionButton() {
    if (!arenaActionBtn || arenaState === 'SPINNING') return;
    if (joinedThisRound) {
        arenaActionBtn.innerText = "Ставка принята!";
        arenaActionBtn.disabled = true;
        arenaActionBtn.style.background = "#64748b";
        return;
    }
    let betVal = parseFloat(arenaBetInput?.value || 0.25).toFixed(2);
    arenaActionBtn.innerText = `Поставить ${betVal} GRAM`;
    arenaActionBtn.disabled = false;
    arenaActionBtn.style.background = '';
}

window.setArenaBet = function(val) {
    if (arenaState === 'SPINNING' || joinedThisRound) return;
    if (arenaBetInput) arenaBetInput.value = Number(val).toFixed(2);
    updateArenaActionButton();
    if (tg && tg.HapticFeedback) tg.HapticFeedback.impactOccurred('light');
};

if (arenaBetInput) arenaBetInput.addEventListener('input', () => updateArenaActionButton());

window.joinArenaGame = function() {
    if (isDemoMode) { showToast("PvP арена недоступна в демо-режиме!", false); return; }
    if (arenaState === 'SPINNING' || joinedThisRound) return;
    let betVal = parseFloat(parseFloat(arenaBetInput?.value || 0.25).toFixed(2));
    if (betVal < 0.25) { showToast('Минимальная ставка 0.25 GRAM!', false); return; }
    if (score < betVal) { showToast('Недостаточно GRAM на балансе!', false); return; }
    if (!socket || socket.readyState !== WebSocket.OPEN) {
        showToast('Нет соединения с сервером. Подождите...', false);
        connectWS();
        return;
    }
    socket.send(JSON.stringify({ type: 'JOIN_ARENA', bet: betVal }));
    joinedThisRound = true;
    updateArenaActionButton();
    if (tg && tg.HapticFeedback) tg.HapticFeedback.notificationOccurred('success');
};

function updatePlayersUI() {
    if (!arenaPlayersListEl) return;
    arenaPlayersListEl.innerHTML = '';
    let total = arenaTotalBank > 0 ? arenaTotalBank : 1;
    if (arenaTotalBankEl) arenaTotalBankEl.innerText = arenaTotalBank.toFixed(2);

    if (arenaPlayers.length === 0) {
        arenaPlayersListEl.innerHTML = '<div class="arena-empty">Ждём игроков — нужно минимум 2</div>';
        redrawArena();
        return;
    }

    arenaPlayers.forEach(p => {
        let percent = ((p.bet / total) * 100).toFixed(1);
        let initialsP = p.name ? p.name.substring(0, 2).toUpperCase() : "US";
        let isMe = (String(p.id) === myId);
        let card = document.createElement('div');
        card.classList.add('arena-player-card');
        if (isMe) card.classList.add('me');
        card.innerHTML = `
            <div class="arena-player-left">
                <div class="arena-player-avatar" style="background:${p.color};box-shadow:0 0 12px ${p.color}66;">${initialsP}</div>
                <div class="arena-player-info">
                    <h4>${escapeHtml(p.name)} ${isMe ? '(Вы)' : ''}</h4>
                    <p>${isMe ? 'Ваша ставка' : 'Игрок'}</p>
                </div>
            </div>
            <div class="arena-player-right">
                <p class="arena-player-chance">${percent}%</p>
                <p class="arena-player-bet">${p.bet.toFixed(2)} GRAM</p>
            </div>
        `;
        arenaPlayersListEl.appendChild(card);
    });
    redrawArena();
}

function escapeHtml(s) { return String(s || '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }

function syncCanvasSize() {
    if (!arenaCanvas) return;
    const rect = arenaCanvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const size = Math.max(rect.width || 320, 280);
    if (arenaCanvas.width !== Math.round(size * dpr)) {
        arenaCanvas.width = Math.round(size * dpr);
        arenaCanvas.height = Math.round(size * dpr);
    }
}

function getArenaSectorsGeometry() {
    let total = arenaTotalBank > 0 ? arenaTotalBank : 1;
    let W = WORLD_SIZE, H = WORLD_SIZE;
    let sectors = [];
    if (arenaPlayers.length === 0) {
        return [{ player: { name: 'Ожидание', color: '#334155' }, polygon: [{x:0,y:0},{x:W,y:0},{x:W,y:H},{x:0,y:H}], centroid: {x:W/2, y:H/2}, color: '#334155' }];
    }
    let currentX = 0;
    arenaPlayers.forEach(p => {
        let width = W * (p.bet / total);
        let nextX = currentX + width;
        sectors.push({
            player: p,
            polygon: [{ x: currentX, y: 0 }, { x: nextX, y: 0 }, { x: nextX, y: H }, { x: currentX, y: H }],
            centroid: { x: currentX + width / 2, y: H / 2 },
            color: p.color || '#3b82f6'
        });
        currentX = nextX;
    });
    return sectors;
}

function redrawArena() {
    if (!arenaCtx || !arenaCanvas) return;
    syncCanvasSize();
    const w = arenaCanvas.width, h = arenaCanvas.height;
    cameraX += (WORLD_SIZE / 2 - cameraX) * 0.12;
    cameraY += (WORLD_SIZE / 2 - cameraY) * 0.12;
    currentZoom += (1.0 - currentZoom) * 0.08;

    arenaCtx.clearRect(0, 0, w, h);
    arenaCtx.save(); arenaCtx.translate(w / 2, h / 2);
    const baseScale = w / WORLD_SIZE;
    arenaCtx.scale(baseScale * currentZoom, baseScale * currentZoom);
    arenaCtx.translate(-cameraX, -cameraY);

    const sectors = getArenaSectorsGeometry();
    sectors.forEach(sec => {
        arenaCtx.save(); arenaCtx.beginPath();
        arenaCtx.moveTo(sec.polygon[0].x, sec.polygon[0].y);
        for (let i = 1; i < sec.polygon.length; i++) arenaCtx.lineTo(sec.polygon[i].x, sec.polygon[i].y);
        arenaCtx.closePath();
        let grad = arenaCtx.createRadialGradient(sec.centroid.x, sec.centroid.y, 50, sec.centroid.x, sec.centroid.y, WORLD_SIZE);
        grad.addColorStop(0, sec.color + '44'); grad.addColorStop(1, '#0b0e14');
        arenaCtx.fillStyle = grad; arenaCtx.fill();
        if (arenaState === 'FINISHED' && arenaWinner && String(arenaWinner.id) !== String(sec.player.id)) {
            arenaCtx.fillStyle = 'rgba(0,0,0,0.65)'; arenaCtx.fill();
        }
        arenaCtx.strokeStyle = sec.color; arenaCtx.lineWidth = 3; arenaCtx.stroke();
        arenaCtx.restore();
        drawAvatarCircle(sec.centroid.x, sec.centroid.y, 65, sec.color, sec.player.name);
    });

    drawPuckRing(puck.x, puck.y, puck.radius, puck.holeRadius, 1.0);
    arenaCtx.restore();
}

function drawPuckRing(x, y, r, holeR, alpha = 1.0) {
    arenaCtx.save(); arenaCtx.globalAlpha = alpha;
    arenaCtx.shadowColor = 'rgba(0, 0, 0, 0.6)'; arenaCtx.shadowBlur = 16; arenaCtx.shadowOffsetY = 4;
    arenaCtx.beginPath(); arenaCtx.arc(x, y, r, 0, Math.PI * 2);
    arenaCtx.arc(x, y, holeR, 0, Math.PI * 2, true); arenaCtx.closePath();
    arenaCtx.fillStyle = '#ffffff'; arenaCtx.fill();
    arenaCtx.lineWidth = 2; arenaCtx.strokeStyle = 'rgba(255,255,255,0.95)'; arenaCtx.stroke();
    arenaCtx.strokeStyle = '#ffffff'; arenaCtx.shadowColor = '#ffffff'; arenaCtx.shadowBlur = 6; arenaCtx.lineWidth = 3.5;
    const crossLen = holeR * 0.65;
    arenaCtx.beginPath();
    arenaCtx.moveTo(x - crossLen, y); arenaCtx.lineTo(x + crossLen, y);
    arenaCtx.moveTo(x, y - crossLen); arenaCtx.lineTo(x, y + crossLen);
    arenaCtx.stroke(); arenaCtx.restore();
}

function drawAvatarCircle(x, y, r, borderCol, nameStr) {
    arenaCtx.save(); arenaCtx.beginPath(); arenaCtx.arc(x, y, r, 0, Math.PI * 2);
    arenaCtx.fillStyle = borderCol; arenaCtx.fill();
    arenaCtx.fillStyle = '#ffffff'; arenaCtx.font = 'bold 26px sans-serif'; arenaCtx.textAlign = 'center'; arenaCtx.textBaseline = 'middle';
    arenaCtx.fillText(nameStr ? nameStr.substring(0, 2).toUpperCase() : "US", x, y);
    arenaCtx.restore();
    arenaCtx.save(); arenaCtx.beginPath(); arenaCtx.arc(x, y, r, 0, Math.PI * 2);
    arenaCtx.lineWidth = 3.5; arenaCtx.strokeStyle = borderCol; arenaCtx.stroke(); arenaCtx.restore();
}

function startPuckFlightAnimation(stopXNormalized, netWin, winnerId) {
    let targetX = (stopXNormalized / 340) * WORLD_SIZE;
    let targetY = WORLD_SIZE / 2 + (Math.random() * 100 - 50);
    let startX = WORLD_SIZE / 2, startY = WORLD_SIZE / 2, progress = 0;
    cancelAnimationFrame(arenaAnimId);
    function flightLoop() {
        progress += 0.03; if (progress >= 1.0) progress = 1.0;
        puck.x = startX + (targetX - startX) * (1 - Math.pow(1 - progress, 3));
        puck.y = startY + (targetY - startY) * (1 - Math.pow(1 - progress, 3));
        redrawArena();
        if (progress < 1.0) arenaAnimId = requestAnimationFrame(flightLoop);
        else finishRound(netWin, winnerId);
    }
    flightLoop();
}

function finishRound(netWin, winnerId) {
    arenaState = 'FINISHED';
    const isMeWin = (String(winnerId) === myId);
    if (arenaTimerText) {
        arenaTimerText.innerText = isMeWin ? `Вы выиграли +${Number(netWin).toFixed(2)} GRAM!` : `Победил ${arenaWinner ? arenaWinner.name : 'соперник'}!`;
    }
    if (tg && tg.HapticFeedback) tg.HapticFeedback.notificationOccurred(isMeWin ? 'success' : 'error');

    setTimeout(() => {
        const badgeEl = document.getElementById('winModalBadgeText');
        const amountEl = document.getElementById('winModalAmountText');
        const titleEl = document.getElementById('winModalTitleText');
        if (titleEl) titleEl.innerText = isMeWin ? 'ПОБЕДА!' : 'Раунд завершён';
        if (badgeEl) badgeEl.innerText = arenaWinner ? arenaWinner.name : 'Победитель';
        if (amountEl) amountEl.innerText = `+${Number(netWin).toFixed(2)} GRAM`;
        if (arenaWinModal) arenaWinModal.style.display = 'flex';
    }, 600);
}

window.closeArenaWinModal = function() {
    if (arenaWinModal) arenaWinModal.style.display = 'none';
};
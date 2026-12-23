// --- START OF FILE mines.js ---

import { tg, score, updateBalance, addCashback, isDemoMode, showToast, apiCall, showResult } from './core.js';

let gridSize = 25, minesGameStarted = false, minesGameOver = false;
let currentBet = 0.25, mineCount = 3, currentMultiplier = 1.0;

const gridEl = document.getElementById('grid');
const actionBtn = document.getElementById('actionBtn');
const betInput = document.getElementById('betInput');
const minesInput = document.getElementById('minesInput');
const minesMultiplierEl = document.getElementById('minesMultiplier');
const minesWinAmountEl = document.getElementById('minesWinAmount');

window.setBetPercent = function(percent) {
    if (minesGameStarted) return;
    currentBet = parseFloat(Math.max(0.25, score * percent).toFixed(2));
    if (betInput) betInput.value = currentBet;
    if (tg && tg.HapticFeedback) tg.HapticFeedback.impactOccurred('light');
};

window.multiplyBet = function(multiplier) {
    if (minesGameStarted || !betInput) return;
    let val = parseFloat(((parseFloat(betInput.value) || 0.25) * multiplier).toFixed(2));
    if (val < 0.25) val = 0.25;
    if (val > score) val = parseFloat(score.toFixed(2));
    betInput.value = val;
    if (tg && tg.HapticFeedback) tg.HapticFeedback.impactOccurred('light');
};

window.betMin = function() {
    if (minesGameStarted || !betInput) return;
    betInput.value = 0.25;
};

window.stepMines = function(d) {
    if (minesGameStarted || !minesInput) return;
    minesInput.value = Math.min(24, Math.max(1, (parseInt(minesInput.value) || 3) + d));
    riskUI();
    scan();
};

export function initGrid() {
    if (!gridEl) return;
    gridEl.innerHTML = '';
    for (let i = 0; i < gridSize; i++) {
        const cell = document.createElement('div');
        cell.classList.add('cell');
        cell.dataset.index = i;
        cell.style.transition = 'transform 0.15s ease, background 0.2s, opacity 0.2s';
        cell.addEventListener('click', () => clickCell(i, cell));
        gridEl.appendChild(cell);
    }
    let currencyName = isDemoMode ? "DEMO" : "GRAM";
    if (minesMultiplierEl) minesMultiplierEl.innerText = "0.80x";
    if (minesWinAmountEl) minesWinAmountEl.innerText = (currentBet * 0.8).toFixed(2) + " " + currencyName;
}

window.startGame = async function startGame() {
    if (!betInput || !minesInput || minesGameStarted) return;

    currentBet = parseFloat(parseFloat(betInput.value || 0.25).toFixed(2));
    mineCount = parseInt(minesInput.value) || 3;
    let currencyName = isDemoMode ? "DEMO" : "GRAM";

    if (currentBet < 0.25) { showToast('Минимальная ставка 0.25!', false); betInput.value = 0.25; return; }
    if (mineCount < 1) mineCount = 1; if (mineCount > 24) mineCount = 24; minesInput.value = mineCount;

    if (score < currentBet) { showToast('Недостаточно средств!', false); return; }

    if (actionBtn) {
        actionBtn.innerText = "Запуск...";
        actionBtn.style.background = "#64748b";
        actionBtn.disabled = true;
    }

    let response = await apiCall('/api/mines/start', { bet: currentBet, mines: mineCount, is_demo: isDemoMode });

    if (!response || response.error) {
        showToast(response?.error || "Ошибка запуска", false);
        resetUI();
        return;
    }

    updateBalance(response.new_balance);
    addCashback(currentBet * 0.15);

    minesGameStarted = true;
    minesGameOver = false;
    currentMultiplier = 0.80;

    let startWin = (currentBet * 0.80).toFixed(2);
    if (minesMultiplierEl) minesMultiplierEl.innerText = "0.80x";
    if (minesWinAmountEl) minesWinAmountEl.innerText = startWin + " " + currencyName;

    if (actionBtn) {
        actionBtn.innerText = `Забрать (${startWin} ${currencyName})`;
        actionBtn.style.background = "linear-gradient(135deg, #eab308, #ca8a04)";
        actionBtn.onclick = cashOut;
        actionBtn.disabled = false;
    }

    betInput.disabled = true;
    minesInput.disabled = true;
    initGrid();

    if (tg && tg.HapticFeedback) tg.HapticFeedback.impactOccurred('medium');
};

async function clickCell(index, cell) {
    if (!minesGameStarted || minesGameOver || cell.classList.contains('revealed') || cell.dataset.waiting === "true") return;

    let currencyName = isDemoMode ? "DEMO" : "GRAM";

    cell.dataset.waiting = "true";
    cell.style.transform = 'scale(0.85)';
    cell.style.opacity = '0.7';
    cell.innerText = '?';
    if (tg && tg.HapticFeedback) tg.HapticFeedback.impactOccurred('light');

    let response = await apiCall('/api/mines/click', { index: index });

    cell.style.transform = 'scale(1)';

    if (!response || response.error) {
        cell.dataset.waiting = "false";
        cell.innerText = '';
        cell.style.opacity = '1';
        showToast(response?.error || "Ошибка клика", false);
        return;
    }

    cell.classList.add('revealed');

    if (response.status === 'loss') {
        cell.classList.add('mine'); cell.innerText = 'X';
        cell.style.opacity = '1';
        minesGameOver = true; minesGameStarted = false;
        revealAllMines(response.board);
        resetUI();
        window.dispatchEvent(new CustomEvent('mines:end', { detail: { win: false, mult: 0, amount: 0, bet: currentBet } }));
        if (tg && tg.HapticFeedback) tg.HapticFeedback.notificationOccurred('error');
    }
    else if (response.status === 'continue' || response.status === 'win') {
        cell.classList.add('safe'); cell.innerText = '+';
        cell.style.opacity = '1';
        currentMultiplier = response.multiplier || currentMultiplier;

        let currentWin = (currentBet * currentMultiplier).toFixed(2);
        if (minesMultiplierEl) minesMultiplierEl.innerText = currentMultiplier.toFixed(2) + "x";
        if (minesWinAmountEl) minesWinAmountEl.innerText = currentWin + " " + currencyName;

        if (actionBtn && response.status !== 'win') {
            actionBtn.innerText = `Забрать (${currentWin} ${currencyName})`;
        }

        if (response.status === 'win') {
            minesGameOver = true; minesGameStarted = false;
            updateBalance(response.new_balance);
            revealAllMines(response.board);
            resetUI();
            showToast(`Успех! +${currentWin} ${currencyName}`, true);
            window.dispatchEvent(new CustomEvent('mines:end', { detail: { win: true, mult: currentMultiplier, amount: currentWin, bet: currentBet } }));
            if (tg && tg.HapticFeedback) tg.HapticFeedback.notificationOccurred('success');
        }
    }
}

async function cashOut() {
    if (!minesGameStarted || minesGameOver) return;

    actionBtn.innerText = "Обработка...";
    actionBtn.disabled = true;

    let response = await apiCall('/api/mines/cashout', {});

    if (!response || response.error) {
        showToast(response?.error || "Ошибка при выводе", false);
        actionBtn.disabled = false;
        return;
    }

    minesGameOver = true; minesGameStarted = false;

    updateBalance(response.new_balance);
    revealAllMines(response.board);
    resetUI();

    let currencyName = isDemoMode ? "DEMO" : "GRAM";
    showToast(`Вы забрали ${response.winnings} ${currencyName}!`, true);
    window.dispatchEvent(new CustomEvent('mines:end', { detail: { win: true, mult: currentMultiplier, amount: response.winnings, bet: currentBet } }));
    if (tg && tg.HapticFeedback) tg.HapticFeedback.notificationOccurred('success');
}

function revealAllMines(serverBoard) {
    if (!serverBoard) return;
    const cells = document.querySelectorAll('#grid .cell');
    cells.forEach((cell, idx) => {
        cell.classList.add('revealed');
        if (serverBoard[idx] === 'mine') {
            cell.classList.add('mine');
            cell.innerText = 'X';
            cell.style.opacity = '1';
        } else if (!cell.classList.contains('safe')) {
            cell.innerText = '.';
            cell.style.opacity = '0.4';
        }
    });
}

function resetUI() {
    if (betInput) betInput.disabled = false;
    if (minesInput) minesInput.disabled = false;
    if (actionBtn) {
        actionBtn.innerText = "Сделать ставку";
        actionBtn.style.background = "linear-gradient(135deg, #10b981, #059669)";
        actionBtn.onclick = startGame;
        actionBtn.disabled = false;
    }
}

/* ===== ДИЗАЙН-СЛОЙ ===== */
const GEMS = [['#2ee59d','46,229,157'],['#4aa8ff','74,168,255'],['#ff5a7a','255,90,122'],['#b46aff','180,106,255'],['#ffc83d','255,200,61'],['#3affe6','58,255,230']];
const hx = h => [1,3,5].map(i => parseInt(h.slice(i,i+2),16));
const mixc = (a,b,t) => { const A=hx(a),B=hx(b); return 'rgb(' + A.map((v,i)=>Math.round(v+(B[i]-v)*t)).join(',') + ')'; };
function gemSVG(k) {
    const c = GEMS[k%6][0], L = t => mixc(c,'#ffffff',t), D = t => mixc(c,'#000000',t);
    return '<svg viewBox="0 0 100 100"><polygon points="28,26 72,26 62,44 38,44" fill="'+L(.6)+'"/><polygon points="28,26 38,44 6,44" fill="'+L(.28)+'"/><polygon points="72,26 94,44 62,44" fill="'+c+'"/><polygon points="6,44 38,44 50,94" fill="'+D(.18)+'"/><polygon points="38,44 62,44 50,94" fill="'+L(.1)+'"/><polygon points="62,44 94,44 50,94" fill="'+D(.4)+'"/><polygon points="28,26 72,26 94,44 50,94 6,44" fill="none" stroke="'+D(.6)+'" stroke-width="2.6" stroke-linejoin="round"/><path d="M33 31h13" stroke="#fff" stroke-opacity=".85" stroke-width="3" stroke-linecap="round"/><path d="M12 44l26 0M62 44l26 0" stroke="#fff" stroke-opacity=".18" stroke-width="1.5"/><path class="sp" d="M20 20l2.4 5.6 5.6 2.4-5.6 2.4-2.4 5.6-2.4-5.6-5.6-2.4 5.6-2.4z" fill="#fff"/></svg>';
}
function bombSVG(hit) {
    return '<svg viewBox="0 0 100 100"><defs><radialGradient id="bm" cx=".35" cy=".3" r=".9"><stop offset="0" stop-color="#9097b2"/><stop offset=".45" stop-color="#3b4058"/><stop offset="1" stop-color="#0e101c"/></radialGradient><radialGradient id="bb" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff6b0"/><stop offset=".45" stop-color="#ffb02e"/><stop offset="1" stop-color="#ff3a1a" stop-opacity="0"/></radialGradient></defs>'
      + (hit ? '<g class="bst"><polygon points="'+Array.from({length:16},(_,i)=>{const a=i*Math.PI/8,r=i%2?30:52;return(50+Math.cos(a)*r).toFixed(1)+','+(55+Math.sin(a)*r).toFixed(1)}).join(' ')+'" fill="url(#bb)"/></g>' : '')
      + '<ellipse cx="52" cy="92" rx="26" ry="5" fill="#000" opacity=".35"/><circle cx="50" cy="58" r="30" fill="url(#bm)" stroke="#05060e" stroke-width="2.5"/><path d="M33 47a22 22 0 0 1 14-11" stroke="#fff" stroke-opacity=".55" stroke-width="4.5" fill="none" stroke-linecap="round"/><circle cx="50" cy="58" r="30" fill="none" stroke="#fff" stroke-opacity=".06" stroke-width="6"/><rect x="42" y="22" width="16" height="12" rx="3" fill="#7a8098" stroke="#05060e" stroke-width="2"/><path d="M50 22C50 12 62 12 66 6" stroke="#c8a060" stroke-width="3.2" fill="none" stroke-linecap="round"/><g class="spk"><circle cx="67" cy="5" r="4.5" fill="#ffd23a"/><path d="M67-3v16M59 5h16" stroke="#fff" stroke-width="1.6"/></g>'
      + (hit ? '<path d="M40 56l8 8m0-8l-8 8M54 56l8 8m0-8l-8 8" stroke="#ff4a4a" stroke-width="3.2" stroke-linecap="round"/>' : '')
      + '</svg>';
}

let AUD = null, MUTE = false;
document.addEventListener('pointerdown', () => { if (!AUD) try { AUD = new (window.AudioContext || window.webkitAudioContext)(); } catch(e){} });
function tone(f, d=.1, v=.05, ty='sine', w=0, f2) {
    if (MUTE || !AUD) return;
    const o = AUD.createOscillator(), g = AUD.createGain(), n = AUD.currentTime + w;
    o.type = ty; o.frequency.setValueAtTime(f, n);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, n + d);
    g.gain.setValueAtTime(v, n); g.gain.exponentialRampToValueAtTime(.0001, n + d);
    o.connect(g); g.connect(AUD.destination); o.start(n); o.stop(n + d + .02);
}
function boom() {
    if (MUTE || !AUD) return;
    const n = AUD.currentTime, b = AUD.createBuffer(1, AUD.sampleRate * .5, AUD.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2.5);
    const s = AUD.createBufferSource(), g = AUD.createGain(), f = AUD.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = 700; s.buffer = b; g.gain.value = .5;
    s.connect(f); f.connect(g); g.connect(AUD.destination); s.start(n);
    tone(90, .4, .18, 'sine', 0, 30);
}
const sndBtn = document.getElementById('mines-snd');
if (sndBtn) sndBtn.onclick = () => { MUTE = !MUTE; const w = document.getElementById('mines-w'); if (w) w.style.display = MUTE ? 'none' : ''; };

const fxc = document.getElementById('fx');
const fxx = fxc ? fxc.getContext('2d') : null;
const board = document.getElementById('board');
const PA = [];
function fit() {
    if (!fxc || !board) return;
    const r = board.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1);
    fxc.width = r.width * d; fxc.height = r.height * d;
    fxx.setTransform(d, 0, 0, d, 0, 0);
}
addEventListener('resize', fit); fit();
function burst(x, y, rgb, n=16, sp=4, life=34, grav=.12) {
    for (let i = 0; i < n; i++) {
        const a = Math.random() * 6.283, v = (.4 + Math.random() * .6) * sp;
        PA.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: grav, l: life * (.7 + Math.random() * .5), m: life, s: 1.5 + Math.random() * 3, c: rgb });
    }
}
function confetti(x, y, n=70) {
    for (let i = 0; i < n; i++) PA.push({ x, y, vx: (Math.random() - .5) * 12, vy: -4 - Math.random() * 9, g: .22, l: 70 + Math.random() * 50, m: 110, s: 4 + Math.random() * 5, c: Math.random() < .5 ? '255,200,61' : '46,229,157', r: 1, rot: Math.random() * 6, vr: (Math.random() - .5) * .4 });
}
(function loop() {
    if (!fxx || !board) return;
    const r = board.getBoundingClientRect();
    fxx.clearRect(0, 0, r.width, r.height);
    for (const p of PA) {
        p.x += p.vx; p.y += p.vy; p.vy += p.g; p.l--;
        if (p.vr) p.rot += p.vr;
        const a = Math.max(0, p.l / p.m);
        fxx.globalAlpha = Math.min(1, a * 1.4);
        if (p.r) {
            fxx.save(); fxx.translate(p.x, p.y); fxx.rotate(p.rot);
            fxx.fillStyle = 'rgb(' + p.c + ')';
            fxx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
            fxx.restore();
        } else {
            fxx.globalCompositeOperation = 'lighter';
            fxx.fillStyle = 'rgba(' + p.c + ',1)';
            fxx.beginPath(); fxx.arc(p.x, p.y, p.s * (.4 + a * .6), 0, 7); fxx.fill();
            fxx.globalCompositeOperation = 'source-over';
        }
    }
    fxx.globalAlpha = 1;
    for (let i = PA.length - 1; i >= 0; i--) if (PA[i].l <= 0) PA.splice(i, 1);
    requestAnimationFrame(loop);
})();
const center = c => {
    const b = board.getBoundingClientRect(), r = c.getBoundingClientRect();
    return [r.left - b.left + r.width / 2, r.top - b.top + r.height / 2];
};

let streak = 0, boardShown = false;
function scan() {
    if (!gridEl) return;
    const cells = [...gridEl.children];
    let safe = 0;
    cells.forEach((c, i) => {
        if (c.classList.contains('safe')) safe++;
        const st = c.classList.contains('safe') ? 'safe' : c.classList.contains('mine') ? 'mine' : c.classList.contains('revealed') ? 'ghost' : '';
        if (!st || c.dataset.art === st) return;
        c.dataset.art = st;
        const k = (i * 7 + ((minesInput.value | 0) * 3)) % 6;
        if (st === 'safe') {
            c.style.setProperty('--gr', GEMS[k][1]);
            c.innerHTML = gemSVG(k);
            streak++;
            const [x, y] = center(c);
            burst(x, y, GEMS[k][1], 18, 4.5);
            burst(x, y, '255,255,255', 6, 2.5, 22);
            tone(440 + streak * 38, .14, .05, 'triangle');
            tone(660 + streak * 38, .2, .035, 'sine', .05);
        } else if (st === 'mine') {
            const hit = c.dataset.waiting === 'true';
            c.innerHTML = bombSVG(hit);
            if (hit) {
                c.classList.add('hit');
                const [x, y] = center(c);
                burst(x, y, '255,170,50', 42, 8, 48, .15);
                burst(x, y, '255,80,60', 24, 5, 36, .1);
                burst(x, y, '255,255,200', 12, 10, 20, 0);
                const r = document.createElement('div');
                r.className = 'ring';
                r.style.left = x + 'px'; r.style.top = y + 'px';
                r.style.width = '40px'; r.style.height = '40px';
                board.appendChild(r);
                setTimeout(() => r.remove(), 750);
                boom();
                const a = document.getElementById('screen-mines');
                if (a) { a.classList.remove('shake'); void a.offsetWidth; a.classList.add('shake'); }
            } else {
                c.style.animationDelay = (.12 + Math.random() * .35) + 's';
            }
        } else {
            c.classList.add('ghost');
            const g = (i * 7 + ((minesInput.value | 0) * 3)) % 6;
            c.style.setProperty('--gr', GEMS[g][1]);
            c.innerHTML = gemSVG(g);
            c.style.animationDelay = (.15 + Math.random() * .4) + 's';
        }
    });
    hud(safe);
}
if (gridEl) new MutationObserver(scan).observe(gridEl, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'data-waiting'] });

const total = () => 25 - (parseInt(minesInput.value) || 3);
function Cn(n, k) { let r = 1; for (let i = 1; i <= k; i++) r = r * (n - k + i) / i; return r; }
function mult(m, k) { return k === 0 ? .8 : Math.round(.97 * Cn(25, k) / Cn(25 - m, k) * 100) / 100; }
function maxMult(m) { let k = 25 - m; return Math.round(.97 * Cn(25, k) / Cn(25 - m, k) * 100) / 100; }
const RN = ['минимальный','низкий','средний','высокий','экстремальный'];
function riskUI() {
    if (!minesInput) return;
    let m = Math.min(24, Math.max(1, parseInt(minesInput.value) || 3));
    const rmark = document.getElementById('rmark'); if (rmark) rmark.style.left = ((m - 1) / 23 * 100) + '%';
    const rname = document.getElementById('rname'); if (rname) rname.textContent = RN[m < 3 ? 0 : m < 6 ? 1 : m < 11 ? 2 : m < 18 ? 3 : 4];
    const rmax = document.getElementById('rmax'); if (rmax) rmax.textContent = 'x' + (maxMult(m) >= 1000 ? maxMult(m).toFixed(0) : maxMult(m).toFixed(2));
    document.querySelectorAll('#mchips .chip').forEach(b => b.classList.toggle('on', +b.dataset.m === m));
    const pcnt = document.getElementById('pcnt'); if (pcnt && gridEl) pcnt.textContent = (gridEl.querySelectorAll('.safe').length) + ' / ' + (25 - m);
}
function hud(safe) {
    if (!minesInput) return;
    const m = parseInt(minesInput.value) || 3;
    const pbar = document.getElementById('pbar'); if (pbar) pbar.style.width = Math.min(100, safe / (25 - m) * 100) + '%';
    const pcnt = document.getElementById('pcnt'); if (pcnt) pcnt.textContent = safe + ' / ' + (25 - m);
    if (board) board.classList.toggle('live', minesGameStarted);
    const nx = safe + 1 <= 25 - m ? mult(m, safe + 1) : null, pr = (25 - m - safe) / (25 - safe);
    const nextInfo = document.getElementById('nextInfo');
    if (nextInfo) nextInfo.innerHTML = minesGameStarted && nx ? 'x' + nx.toFixed(2) + ' <small>· ' + Math.round(pr * 100) + '% безопасно</small>' : '—';
}
if (actionBtn) new MutationObserver(() => {
    const t = actionBtn.textContent;
    actionBtn.classList.toggle('cash', t.indexOf('Забрать') === 0);
    actionBtn.classList.toggle('busy', /Запуск|Обработка/.test(t));
    hud(gridEl ? gridEl.querySelectorAll('.safe').length : 0);
}).observe(actionBtn, { childList: true, characterData: true, subtree: true, attributes: true });
if (minesMultiplierEl) new MutationObserver(() => {
    minesMultiplierEl.classList.remove('pulse'); void minesMultiplierEl.offsetWidth; minesMultiplierEl.classList.add('pulse');
}).observe(minesMultiplierEl, { childList: true, characterData: true, subtree: true });
if (actionBtn) new MutationObserver(() => {
    if (minesGameStarted && !boardShown) {
        boardShown = true; streak = 0;
        if (board) board.classList.remove('lost', 'won');
        if (board) board.classList.add('played');
        if (minesMultiplierEl) minesMultiplierEl.classList.remove('dead');
        if (minesWinAmountEl) minesWinAmountEl.classList.remove('dead');
    }
    if (!minesGameStarted) boardShown = false;
}).observe(actionBtn, { childList: true, subtree: true, characterData: true });

function banner(t, s, c) {
    const b = document.getElementById('banner'); if (!b) return;
    b.querySelector('b').textContent = t;
    b.querySelector('b').style.color = c;
    const sp = b.querySelector('span'); sp.textContent = s; sp.style.setProperty('--c', c);
    b.classList.remove('on'); void b.offsetWidth; b.classList.add('on');
}
window.addEventListener('mines:end', e => {
    const d = e.detail, cur = isDemoMode ? 'DEMO' : 'GRAM';
    if (board) { board.classList.remove('live'); board.classList.add(d.win ? 'won' : 'lost'); }
    streak = 0;
    if (d.win) {
        banner('ВЫИГРЫШ', '+' + d.amount + ' ' + cur + ' · x' + (+d.mult).toFixed(2), '#2ee59d');
        if (board) { const r = board.getBoundingClientRect(); confetti(r.width / 2, r.height / 2, 90); }
        [523, 659, 784, 1047].forEach((f, i) => tone(f, .22, .05, 'sine', i * .07));
    } else {
        banner('МИНА!', '−' + fmt(d.bet) + ' ' + cur, '#ff4d6a');
    }
    const h = document.createElement('div');
    h.className = 'hc ' + (d.win ? 'w' : '');
    h.style.setProperty('--c', d.win ? '#2ee59d' : '#ff4d6a');
    h.textContent = d.win ? 'x' + (+d.mult).toFixed(2) : 'x0';
    const hist = document.getElementById('hist');
    if (hist) { hist.prepend(h); while (hist.children.length > 8) hist.lastChild.remove(); }
    if (!d.win) {
        if (minesMultiplierEl) minesMultiplierEl.classList.add('dead');
        if (minesWinAmountEl) minesWinAmountEl.classList.add('dead');
    }
    showResult({
        win: d.win,
        bet: d.bet,
        mult: d.mult,
        payout: d.amount,
        name: d.win ? 'МИНЫ' : '',
        emoji: d.win ? '💎' : '💣',
        sub: d.win ? 'Выигрыш зачислен на баланс' : '',
        btn1: d.win ? 'Забрать' : 'Продолжить',
        btn2: null
    });
});
function fmt(n) { return (+n).toFixed(2); }

document.querySelectorAll('#mchips .chip').forEach(b => b.onclick = () => {
    if (minesGameStarted) return;
    minesInput.value = b.dataset.m; riskUI();
});
if (minesInput) minesInput.addEventListener('input', riskUI);
document.addEventListener('click', e => { if (e.target.closest && e.target.closest('.chip')) tone(600, .04, .03, 'triangle'); });

if (actionBtn) actionBtn.onclick = startGame;
initGrid();
riskUI();
hud(0);
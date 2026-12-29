// level.js — карточка уровня + анимация перехода
import * as core from './core.js';

const LEVEL_NAMES = { 1: 'Начальный', 2: 'Продвинутый', 3: 'Мастер' };
const LEVEL_FEATURES = {
    1: 'Игры · Без вывода',
    2: 'Вывод · Личные чеки · Лимит 5 GRAM/нед',
    3: 'Лимит 15 GRAM/нед · Дайс'
};

let cachedInfo = null;

export async function renderLevelCard() {
    const data = await core.apiCall('/api/level/info', {});
    if (!data || data.error) return;
    cachedInfo = data;

    const lvl = data.level || 1;
    const container = document.getElementById('levelCard');
    if (!container) return;

    const next = data.next_level;
    let body = '';

    const grad = lvl >= 3 ? 'linear-gradient(135deg,#fbbf24,#f59e0b)' : lvl === 2 ? 'linear-gradient(135deg,#8b5cf6,#6d28d9)' : 'linear-gradient(135deg,#3b82f6,#2563eb)';

    body += `<div class="lvl-card-head">
        <div>
            <div class="lvl-kicker">Текущий уровень</div>
            <div class="lvl-name">L${lvl} · ${LEVEL_NAMES[lvl] || ''}</div>
        </div>
        <div class="lvl-badge-big" style="background:${grad};">L${lvl}</div>
    </div>
    <div class="lvl-features">${LEVEL_FEATURES[lvl] || ''}</div>`;

    if (next) {
        const reqDep = data.req_deposit || 0;
        const reqWag = data.req_wagered || 0;
        const reqRefs = data.req_refs || 0;
        const curRefs = lvl === 1 ? (data.refs_with_deposit || 0) : (data.refs_all || 0);

        const refsBar = reqRefs > 0
            ? progressBar(lvl === 1 ? 'Рефералов с депозитом' : 'Рефералов', curRefs, reqRefs, '', true)
            : '';

        body += `<div class="lvl-req-title">Для перехода на L${next}:</div>
            ${progressBar('Пополнено', data.total_deposited || 0, reqDep, 'GRAM')}
            ${progressBar('Оборот', data.total_wagered || 0, reqWag, 'GRAM')}
            ${refsBar}`;

        if (data.can_upgrade) {
            if (data.can_pay) {
                body += `<button class="lvl-upgrade-btn" onclick="tryLevelUpgrade()">Перейти на L${next} · ${data.cost} GRAM</button>`;
            } else {
                body += `<button class="lvl-upgrade-btn" disabled>Условия выполнены · нужно ${data.cost} GRAM</button>`;
            }
        } else {
            const left = [];
            if ((data.total_deposited || 0) < reqDep) left.push(`+${(reqDep - (data.total_deposited || 0)).toFixed(2)} GRAM депозит`);
            if ((data.total_wagered || 0) < reqWag) left.push(`+${(reqWag - (data.total_wagered || 0)).toFixed(2)} GRAM оборот`);
            if (reqRefs > 0 && curRefs < reqRefs) left.push(`+${reqRefs - curRefs} реф.`);
            body += `<div class="lvl-left-hint">Осталось: ${left.join(' · ') || 'ничего'}</div>`;
        }
    } else {
        body += `<div class="lvl-max">🏆 Максимальный уровень</div>`;
    }

    container.innerHTML = body;
    updateLevelBadge(lvl);
}

function progressBar(label, cur, max, unit, isCount) {
    const pct = Math.min(100, max > 0 ? (cur / max) * 100 : 0);
    const curTxt = isCount ? `${cur}` : `${cur.toFixed(2)}${unit ? ' ' + unit : ''}`;
    const maxTxt = isCount ? `${max}` : `${max}${unit ? ' ' + unit : ''}`;
    const done = cur >= max;
    return `<div class="lvl-progress-row ${done ? 'done' : ''}">
        <div class="lvl-progress-top">
            <span class="lbl">${done ? '✓ ' : ''}${label}</span>
            <span class="val">${curTxt} / ${maxTxt}</span>
        </div>
        <div class="lvl-progress-bar"><i style="width:${pct}%"></i></div>
    </div>`;
}

function updateLevelBadge(level) {
    const badge = document.getElementById('level-badge');
    if (!badge) return;
    badge.innerText = `L${level}`;
    badge.style.background = level >= 3
        ? 'linear-gradient(135deg,#fbbf24,#f59e0b)'
        : level === 2
            ? 'linear-gradient(135deg,#8b5cf6,#6d28d9)'
            : 'linear-gradient(135deg,#3b82f6,#2563eb)';
}

window.tryLevelUpgrade = async function() {
    const info = cachedInfo;
    if (!info) return;
    if (!confirm(`Перейти на уровень ${info.next_level}?\nБудет списано ${info.cost} GRAM с баланса.`)) return;

    const res = await core.apiCall('/api/level/upgrade', {});
    if (res && res.error) {
        core.showToast(res.error, false);
        return;
    }

    const oldLevel = info.level;
    const newLevel = res.new_level;
    await core.syncBalance();
    showLevelUpAnimation(oldLevel, newLevel);
    renderLevelCard();
}

function showLevelUpAnimation(oldLevel, newLevel) {
    const overlay = document.getElementById('levelUpOverlay');
    if (!overlay) return;

    const titleEl = overlay.querySelector('#levelUpTitle');
    const subEl = overlay.querySelector('#levelUpSub');
    if (titleEl) titleEl.innerText = `LEVEL ${newLevel}`;
    if (subEl) subEl.innerText = LEVEL_FEATURES[newLevel] || '';

    overlay.style.display = 'flex';
    overlay.style.opacity = '0';
    requestAnimationFrame(() => overlay.style.opacity = '1');

    try { window.Telegram?.WebApp?.HapticFeedback?.notificationOccurred('success'); } catch (e) {}

    startConfetti(overlay);

    const bolts = overlay.querySelectorAll('.level-bolt');
    bolts.forEach((b, i) => {
        b.style.opacity = '0';
        setTimeout(() => {
            b.style.transition = 'opacity .3s';
            b.style.opacity = '1';
            setTimeout(() => { b.style.opacity = '0.4'; }, 400);
        }, i * 120);
    });

    const btn = overlay.querySelector('#levelUpContinueBtn');
    if (btn) {
        btn.onclick = () => {
            overlay.style.opacity = '0';
            setTimeout(() => {
                overlay.style.display = 'none';
                overlay.style.opacity = '1';
                stopConfetti();
            }, 400);
        };
    }
}

let confettiRAF = null;
let confettiParticles = [];

function startConfetti(overlay) {
    const canvas = overlay.querySelector('#levelUpConfetti');
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = window.innerWidth * dpr;
    canvas.height = window.innerHeight * dpr;
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);

    const W = window.innerWidth, H = window.innerHeight;
    const colors = ['#3b82f6', '#8b5cf6', '#10B981', '#fbbf24', '#ec4899', '#38bdf8', '#ffffff'];
    confettiParticles = [];
    for (let i = 0; i < 160; i++) {
        confettiParticles.push({
            x: Math.random() * W,
            y: -20 - Math.random() * H * 0.5,
            vx: (Math.random() - 0.5) * 4,
            vy: 2 + Math.random() * 5,
            size: 4 + Math.random() * 8,
            color: colors[Math.floor(Math.random() * colors.length)],
            rot: Math.random() * Math.PI * 2,
            rotSpeed: (Math.random() - 0.5) * 0.4,
            shape: Math.random() < 0.3 ? 'rect' : 'circle',
        });
    }

    const start = performance.now();
    function loop(now) {
        const t = (now - start) / 1000;
        ctx.clearRect(0, 0, W, H);

        confettiParticles.forEach(p => {
            p.x += p.vx;
            p.y += p.vy;
            p.vy += 0.1;
            p.vx *= 0.995;
            p.rot += p.rotSpeed;

            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rot);
            ctx.fillStyle = p.color;
            ctx.globalAlpha = Math.max(0, 1 - Math.max(0, (t - 3.5) / 2));

            if (p.shape === 'rect') {
                ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 1.6);
            } else {
                ctx.beginPath();
                ctx.arc(0, 0, p.size / 2, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.restore();
        });

        if (t < 6) {
            confettiRAF = requestAnimationFrame(loop);
        } else {
            ctx.clearRect(0, 0, W, H);
        }
    }
    confettiRAF = requestAnimationFrame(loop);
}

function stopConfetti() {
    if (confettiRAF) cancelAnimationFrame(confettiRAF);
    confettiRAF = null;
    const overlay = document.getElementById('levelUpOverlay');
    const canvas = overlay?.querySelector('#levelUpConfetti');
    if (canvas) {
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
}
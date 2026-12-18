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

    const current = lvl;
    const next = data.next_level;

    let body = '';

    // Текущий уровень
    body += `<div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:14px;">
        <div>
            <div style="font-size:11px; color:#8E9299; letter-spacing:1px; text-transform:uppercase; margin-bottom:2px;">Текущий уровень</div>
            <div style="font-size:22px; font-weight:800; color:#fff;">L${lvl} · ${LEVEL_NAMES[lvl]}</div>
        </div>
        <div style="width:48px; height:48px; border-radius:14px; background:linear-gradient(135deg, ${lvl>=3?'#fbbf24,#f59e0b':lvl===2?'#7B61FF,#5B47D6':'#3b82f6,#2563eb'}); display:flex; align-items:center; justify-content:center; font-size:20px; font-weight:900; color:#fff; box-shadow:0 4px 14px rgba(123,97,255,.3);">L${lvl}</div>
    </div>
    <div style="font-size:12px; color:#8E9299; margin-bottom:14px;">${LEVEL_FEATURES[lvl]}</div>`;

    if (next) {
        // Условия для следующего уровня
        const reqDep = data.req_deposit || 0;
        const reqWag = data.req_wagered || 0;
        const reqRefs = data.req_refs || 0;
        const curRefs = lvl === 1 ? (data.refs_with_deposit || 0) : (data.refs_all || 0);

        body += `<div style="border-top:1px solid rgba(255,255,255,.06); padding-top:14px; margin-bottom:14px;">
            <div style="font-size:13px; font-weight:700; color:#fff; margin-bottom:10px;">Для перехода на L${next}:</div>
            ${progressBar('Пополнено', data.total_deposited || 0, reqDep, 'GRAM')}
            ${progressBar('Оборот', data.total_wagered || 0, reqWag, 'GRAM')}
            ${progressBar(lvl===1 ? 'Рефералов с депозитом ≥0.1' : 'Рефералов', curRefs, reqRefs, '', true)}
        </div>`;

        // Кнопка
        if (data.can_upgrade) {
            if (data.can_pay) {
                body += `<button id="levelUpgradeBtn" onclick="tryLevelUpgrade()" style="width:100%; padding:14px; border:none; border-radius:12px; background:linear-gradient(135deg,#7B61FF,#5B47D6); color:#fff; font-weight:800; font-size:14px; cursor:pointer; font-family:inherit; box-shadow:0 6px 18px rgba(123,97,255,.35);">Перейти на L${next} · ${data.cost} GRAM</button>`;
            } else {
                body += `<button disabled style="width:100%; padding:14px; border:none; border-radius:12px; background:rgba(255,255,255,.04); color:#5A6070; font-weight:700; font-size:13px; font-family:inherit;">Все условия выполнены · нужно ${data.cost} GRAM на балансе</button>`;
            }
        } else {
            const left = [];
            if ((data.total_deposited || 0) < reqDep) left.push(`+${(reqDep - (data.total_deposited||0)).toFixed(2)} GRAM пополнить`);
            if ((data.total_wagered || 0) < reqWag) left.push(`+${(reqWag - (data.total_wagered||0)).toFixed(2)} GRAM отыграть`);
            if (curRefs < reqRefs) left.push(`+${reqRefs - curRefs} реф.`);
            body += `<div style="text-align:center; font-size:12px; color:#8E9299; padding:10px; background:rgba(255,255,255,.02); border-radius:10px;">Осталось: ${left.join(' · ') || 'ничего'}</div>`;
        }
    } else {
        body += `<div style="text-align:center; padding:12px; background:rgba(251,191,36,.08); border:1px solid rgba(251,191,36,.2); border-radius:10px; font-size:12px; color:#fbbf24; font-weight:600;">🏆 Максимальный уровень</div>`;
    }

    container.innerHTML = body;
    updateLevelBadge(lvl);
}

function progressBar(label, cur, max, unit, isCount) {
    const pct = Math.min(100, max > 0 ? (cur / max) * 100 : 0);
    const curTxt = isCount ? `${cur}` : `${cur.toFixed(2)}${unit ? ' '+unit : ''}`;
    const maxTxt = isCount ? `${max}` : `${max}${unit ? ' '+unit : ''}`;
    const done = cur >= max;
    return `<div style="margin-bottom:10px;">
        <div style="display:flex; justify-content:space-between; font-size:12px; margin-bottom:4px;">
            <span style="color:${done?'#10B981':'#cbd5e1'}; font-weight:600;">${done?'✓ ':''}${label}</span>
            <span style="color:${done?'#10B981':'#8E9299'}; font-weight:700;">${curTxt} / ${maxTxt}</span>
        </div>
        <div style="width:100%; height:6px; background:rgba(255,255,255,.06); border-radius:4px; overflow:hidden;">
            <div style="width:${pct}%; height:100%; background:${done?'linear-gradient(90deg,#10B981,#059669)':'linear-gradient(90deg,#7B61FF,#5B47D6)'}; transition:width .3s;"></div>
        </div>
    </div>`;
}

function updateLevelBadge(level) {
    const badge = document.getElementById('level-badge');
    if (!badge) return;
    badge.innerText = `L${level}`;
    badge.style.background = level >= 3
        ? 'linear-gradient(135deg,#fbbf24,#f59e0b)'
        : level === 2
            ? 'linear-gradient(135deg,#7B61FF,#5B47D6)'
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

    // Анимация
    const oldLevel = info.level;
    const newLevel = res.new_level;
    await core.syncBalance();
    showLevelUpAnimation(oldLevel, newLevel);
    renderLevelCard();
};

// ===== АНИМАЦИЯ LEVEL UP =====
function showLevelUpAnimation(oldLevel, newLevel) {
    const overlay = document.getElementById('levelUpOverlay');
    if (!overlay) {
        console.log('[LEVEL] overlay not found');
        return;
    }

    // Заголовок
    const titleEl = overlay.querySelector('#levelUpTitle');
    const subEl = overlay.querySelector('#levelUpSub');
    if (titleEl) titleEl.innerText = `LEVEL ${newLevel}`;
    if (subEl) subEl.innerText = LEVEL_FEATURES[newLevel] || '';

    // Показать
    overlay.style.display = 'flex';
    overlay.style.opacity = '0';
    requestAnimationFrame(() => overlay.style.opacity = '1');

    // Вибрация
    try { window.Telegram?.WebApp?.HapticFeedback?.notificationOccurred('success'); } catch(e){}

    // Конфетти
    startConfetti(overlay);

    // Молнии — пульсируют
    const bolts = overlay.querySelectorAll('.level-bolt');
    bolts.forEach((b, i) => {
        b.style.opacity = '0';
        setTimeout(() => {
            b.style.transition = 'opacity .3s';
            b.style.opacity = '1';
            setTimeout(() => {
                b.style.opacity = '0.4';
            }, 400);
        }, i * 120);
    });

    // Кнопка "Продолжить"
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
    const colors = ['#7B61FF', '#5B47D6', '#10B981', '#fbbf24', '#ec4899', '#38bdf8', '#ffffff'];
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
                ctx.fillRect(-p.size/2, -p.size/2, p.size, p.size * 1.6);
            } else {
                ctx.beginPath();
                ctx.arc(0, 0, p.size/2, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.restore();
        });

        // Убираем упавшие вниз (если долго)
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
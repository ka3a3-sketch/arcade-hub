// --- START OF FILE cases.js ---
import { tg, score, updateBalance, showToast, apiCall, isDemoMode, showResult } from './core.js';

const $ = (id) => document.getElementById(id);

// Иконка GRAM (svg в data-uri)
const GRAM_ICON = 'data:image/svg+xml;utf8,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">' +
    '<defs><radialGradient id="g" cx="35%" cy="28%" r="80%">' +
    '<stop offset="0%" stop-color="#bfeaff"/>' +
    '<stop offset="45%" stop-color="#4fa8e0"/>' +
    '<stop offset="100%" stop-color="#0b5a94"/>' +
    '</radialGradient></defs>' +
    '<circle cx="24" cy="24" r="22" fill="#eaf8ff"/>' +
    '<circle cx="24" cy="24" r="19" fill="url(#g)"/>' +
    '<path d="M17 17 H31 M24 17 V33 M18 24 H30" stroke="#fff" stroke-width="2.4" stroke-linecap="round" fill="none"/>' +
    '</svg>'
);

// NFT картинки (как в upgrade.js)
const NFT_IMG = (slug) => `https://fragment.com/file/gifts/${slug}/original.webp`;
const NFT_FALLBACK = (slug) => `https://fragment.com//file/gifts/${slug}/thumb.webp`;

// Иконка для плейсхолдера (если картинка NFT не грузится)
const NFT_PLACEHOLDER = 'data:image/svg+xml;utf8,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">' +
    '<rect width="100" height="100" rx="16" fill="#151b24"/>' +
    '<text y="62" x="50" font-size="44" text-anchor="middle">🎁</text>' +
    '</svg>'
);

let CASES = [];
let currentCase = null;
let busy = false;

// ===== ХЕЛПЕРЫ =====

function prizeImg(p) {
    if (p.type === 'nft') {
        return p.img || NFT_IMG(p.slug);
    }
    return GRAM_ICON;
}

function prizeImgTag(p, cls = '') {
    if (p.type === 'nft') {
        const fb = NFT_PLACEHOLDER;
        return `<img class="${cls}" src="${prizeImg(p)}" alt="" loading="lazy"
            onerror="if(this.src.indexOf('thumb.webp')<0){this.src='${NFT_FALLBACK(p.slug)}'}
                     else{this.onerror=null;this.src='${fb}'}">`;
    }
    return `<img class="${cls}" src="${GRAM_ICON}" alt="">`;
}

function fmtPrice(n) {
    return Number(n).toFixed(2);
}

function escapeHtml(s) {
    if (!s) return '';
    return String(s).replace(/[&<>"']/g, c => (
        { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
    ));
}

// ===== РЕНДЕР СЕТКИ =====

export async function renderCasesScreen() {
    const grid = $('casesGrid');
    if (!grid) return;

    grid.innerHTML = '<div style="grid-column:1/-1;text-align:center;color:#8E9299;padding:24px;font-size:13px;">Загрузка…</div>';

    const res = await apiCall('/api/cases/list', null, 'GET');
    if (!res || res.error) {
        grid.innerHTML = `<div style="grid-column:1/-1;text-align:center;color:#EF4444;padding:24px;font-size:13px;">${escapeHtml(res?.error || 'Ошибка загрузки')}</div>`;
        return;
    }

    CASES = res.cases || [];
    if (!CASES.length) {
        grid.innerHTML = '<div style="grid-column:1/-1;text-align:center;color:#8E9299;padding:24px;font-size:13px;">Кейсов пока нет</div>';
        return;
    }

    grid.innerHTML = CASES.map(c => {
        const isFree = (c.price === 0);
        const priceChip = isFree
            ? '<span class="badge free">FREE</span>'
            : `<div class="price-chip"><img src="${GRAM_ICON}" alt=""><span>${fmtPrice(c.price)}</span></div>`;
        return `
            <div class="case-card" data-id="${c.id}" style="background:${c.bg || 'linear-gradient(160deg,#1e2430,#070a0f)'}">
                <div class="case-art">
                    <img class="chest" src="${chestDataUri(c.chest)}" alt="">
                </div>
                <div class="case-name pixel">${escapeHtml(c.name)}</div>
                ${priceChip}
            </div>
        `;
    }).join('');

    grid.querySelectorAll('.case-card').forEach(card => {
        card.addEventListener('click', () => {
            const c = CASES.find(x => x.id === card.dataset.id);
            if (c) openCaseModal(c);
        });
    });

    // История — отдельная функция, при желании можно вызвать loadHistory()
    loadHistory();
}

// ===== SVG СУНДУКА (простой) =====
function chestDataUri(kind) {
    const colors = {
        free:      { body: '#3f4452', lid: '#525a6b', trim: '#b6bfd0', glow: '#5b8cff' },
        stone:     { body: '#6c7079', lid: '#828792', trim: '#d3d8e2', glow: '#9aa3b2' },
        gold:      { body: '#b8902a', lid: '#dcb14a', trim: '#fff0b8', glow: '#e0a83a' },
        diamond:   { body: '#2a6f9e', lid: '#3f8fc4', trim: '#c9f0ff', glow: '#4fb3e8' },
        amethyst:  { body: '#4b2d7a', lid: '#6b3fa8', trim: '#e0c8ff', glow: '#8b5cf6' },
        emerald:   { body: '#1f7a4a', lid: '#2e9e63', trim: '#a8f5c8', glow: '#3ecf8e' },
        obsidian:  { body: '#1a1a24', lid: '#2a2a3a', trim: '#6a5aa0', glow: '#4b2d7a' },
        nether:    { body: '#5a1f1f', lid: '#7a2a2a', trim: '#ff9a55', glow: '#e5484d' },
    };
    const c = colors[kind] || colors.stone;
    return 'data:image/svg+xml;utf8,' + encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96">` +
        `<defs><radialGradient id="gl" cx="50%" cy="45%" r="55%">` +
        `<stop offset="0%" stop-color="${c.glow}" stop-opacity=".55"/>` +
        `<stop offset="100%" stop-color="${c.glow}" stop-opacity="0"/></radialGradient></defs>` +
        `<ellipse cx="48" cy="52" rx="44" ry="38" fill="url(#gl)"/>` +
        `<rect x="16" y="42" width="64" height="38" rx="4" fill="${c.body}" stroke="${c.trim}" stroke-width="2"/>` +
        `<rect x="14" y="22" width="68" height="22" rx="4" fill="${c.lid}" stroke="${c.trim}" stroke-width="2"/>` +
        `<rect x="42" y="45" width="12" height="14" rx="2" fill="${c.trim}"/>` +
        `<rect x="46" y="50" width="4" height="6" rx="1" fill="#111"/>` +
        `<circle cx="24" cy="46" r="1.4" fill="${c.trim}"/><circle cx="72" cy="46" r="1.4" fill="${c.trim}"/>` +
        `<circle cx="24" cy="74" r="1.4" fill="${c.trim}"/><circle cx="72" cy="74" r="1.4" fill="${c.trim}"/>` +
        `</svg>`
    );
}

// ===== МОДАЛКА С ПРИЗАМИ =====

function openCaseModal(c) {
    closeCaseModal();
    currentCase = c;
    busy = false;

    const totalChance = c.prizes.reduce((s, p) => s + (Number(p.chance) || 0), 0) || 100;
    const isFree = (c.price === 0);

    const back = document.createElement('div');
    back.className = 'case-modal-back';
    back.id = 'caseModal';
    back.innerHTML = `
        <div class="case-modal">
            <div class="case-modal-head">
                <img class="case-modal-chest" src="${chestDataUri(c.chest)}" alt="">
                <div style="flex:1;min-width:0;">
                    <div class="case-modal-title pixel">${escapeHtml(c.name)}</div>
                    <div class="case-modal-price">${isFree ? 'Бесплатно' : fmtPrice(c.price) + ' GRAM'}</div>
                </div>
                <button class="case-modal-close" id="caseModalClose">✕</button>
            </div>
            <div class="case-modal-prizes">
                ${c.prizes.map(p => {
                    const chancePct = (Number(p.chance) / totalChance * 100).toFixed(2);
                    return `
                        <div class="case-prize">
                            ${prizeImgTag(p, 'case-prize-img')}
                            <div class="case-prize-name">${escapeHtml(p.name)}</div>
                            <div class="case-prize-meta">
                                <span class="case-prize-price">${fmtPrice(p.price)}</span>
                                <span class="case-prize-chance">${chancePct}%</span>
                            </div>
                        </div>
                    `;
                }).join('')}
            </div>
            <button class="case-open-btn" id="caseOpenBtn">
                ${isFree ? 'Открыть бесплатно' : 'Открыть за ' + fmtPrice(c.price) + ' GRAM'}
            </button>
        </div>
    `;
    document.body.appendChild(back);

    $('caseModalClose').onclick = closeCaseModal;
    back.addEventListener('click', (e) => { if (e.target === back) closeCaseModal(); });
    $('caseOpenBtn').onclick = () => openCase(c);
}

function closeCaseModal() {
    const m = $('caseModal');
    if (m) m.remove();
    currentCase = null;
}

// ===== ОТКРЫТИЕ =====

async function openCase(c) {
    if (busy) return;
    if (!isDemoMode && score < c.price) {
        showToast('Недостаточно GRAM', false);
        return;
    }

    busy = true;
    const btn = $('caseOpenBtn');
    if (btn) { btn.disabled = true; btn.textContent = 'Открываем…'; }

    const res = await apiCall('/api/cases/open', { case_id: c.id }, 'POST');
    if (!res || res.error) {
        busy = false;
        if (btn) { btn.disabled = false; btn.textContent = 'Открыть'; }
        showToast(res?.error || 'Ошибка открытия', false);
        return;
    }

    updateBalance(res.new_balance);
    closeCaseModal();

    const prize = res.prize;
    showRoulette(c, prize, () => {
        busy = false;
        showCaseResult(c, prize);
        loadHistory();
    });
}

// ===== РУЛЕТКА =====

function showRoulette(c, prize, onDone) {
    const fs = document.createElement('div');
    fs.className = 'case-fs-back';
    fs.id = 'caseFs';
    fs.innerHTML = `
        <div class="case-fs-title pixel">ОТКРЫВАЕМ…</div>
        <div class="case-fs-roulette">
            <div class="case-fs-marker"></div>
            <div class="case-fs-track" id="caseFsTrack"></div>
        </div>
    `;
    document.body.appendChild(fs);

    const track = $('caseFsTrack');
    const ITEMS = 40;
    const WIN_INDEX = 35;
    const items = [];

    for (let i = 0; i < ITEMS; i++) {
        if (i === WIN_INDEX) {
            items.push(prize);
        } else {
            items.push(c.prizes[Math.floor(Math.random() * c.prizes.length)]);
        }
    }

    track.innerHTML = items.map(p => `
        <div class="case-fs-item">
            ${prizeImgTag(p, 'case-fs-item-img')}
            <div class="case-fs-item-name">${escapeHtml(p.name)}</div>
        </div>
    `).join('');

    // Вычисляем offset чтобы winner был в центре
    const itemW = 112;
    const gap = 10;
    const step = itemW + gap;
    const containerW = fs.querySelector('.case-fs-roulette').clientWidth || 340;
    const targetOffset = WIN_INDEX * step - (containerW / 2 - itemW / 2);
    const jitter = (Math.random() - 0.5) * 40;

    // Стартовое состояние
    track.style.transform = 'translateX(0)';

    const duration = 3200;

    requestAnimationFrame(() => {
        track.style.transition = `transform ${duration}ms cubic-bezier(.12,.7,.15,1)`;
        track.style.transform = `translateX(${-targetOffset - jitter}px)`;
    });

    // Звуковой тик (простой, по желанию)
    let tickInterval = null;
    try {
        if (tg && tg.HapticFeedback) tg.HapticFeedback.impactOccurred('light');
    } catch (e) {}

    tickInterval = setInterval(() => {
        try { if (tg && tg.HapticFeedback) tg.HapticFeedback.selectionChanged(); } catch (e) {}
    }, 90);

    setTimeout(() => {
        if (tickInterval) clearInterval(tickInterval);
        try { if (tg && tg.HapticFeedback) tg.HapticFeedback.notificationOccurred('success'); } catch (e) {}

        // Удаляем рулетку и показываем результат
        fs.style.transition = 'opacity .25s';
        fs.style.opacity = '0';
        setTimeout(() => {
            fs.remove();
            if (typeof onDone === 'function') onDone();
        }, 260);
    }, duration + 400);
}

// ===== ПОКАЗ РЕЗУЛЬТАТА =====

function showCaseResult(c, prize) {
    const isNft = prize.type === 'nft';
    const bet = c.price || 0;
    const payout = prize.price || 0;
    const mult = bet > 0 ? (payout / bet) : 0;

    if (isNft) {
        showResult({
            win: true,
            bet: bet,
            mult: mult,
            payout: payout,
            name: prize.name,
            gift: { img: prizeImg(prize), emoji: '🎁' },
            sub: 'Подарок в инвентаре',
            btn1: 'Забрать',
            btn2: 'В инвентарь',
            onBtn2: () => { if (window.openScreen) window.openScreen('inventory'); }
        });
    } else {
        showResult({
            win: true,
            bet: bet,
            mult: mult,
            payout: payout,
            name: prize.name,
            emoji: '💰',
            sub: 'Зачислено на баланс',
            btn1: 'Забрать',
            btn2: null
        });
    }
}

// ===== ИСТОРИЯ =====

async function loadHistory() {
    const box = $('casesHistory');
    if (!box) return;

    box.innerHTML = '<div style="text-align:center;color:#8E9299;padding:12px;font-size:12px;">Загрузка…</div>';

    const res = await apiCall('/api/cases/history', {}, 'POST');
    if (!res || res.error) {
        box.innerHTML = `<div style="text-align:center;color:#8E9299;padding:12px;font-size:12px;">История пуста</div>`;
        return;
    }

    const history = res.history || [];
    if (!history.length) {
        box.innerHTML = '<div style="text-align:center;color:#8E9299;padding:12px;font-size:12px;">Пока ничего не открыто</div>';
        return;
    }

    box.innerHTML = history.slice(0, 30).map(h => {
        const isNft = h.prize_type === 'nft';
        const img = isNft && h.gift_slug
            ? `<img src="${NFT_IMG(h.gift_slug)}" alt="" onerror="this.onerror=null;this.src='${NFT_FALLBACK(h.gift_slug)}'">`
            : `<img src="${GRAM_ICON}" alt="">`;
        const date = h.created_at ? new Date(h.created_at).toLocaleString() : '';
        return `
            <div class="case-history-row">
                ${img}
                <div class="case-history-info">
                    <div class="case-history-name">${escapeHtml(h.prize_name)}</div>
                    <div class="case-history-meta">${escapeHtml(h.case_name || '')} · ${escapeHtml(date)}</div>
                </div>
                <div class="case-history-price">${fmtPrice(h.prize_price)}</div>
            </div>
        `;
    }).join('');
}

// ===== ПУБЛИЧНАЯ ИНИЦИАЛИЗАЦИЯ =====

export function resetCasesVisuals() {
    // Если экран уже отрисован — просто перерисуем
    renderCasesScreen();
}

window.openCasesScreen = function() {
    if (window.openScreen) window.openScreen('cases');
};
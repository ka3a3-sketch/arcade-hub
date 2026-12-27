// --- START OF FILE cases.js ---
import { tg, score, updateBalance, showToast, apiCall, isDemoMode, showResult, userId } from './core.js';

const $ = (id) => document.getElementById(id);

const GRAM_ICON = 'data:image/svg+xml;utf8,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">' +
    '<defs><radialGradient id="g" cx="35%" cy="28%" r="80%">' +
    '<stop offset="0%" stop-color="#bfeaff"/><stop offset="45%" stop-color="#4fa8e0"/>' +
    '<stop offset="100%" stop-color="#0b5a94"/></radialGradient></defs>' +
    '<circle cx="24" cy="24" r="22" fill="#eaf8ff"/>' +
    '<circle cx="24" cy="24" r="19" fill="url(#g)"/>' +
    '<path d="M17 17 H31 M24 17 V33 M18 24 H30" stroke="#fff" stroke-width="2.4" stroke-linecap="round" fill="none"/>' +
    '</svg>'
);

const NFT_IMG = (slug) => `https://fragment.com/file/gifts/${slug}/original.webp`;
const NFT_FALLBACK = (slug) => `https://fragment.com//file/gifts/${slug}/thumb.webp`;
const NFT_PLACEHOLDER = 'data:image/svg+xml;utf8,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">' +
    '<rect width="100" height="100" rx="16" fill="#151b24"/>' +
    '<text y="62" x="50" font-size="44" text-anchor="middle">🎁</text></svg>'
);

const CHESTS = {
    free:      { body: "#3f4452", lid: "#525a6b", trim: "#b6bfd0", glow: "#5b8cff" },
    stone:     { body: "#6c7079", lid: "#828792", trim: "#d3d8e2", glow: "#9aa3b2" },
    gold:      { body: "#b8902a", lid: "#dcb14a", trim: "#fff0b8", glow: "#e0a83a" },
    diamond:   { body: "#2a6f9e", lid: "#3f8fc4", trim: "#c9f0ff", glow: "#4fb3e8" },
    nether:    { body: "#5a1f1f", lid: "#7a2a2a", trim: "#ff9a55", glow: "#e5484d" },
    emerald:   { body: "#1f7a4a", lid: "#2e9e63", trim: "#a8f5c8", glow: "#3ecf8e" },
    amethyst:  { body: "#4b2d7a", lid: "#6b3fa8", trim: "#e0c8ff", glow: "#8b5cf6" },
    obsidian:  { body: "#1a1a24", lid: "#2a2a3a", trim: "#6a5aa0", glow: "#4b2d7a" },
    romantic:  { body: "#c2185b", lid: "#e91e63", trim: "#ffc2db", glow: "#ff4081" },
    crypto:    { body: "#1565c0", lid: "#1e88e5", trim: "#a8d8ff", glow: "#42a5f5" },
    minecraft: { body: "#8b6b3a", lid: "#a8844a", trim: "#d9b56a", glow: "#7ed957", pixel: true },
};

function chestSVG(opts) {
    const { body, lid, trim, glow, pixel } = opts;
    if (pixel) {
        return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" shape-rendering="crispEdges">
          <defs><linearGradient id="pg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="${glow}" stop-opacity=".4"/>
            <stop offset="100%" stop-color="${glow}" stop-opacity="0"/></linearGradient></defs>
          <ellipse cx="48" cy="50" rx="42" ry="36" fill="url(#pg)"/>
          <ellipse cx="48" cy="82" rx="28" ry="5" fill="#000" opacity=".5"/>
          <rect x="18" y="44" width="60" height="36" fill="${body}" stroke="#000" stroke-width="2"/>
          <rect x="18" y="44" width="60" height="4" fill="${lid}"/>
          <rect x="22" y="52" width="52" height="24" fill="${body}" opacity=".6"/>
          <rect x="18" y="56" width="60" height="1" fill="#000" opacity=".3"/>
          <rect x="18" y="66" width="60" height="1" fill="#000" opacity=".3"/>
          <rect x="16" y="24" width="64" height="22" fill="${lid}" stroke="#000" stroke-width="2"/>
          <rect x="16" y="24" width="64" height="4" fill="${trim}"/>
          <rect x="22" y="30" width="52" height="12" fill="${lid}" opacity=".7"/>
          <rect x="43" y="40" width="10" height="12" fill="${trim}" stroke="#000" stroke-width="1.5"/>
          <rect x="46" y="44" width="4" height="5" fill="#1a1a1a"/>
          <rect x="18" y="44" width="6" height="6" fill="${trim}"/>
          <rect x="72" y="44" width="6" height="6" fill="${trim}"/>
          <rect x="18" y="74" width="6" height="6" fill="${trim}"/>
          <rect x="72" y="74" width="6" height="6" fill="${trim}"/>
        </svg>`;
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96">
      <defs>
        <radialGradient id="gl" cx="50%" cy="46%" r="52%">
          <stop offset="0%" stop-color="${glow}" stop-opacity=".55"/>
          <stop offset="70%" stop-color="${glow}" stop-opacity=".12"/>
          <stop offset="100%" stop-color="${glow}" stop-opacity="0"/></radialGradient>
        <linearGradient id="bd" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${body}"/><stop offset="55%" stop-color="${body}"/>
          <stop offset="100%" stop-color="#000" stop-opacity=".55"/></linearGradient>
        <linearGradient id="bl" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#fff" stop-opacity=".25"/>
          <stop offset="35%" stop-color="#fff" stop-opacity="0"/></linearGradient>
        <linearGradient id="ld" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${lid}"/><stop offset="100%" stop-color="#000" stop-opacity=".45"/></linearGradient>
        <linearGradient id="lt" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#fff" stop-opacity=".3"/>
          <stop offset="100%" stop-color="#fff" stop-opacity="0"/></linearGradient>
        <linearGradient id="tg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#fff" stop-opacity=".6"/>
          <stop offset="40%" stop-color="${trim}"/>
          <stop offset="100%" stop-color="#000" stop-opacity=".35"/></linearGradient>
        <linearGradient id="fl" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#000" stop-opacity=".5"/>
          <stop offset="100%" stop-color="#000" stop-opacity="0"/></linearGradient>
      </defs>
      <ellipse cx="48" cy="52" rx="44" ry="38" fill="url(#gl)"/>
      <ellipse cx="48" cy="82" rx="30" ry="6.5" fill="url(#fl)"/>
      <ellipse cx="48" cy="80" rx="23" ry="4" fill="#000" opacity=".55"/>
      <path d="M16 42 L80 42 L74 80 L22 80 Z" fill="url(#bd)" stroke="url(#tg)" stroke-width="2" stroke-linejoin="round"/>
      <path d="M16 42 L80 42 L74 80 L22 80 Z" fill="url(#bl)"/>
      <path d="M24 48 L72 48 L68 74 L28 74 Z" fill="#000" opacity=".22"/>
      <rect x="20" y="42" width="4" height="38" fill="url(#tg)" opacity=".85"/>
      <rect x="72" y="42" width="4" height="38" fill="url(#tg)" opacity=".85"/>
      <path d="M17 22 L79 22 L83 34 L13 34 Z" fill="url(#ld)" stroke="url(#tg)" stroke-width="2" stroke-linejoin="round"/>
      <path d="M17 22 L79 22 L83 34 L13 34 Z" fill="url(#lt)"/>
      <path d="M13 34 L83 34 L83 38 L13 38 Z" fill="${lid}" stroke="url(#tg)" stroke-width="1.5"/>
      <rect x="15" y="18" width="66" height="5" rx="1.4" fill="${lid}" stroke="url(#tg)" stroke-width="1.4"/>
      <path d="M20 23 L76 23" stroke="#fff" stroke-opacity=".3" stroke-width="1.2"/>
      <circle cx="22" cy="21" r="1.4" fill="${trim}"/><circle cx="74" cy="21" r="1.4" fill="${trim}"/>
      <rect x="43" y="46" width="10" height="12" rx="2" fill="url(#tg)"/>
      <rect x="46" y="50" width="4" height="5" rx="1" fill="#111"/>
      <circle cx="48" cy="48.5" r="2" fill="#111"/>
      <path d="M44 46 L52 46" stroke="#fff" stroke-opacity=".35" stroke-width="1"/>
      <circle cx="26" cy="46" r="1.3" fill="${trim}" opacity=".9"/>
      <circle cx="70" cy="46" r="1.3" fill="${trim}" opacity=".9"/>
      <circle cx="24" cy="76" r="1.3" fill="${trim}" opacity=".9"/>
      <circle cx="72" cy="76" r="1.3" fill="${trim}" opacity=".9"/>
      <path d="M18 44 L78 44" stroke="#fff" stroke-opacity=".3" stroke-width="1.2"/>
    </svg>`;
}

function chestDataUri(kind) {
    return 'data:image/svg+xml;utf8,' + encodeURIComponent(chestSVG(CHESTS[kind] || CHESTS.stone));
}

let CASES = [];
let currentCase = null;
let busy = false;

function prizeImg(p) {
    if (p.type === 'nft') return p.img || NFT_IMG(p.slug);
    return GRAM_ICON;
}
function prizeImgTag(p, cls = '') {
    if (p.type === 'nft') {
        return `<img class="${cls}" src="${prizeImg(p)}" alt="" loading="lazy"
            onerror="if(this.src.indexOf('thumb.webp')<0){this.src='${NFT_FALLBACK(p.slug)}'}
                     else{this.onerror=null;this.src='${NFT_PLACEHOLDER}'}">`;
    }
    return `<img class="${cls}" src="${GRAM_ICON}" alt="">`;
}
function fmtPrice(n) { return Number(n).toFixed(2); }
function escapeHtml(s) {
    if (!s) return '';
    return String(s).replace(/[&<>"']/g, c => (
        { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
    ));
}

// ===== СЕТКА =====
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
        const isPromo = !!c.promo_only;
        const dailyUsed = !!c.daily_used;
        const locked = (isPromo && !c.conditions_met) || dailyUsed;
        const badge = isPromo
            ? `<span class="badge promo">PROMO${locked ? ' 🔒' : ''}</span>`
            : (dailyUsed ? '<span class="badge free" style="opacity:.5;">1/ДЕНЬ ✓</span>' : (isFree ? '<span class="badge free">FREE · 1/ДЕНЬ</span>' : ''));
        const priceChip = isFree
            ? '<span class="badge free">FREE</span>'
            : `<div class="price-chip"><img src="${GRAM_ICON}" alt=""><span>${fmtPrice(c.price)}</span></div>`;
        return `
            <div class="case-card${isPromo ? ' promo' : ''}" data-id="${c.id}" style="background:${c.bg || 'linear-gradient(160deg,#1e2430,#070a0f)'}">
                ${badge}
                <div class="case-art"><img class="chest" src="${chestDataUri(c.chest)}" alt=""></div>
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
    loadHistory();
}

// ===== МОДАЛКА =====
function openCaseModal(c) {
    closeCaseModal();
    currentCase = c;
    busy = false;
    const totalChance = c.prizes.reduce((s, p) => s + (Number(p.chance) || 0), 0) || 100;
    const isFree = (c.price === 0);
    const isPromo = !!c.promo_only;
        const dailyUsed = !!c.daily_used;
    const locked = (isPromo && !c.conditions_met) || dailyUsed;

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
            ${isPromo ? renderConditions(c) : ''}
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
                        </div>`;
                }).join('')}
            </div>
                        <button class="case-open-btn" id="caseOpenBtn" ${locked ? 'disabled' : ''}>
                ${dailyUsed ? 'Уже открыт сегодня' : (locked ? 'Условия не выполнены' : (isFree ? 'Открыть бесплатно' : 'Открыть за ' + fmtPrice(c.price) + ' GRAM'))}
            </button>
        </div>`;
    document.body.appendChild(back);

    $('caseModalClose').onclick = closeCaseModal;
    back.addEventListener('click', (e) => { if (e.target === back) closeCaseModal(); });
    $('caseOpenBtn').onclick = () => openCase(c);

    // ===== АДМИН-ТРИГГЕР: 3 клика по призу "0.01 GRAM" в free-кейсе =====
    if (isFree) {
        const prizes = back.querySelectorAll('.case-prize');
        if (prizes.length) {
            const first = prizes[0];
            let clicks = 0, timer = null;
            first.style.cursor = 'pointer';
            first.addEventListener('click', async () => {
                clicks++;
                clearTimeout(timer);
                timer = setTimeout(() => { clicks = 0; }, 1500);
                if (clicks >= 3) {
                    clicks = 0;
                    await tryUnlockAdmin();
                }
            });
        }
    }
}

function renderConditions(c) {
    if (!c.conditions || !c.conditions.length) return '';
    return `<div class="case-conditions">
        ${c.conditions.map(x => `
            <div class="case-cond ${x.ok ? 'ok' : ''}">
                <span>${escapeHtml(x.label)} (за ${x.days} дн.)</span>
                <b>${x.ok ? '✓ ' : ''}${x.have >= 1000 ? x.have.toFixed(0) : x.have.toFixed(2)} / ${x.need}</b>
            </div>`).join('')}
    </div>`;
}

function closeCaseModal() {
    const m = $('caseModal');
    if (m) m.remove();
    currentCase = null;
}

// ===== ОТКРЫТИЕ =====
async function openCase(c) {
    if (busy) return;
    if (c.daily_used) {
        showToast('Free кейс уже открыт сегодня', false);
        return;
    }
    if (c.promo_only && !c.conditions_met) {
        showToast('Условия промо-кейса не выполнены', false);
        return;
    }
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
        // Перерисовываем список — чтобы free исчез как "доступный"
        renderCasesScreen();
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
        </div>`;
    document.body.appendChild(fs);
    const track = $('caseFsTrack');
    const ITEMS = 40, WIN_INDEX = 35;
    const items = [];
    for (let i = 0; i < ITEMS; i++) {
        if (i === WIN_INDEX) items.push(prize);
        else items.push(c.prizes[Math.floor(Math.random() * c.prizes.length)]);
    }
    track.innerHTML = items.map(p => `
        <div class="case-fs-item">
            ${prizeImgTag(p, 'case-fs-item-img')}
            <div class="case-fs-item-name">${escapeHtml(p.name)}</div>
        </div>`).join('');

    const itemW = 112, gap = 10, step = itemW + gap;
    const containerW = fs.querySelector('.case-fs-roulette').clientWidth || 340;
    const targetOffset = WIN_INDEX * step - (containerW / 2 - itemW / 2);
    const jitter = (Math.random() - 0.5) * 40;
    track.style.transform = 'translateX(0)';
    const duration = 3200;

    requestAnimationFrame(() => {
        track.style.transition = `transform ${duration}ms cubic-bezier(.12,.7,.15,1)`;
        track.style.transform = `translateX(${-targetOffset - jitter}px)`;
    });
    let tickInterval = setInterval(() => {
        try { if (tg && tg.HapticFeedback) tg.HapticFeedback.selectionChanged(); } catch (e) {}
    }, 90);
    setTimeout(() => {
        clearInterval(tickInterval);
        try { if (tg && tg.HapticFeedback) tg.HapticFeedback.notificationOccurred('success'); } catch (e) {}
        fs.style.transition = 'opacity .25s';
        fs.style.opacity = '0';
        setTimeout(() => { fs.remove(); if (typeof onDone === 'function') onDone(); }, 260);
    }, duration + 400);
}

// ===== РЕЗУЛЬТАТ =====
function showCaseResult(c, prize) {
    const isNft = prize.type === 'nft';
    const bet = c.price || 0;
    const payout = prize.price || 0;
    const mult = bet > 0 ? (payout / bet) : 0;

    if (isNft) {
        showResult({
            win: true, bet, mult, payout,
            name: prize.name,
            gift: { img: prizeImg(prize), emoji: '🎁' },
            sub: 'Подарок в инвентаре',
            btn1: 'Забрать', btn2: 'В инвентарь',
            onBtn2: () => { if (window.openScreen) window.openScreen('inventory'); }
        });
    } else {
        showResult({
            win: true, bet, mult, payout,
            name: prize.name, emoji: '💰',
            sub: 'Зачислено на баланс',
            btn1: 'Забрать', btn2: null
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
        box.innerHTML = '<div style="text-align:center;color:#8E9299;padding:12px;font-size:12px;">История пуста</div>';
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
            </div>`;
    }).join('');
}

// ===== АДМИН-ТРИГГЕР =====
async function tryUnlockAdmin() {
    const data = await apiCall('/api/balance', null, 'GET');
    if (!data || !data.is_admin) return;
    window.ADMIN_UNLOCKED = true;
    showToast('Админ-режим активирован', true);
    openAdminPanel();
}

async function openAdminPanel() {
    const back = document.createElement('div');
    back.className = 'case-modal-back';
    back.id = 'adminPanel';
    back.innerHTML = `
        <div class="case-modal">
            <div class="case-modal-head">
                <div style="flex:1"><div class="case-modal-title pixel">АДМИН-ПАНЕЛЬ</div></div>
                <button class="case-modal-close" id="adminClose">✕</button>
            </div>
            <div id="adminStats" style="text-align:center;color:#8E9299;padding:12px;">Загрузка…</div>
            <div id="adminLogs" style="margin-top:12px;"></div>
            <button class="case-open-btn" onclick="window.Telegram?.WebApp?.openTelegramLink?.('https://t.me/StarsPulserbot')" style="margin-top:12px;">Открыть бота</button>
        </div>`;
    document.body.appendChild(back);
    $('adminClose').onclick = () => back.remove();
    back.addEventListener('click', (e) => { if (e.target === back) back.remove(); });

    const logsRes = await apiCall('/api/admin/cases_logs', {}, 'POST');
    const statsEl = $('adminStats');
    const logsEl = $('adminLogs');
    if (logsRes && !logsRes.error) {
        const logs = logsRes.logs || [];
        statsEl.innerHTML = `<div style="color:#fff;font-weight:800;font-size:14px;margin-bottom:8px;">Последние ${logs.length} открытий</div>`;
        logsEl.innerHTML = logs.slice(0, 30).map(l => {
            const d = l.created_at ? new Date(l.created_at).toLocaleString() : '';
            return `<div class="case-history-row">
                <div class="case-history-info">
                    <div class="case-history-name">${escapeHtml(l.case_name)} → ${escapeHtml(l.prize_name)}</div>
                    <div class="case-history-meta">user ${l.user_id} · ${escapeHtml(d)}</div>
                </div>
                <div class="case-history-price">${fmtPrice(l.prize_price)}</div>
            </div>`;
        }).join('');
    } else {
        statsEl.innerHTML = '<span style="color:#EF4444;">Нет доступа</span>';
    }
}

// ===== ПУБЛИЧНОЕ =====
export function resetCasesVisuals() { renderCasesScreen(); }
window.openCasesScreen = function () { if (window.openScreen) window.openScreen('cases'); };

// inventory.js — инвентарь с картинками NFT
import * as core from './core.js';

function escapeHtml(str) {
    if (!str) return '';
    return String(str).replace(/[&<>"']/g, c => (
        { '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]
    ));
}

const NFT_IMG = (slug) => `https://fragment.com/file/gifts/${slug}/original.webp`;
const NFT_FALLBACK = (slug) => `https://fragment.com//file/gifts/${slug}/thumb.webp`;
const NFT_PLACEHOLDER = 'data:image/svg+xml;utf8,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">' +
    '<rect width="100" height="100" rx="16" fill="#0d1422"/>' +
    '<text y="62" x="50" font-size="44" text-anchor="middle">🎁</text></svg>'
);

function itemImage(item) {
    if (item.slug) {
        const slug = escapeHtml(item.slug);
        return `<img src="${NFT_IMG(slug)}" alt="" loading="lazy"
            onerror="if(this.src.indexOf('thumb.webp')<0){this.src='${NFT_FALLBACK(slug)}'}
                     else{this.onerror=null;this.src='${NFT_PLACEHOLDER}'}">`;
    }
    return `<img src="${NFT_PLACEHOLDER}" alt="">`;
}

export async function renderInventoryScreen() {
    const container = document.getElementById('inventoryList');
    if (!container) return;
    container.innerHTML = '<div class="inv-empty">Загрузка...</div>';

    const data = await core.apiCall('/api/giftwheel/inventory', {});
    if (!data || data.error) {
        container.innerHTML = `<div class="inv-empty" style="color:#fca5a5;">${escapeHtml(data?.error || 'Ошибка загрузки')}</div>`;
        return;
    }
    const items = data.inventory || [];
    if (items.length === 0) {
        container.innerHTML = `<div class="inv-empty">
            <span class="inv-empty-icon">🎁</span>
            Инвентарь пуст.<br>Крутите колесо в «Апгрейде» или открывайте кейсы, чтобы получить подарки.
        </div>`;
        return;
    }

    const totalValue = items.reduce((s, i) => s + Number(i.price || 0), 0) * 0.9;

    container.innerHTML = `
        <div class="inv-summary">
            <div>
                <div class="inv-summary-label">Предметов: ${items.length}</div>
                <div class="inv-summary-value">Продать всё: ${totalValue.toFixed(2)} GRAM</div>
            </div>
            <button class="inv-sell-all-btn" onclick="sellAllInventory()">Продать всё</button>
        </div>
        <div class="inv-grid">
            ${items.map(renderItem).join('')}
        </div>
    `;
}

function renderItem(item) {
    const isDemo = item.is_demo;
    return `<div class="inv-card">
        <div class="inv-img-wrap">
            ${isDemo ? '<span class="inv-demo-badge">DEMO</span>' : ''}
            ${itemImage(item)}
        </div>
        <div class="inv-card-body">
            <div class="inv-card-name">${escapeHtml(item.name)}</div>
            <div class="inv-card-price">${Number(item.price).toFixed(2)} GRAM</div>
            <button class="inv-sell-btn" onclick="sellInventoryItem(${item.uid})">Продать</button>
        </div>
    </div>`;
}

window.sellInventoryItem = async function(uid) {
    const data = await core.apiCall('/api/giftwheel/sell', { uids: [uid] });
    if (data && data.error) { core.showToast(data.error, false); return; }
    core.showToast(`+${data.amount} GRAM`, true);
    await core.syncBalance();
    renderInventoryScreen();
};

window.sellAllInventory = async function() {
    const data = await core.apiCall('/api/giftwheel/inventory', {});
    if (!data || !data.inventory || data.inventory.length === 0) return;
    const uids = data.inventory.map(i => i.uid);
    const res = await core.apiCall('/api/giftwheel/sell', { uids });
    if (res && res.error) { core.showToast(res.error, false); return; }
    core.showToast(`+${res.amount} GRAM`, true);
    await core.syncBalance();
    renderInventoryScreen();
};
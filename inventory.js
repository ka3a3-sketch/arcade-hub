// inventory.js
import * as core from './core.js';

function escapeHtml(str) {
    if (!str) return '';
    return String(str).replace(/[&<>"']/g, c => (
        { '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]
    ));
}

export async function renderInventoryScreen() {
    const container = document.getElementById('inventoryList');
    if (!container) return;
    container.innerHTML = '<div style="text-align:center; color:#8E9299; padding:24px; font-size:14px;">Загрузка...</div>';

    const data = await core.apiCall('/api/giftwheel/inventory', {});
    if (!data || data.error) {
        container.innerHTML = `<div style="text-align:center; color:#EF4444; padding:24px; font-size:14px;">${escapeHtml(data?.error || 'Ошибка загрузки')}</div>`;
        return;
    }
    const items = data.inventory || [];
    if (items.length === 0) {
        container.innerHTML = '<div style="text-align:center; color:#8E9299; padding:24px; font-size:14px;">Инвентарь пуст. Крутите колесо в Апгрейде, чтобы получить подарки.</div>';
        return;
    }

    const totalValue = items.reduce((s, i) => s + Number(i.price || 0), 0) * 0.9;

    container.innerHTML = `
        <div style="background:#15171E; border:1px solid rgba(255,255,255,.06); border-radius:12px; padding:14px; margin-bottom:4px; display:flex; justify-content:space-between; align-items:center;">
            <div>
                <div style="font-size:12px; color:#8E9299;">Предметов: ${items.length}</div>
                <div style="font-weight:600; font-size:15px; color:#fff; margin-top:2px;">Продать всё: ${totalValue.toFixed(2)} GRAM</div>
            </div>
            <button onclick="sellAllInventory()" style="padding:10px 16px; border:none; background:#10B981; color:#fff; border-radius:10px; font-weight:600; font-size:13px; cursor:pointer; font-family:inherit;">Продать всё</button>
        </div>
        ${items.map(renderItem).join('')}
    `;
}

function renderItem(item) {
    const isDemo = item.is_demo;
    return `<div style="background:#15171E; border:1px solid rgba(255,255,255,.06); border-radius:12px; padding:14px; display:flex; justify-content:space-between; align-items:center;">
        <div>
            <div style="font-weight:600; font-size:14px; color:#fff;">${escapeHtml(item.name)}</div>
            <div style="font-size:12px; color:#8E9299; margin-top:2px;">${Number(item.price).toFixed(2)} GRAM${isDemo ? ' · DEMO' : ''}</div>
        </div>
        <button onclick="sellInventoryItem(${item.uid})" style="padding:8px 14px; border:none; background:rgba(123,97,255,.15); color:#7B61FF; border-radius:10px; font-weight:600; font-size:13px; cursor:pointer; font-family:inherit;">
            Продать
        </button>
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
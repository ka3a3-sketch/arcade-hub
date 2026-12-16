// js/promoTasks.js
import * as core from './core.js';

function escapeHtml(str) {
    if (!str) return '';
    return String(str).replace(/[&<>"']/g, c => (
        { '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]
    ));
}

export async function renderTasksScreen() {
    const container = document.getElementById('tasksList');
    if (!container) return;
    container.innerHTML = '<div style="text-align:center; color: var(--text-sec); padding: 20px;">Загрузка...</div>';

    const data = await core.apiCall('/api/tasks/list', {});
    if (!data || data.error) {
        container.innerHTML = `<div style="text-align:center; color:#ef4444; padding:20px;">${escapeHtml(data?.error || 'Ошибка загрузки')}</div>`;
        return;
    }
    const tasks = data.tasks || [];
    if (tasks.length === 0) {
        container.innerHTML = '<div style="text-align:center; color:var(--text-sec); padding:20px;">Пока нет заданий</div>';
        return;
    }
    container.innerHTML = tasks.map(renderTaskCard).join('');
}

function renderTaskCard(t) {
    const completed = !!t.completed;
    const linkHtml = t.link
        ? `<button onclick="openTaskLink('${escapeHtml(t.link)}')" style="flex:1; padding:11px; border:1px solid rgba(56,189,248,.4); background:rgba(56,189,248,.15); color:#7dd3fc; border-radius:14px; font-weight:800; font-size:13px; cursor:pointer;">Открыть</button>`
        : '';
    const claimHtml = completed
        ? `<button disabled style="flex:1; padding:11px; border:1px solid rgba(16,185,129,.35); background:rgba(16,185,129,.15); color:#34d399; border-radius:14px; font-weight:800; font-size:13px;">✅ Выполнено</button>`
        : `<button onclick="claimTask(${t.id})" style="flex:1; padding:11px; border:none; background:linear-gradient(135deg,#10b981,#059669); color:#fff; border-radius:14px; font-weight:800; font-size:13px; cursor:pointer; box-shadow:0 6px 18px rgba(16,185,129,.35);">+${t.reward} GRAM</button>`;
    return `<div class="glass-panel" style="padding:14px;">
        <div style="font-weight:800; font-size:15px; color:#fff; margin-bottom:4px;">${escapeHtml(t.title)}</div>
        <div style="font-size:12px; color:var(--text-sec); margin-bottom:10px; line-height:1.4;">${escapeHtml(t.description || '')}</div>
        <div style="display:flex; gap:8px;">
            ${linkHtml}${claimHtml}
        </div>
    </div>`;
}

window.openTaskLink = function(link) {
    try {
        const tg = window.Telegram && window.Telegram.WebApp;
        if (tg && link.includes('t.me') && tg.openTelegramLink) tg.openTelegramLink(link);
        else if (tg && tg.openLink) tg.openLink(link);
        else window.open(link, '_blank');
    } catch (e) { console.log(e); }
};

window.claimTask = async function(taskId) {
    const data = await core.apiCall('/api/tasks/claim', { task_id: taskId });
    if (data && data.error) { core.showToast(data.error, false); return; }
    core.showToast(`+${data.reward} GRAM получено!`, true);
    await core.syncBalance();
    renderTasksScreen();
};

window.activatePromo = async function() {
    const input = document.getElementById('promoCodeInput');
    if (!input) return;
    const code = input.value.trim().toUpperCase();
    if (!code) { core.showToast('Введите промокод', false); return; }
    const data = await core.apiCall('/api/promo/activate', { code });
    if (data && data.error) { core.showToast(data.error, false); return; }
    core.showToast(data.message || 'Промокод активирован!', true);
    input.value = '';
    await core.syncBalance();
    updatePromoInfo();
};

export async function updatePromoInfo() {
    const el = document.getElementById('promoBonusInfo');
    if (!el) return;
    const data = await core.apiCall('/api/balance', null, 'GET');
    if (data && !data.error && data.deposit_bonus_pct > 0) {
        el.innerText = `🎁 Активный бонус на депозит: +${data.deposit_bonus_pct}%`;
    } else {
        el.innerText = '';
    }
}
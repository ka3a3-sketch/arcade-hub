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
    container.innerHTML = '<div style="text-align:center; color:#8E9299; padding:24px; font-size:14px;">Загрузка...</div>';

    const data = await core.apiCall('/api/tasks/list', {});
    if (!data || data.error) {
        container.innerHTML = `<div style="text-align:center; color:#EF4444; padding:24px; font-size:14px;">${escapeHtml(data?.error || 'Ошибка загрузки')}</div>`;
        return;
    }
    const tasks = data.tasks || [];
    if (tasks.length === 0) {
        container.innerHTML = '<div style="text-align:center; color:#8E9299; padding:24px; font-size:14px;">Пока нет заданий</div>';
        return;
    }
    container.innerHTML = tasks.map(renderTaskCard).join('');
}

function renderTaskCard(t) {
    const completed = !!t.completed;
    const hasLink = !!t.link;
    const clicked = !!t.clicked;
    const canClaim = !!t.can_claim;

    let linkHtml = '';
    if (hasLink && !completed) {
        if (clicked) {
            linkHtml = `<button onclick="openTaskLink('${escapeHtml(t.link)}', ${t.id})" style="flex:1; padding:12px 14px; border:1px solid rgba(123,97,255,.25); background:rgba(123,97,255,.08); color:#A78BFA; border-radius:12px; font-weight:600; font-size:13px; cursor:pointer; font-family:inherit;">✓ Открыть снова</button>`;
        } else {
            linkHtml = `<button onclick="openTaskLink('${escapeHtml(t.link)}', ${t.id})" style="flex:1; padding:12px 14px; border:none; background:#7B61FF; color:#fff; border-radius:12px; font-weight:600; font-size:13px; cursor:pointer; font-family:inherit;">Открыть</button>`;
        }
    }

    let claimHtml;
    if (completed) {
        claimHtml = `<div style="flex:1; padding:12px 14px; border-radius:12px; background:rgba(16,185,129,.08); color:#10B981; font-weight:600; font-size:13px; text-align:center; border:1px solid rgba(16,185,129,.2);">Выполнено</div>`;
    } else if (hasLink && !canClaim) {
        const hint = clicked ? 'Подождите...' : 'Откройте ссылку';
        claimHtml = `<div style="flex:1; padding:12px 14px; border-radius:12px; background:rgba(255,255,255,.03); color:#5A6070; font-weight:600; font-size:12px; text-align:center; border:1px solid rgba(255,255,255,.05);">${hint}</div>`;
    } else {
        claimHtml = `<button onclick="claimTask(${t.id})" style="flex:1; padding:12px 14px; border:none; background:#10B981; color:#fff; border-radius:12px; font-weight:600; font-size:13px; cursor:pointer; font-family:inherit;">+${t.reward} GRAM</button>`;
    }

    return `<div style="background:#15171E; border:1px solid rgba(255,255,255,.06); border-radius:16px; padding:16px;">
        <div style="font-weight:600; font-size:15px; color:#fff; margin-bottom:4px;">${escapeHtml(t.title)}</div>
        <div style="font-size:13px; color:#8E9299; margin-bottom:12px; line-height:1.4;">${escapeHtml(t.description || '')}</div>
        <div style="display:flex; gap:8px;">
            ${linkHtml}${claimHtml}
        </div>
    </div>`;
}

window.openTaskLink = async function(link, taskId) {
    try {
        const res = await core.apiCall('/api/tasks/click', { task_id: taskId });
        if (res && res.error) {
            core.showToast(res.error, false);
        }
    } catch (e) { console.log(e); }
    try {
        const tg = window.Telegram && window.Telegram.WebApp;
        if (tg && link.includes('t.me') && tg.openTelegramLink) tg.openTelegramLink(link);
        else if (tg && tg.openLink) tg.openLink(link);
        else window.open(link, '_blank');
    } catch (e) { console.log(e); }
    // Обновим через 6 секунд — чтобы кнопка "Забрать" активировалась
    setTimeout(() => { renderTasksScreen(); }, 6000);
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
        el.style.color = '#FBBF24';
    } else {
        el.innerText = '';
    }
}
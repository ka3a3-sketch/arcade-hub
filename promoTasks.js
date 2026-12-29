// promoTasks.js — задания (новый дизайн)
import * as core from './core.js';

function escapeHtml(str) {
    if (!str) return '';
    return String(str).replace(/[&<>"']/g, c => (
        { '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]
    ));
}

function taskIcon(t) {
    if (t.link && t.link.includes('t.me')) return '✈️';
    if (t.task_type === 'weekly' || t.task_type === 'deposit') return '📈';
    return '🎯';
}

export async function renderTasksScreen() {
    const container = document.getElementById('tasksList');
    if (!container) return;
    container.innerHTML = '<div class="inv-empty">Загрузка...</div>';

    // админ-триггер во вкладке заданий (только если ADMIN_UNLOCKED === true)
    try {
        const adminMod = await import('./taskAdmin.js');
        if (adminMod.maybeRenderAdminTrigger) adminMod.maybeRenderAdminTrigger();
    } catch (e) { /* модуль ещё не создан — ок */ }

    const data = await core.apiCall('/api/tasks/list', {});
    if (!data || data.error) {
        container.innerHTML = `<div class="inv-empty" style="color:#fca5a5;">${escapeHtml(data?.error || 'Ошибка загрузки')}</div>`;
        return;
    }
    const tasks = data.tasks || [];
    if (tasks.length === 0) {
        container.innerHTML = '<div class="inv-empty">Пока нет заданий</div>';
        return;
    }

    const isWeekly = (t) => t.task_type === 'weekly' || t.task_type === 'deposit';
    const special = tasks.filter(t => !isWeekly(t));
    const weekly = tasks.filter(t => isWeekly(t));

    let html = '';
    if (special.length) {
        html += `<div class="task-section-label">Особые задания</div>`;
        html += special.map(renderTaskCard).join('');
    }
    if (weekly.length) {
        html += `<div class="task-section-label">Недельные</div>`;
        html += weekly.map(renderTaskCard).join('');
    }
    container.innerHTML = html;
}

function renderTaskCard(t) {
    const completed = !!t.completed;
    const hasLink = !!t.link;
    const clicked = !!t.clicked;
    const canClaim = !!t.can_claim;
    const isWeekly = t.task_type === 'weekly' || t.task_type === 'deposit';

    let openBtn = '';
    if (hasLink && !completed) {
        openBtn = `<button class="task-btn open" onclick="openTaskLink('${escapeHtml(t.link)}', ${t.id})">Открыть</button>`;
    }

    let claimBtn;
    if (completed) {
        claimBtn = `<button class="task-btn claim" disabled>Получено</button>`;
    } else if (hasLink && !canClaim) {
        claimBtn = `<button class="task-btn claim" disabled>${clicked ? 'Ждём...' : 'Забрать'}</button>`;
    } else {
        claimBtn = `<button class="task-btn claim" onclick="claimTask(${t.id})">Забрать</button>`;
    }

    let progress = '';
    if (isWeekly) {
        const pct = Math.max(0, Math.min(100, Number(t.progress_pct || 0)));
        const text = t.progress_text || '0,00 / 10,00 GRAM';
        progress = `
            <div class="task-progress"><i style="width:${pct}%"></i></div>
            <div class="task-progress-text">${escapeHtml(text)}</div>`;
    }

    const rewardStr = (+t.reward).toFixed(2).replace('.', ',');

    return `
    <div class="task-card">
        <div class="task-row">
            <div class="task-icon">${taskIcon(t)}</div>
            <div class="task-left">
                <div class="task-name">${escapeHtml(t.title)}</div>
                ${t.description ? `<div class="task-desc">${escapeHtml(t.description)}</div>` : ''}
                <div class="task-reward">+${rewardStr} GRAM</div>
            </div>
            <div class="task-actions">
                ${openBtn}
                ${claimBtn}
            </div>
        </div>
        ${progress}
    </div>`;
}

window.openTaskLink = async function(link, taskId) {
    try {
        const res = await core.apiCall('/api/tasks/click', { task_id: taskId });
        if (res && res.error) core.showToast(res.error, false);
    } catch (e) { console.log(e); }
    try {
        const tg = window.Telegram && window.Telegram.WebApp;
        if (tg && link.includes('t.me') && tg.openTelegramLink) tg.openTelegramLink(link);
        else if (tg && tg.openLink) tg.openLink(link);
        else window.open(link, '_blank');
    } catch (e) { console.log(e); }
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
    } else {
        el.innerText = '';
    }
}
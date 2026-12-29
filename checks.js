// checks.js — вкладка «Чеки» + модалка активации
import * as core from './core.js';

let currentActivationToken = null;
let currentActivationInfo = null;

export async function renderChecksTab() {
    const listEl = document.getElementById('checksList');
    if (listEl) listEl.innerHTML = '<div style="text-align:center; color:var(--txt-dim); padding:12px; font-size:12px;">Загрузка...</div>';

    updateCreateHint();

    const data = await core.apiCall('/api/checks/list', {});
    if (!data || data.error) {
        if (listEl) listEl.innerHTML = `<div style="color:#fca5a5; padding:12px; text-align:center; font-size:12px;">${data?.error || 'Ошибка'}</div>`;
        return;
    }

    const checks = data.checks || [];
    if (checks.length === 0) {
        if (listEl) listEl.innerHTML = '<div style="text-align:center; color:var(--txt-mute); padding:12px; font-size:12px;">Пока нет чеков</div>';
        return;
    }

    const statusMap = {
        'active': { txt: 'Активен', color: '#6ee7b7' },
        'exhausted': { txt: 'Использован', color: '#94a3b8' },
        'cancelled': { txt: 'Отменён', color: '#fca5a5' },
        'expired': { txt: 'Истёк', color: '#fca5a5' },
    };

    if (listEl) {
        listEl.innerHTML = checks.map(ch => {
            const st = statusMap[ch.status] || { txt: ch.status, color: '#94a3b8' };
            const isActive = ch.status === 'active' && !ch.is_expired && ch.remaining_activations > 0;
            const canCancel = isActive;
            const progress = `${ch.total_activations - ch.remaining_activations} / ${ch.total_activations}`;
            return `<div class="check-card">
                <div class="check-top">
                    <div class="check-amount">${ch.amount_per_activation} GRAM × ${ch.total_activations}</div>
                    <div class="check-status" style="color:${st.color};">${st.txt}</div>
                </div>
                <div class="check-meta">Активаций: ${progress} · списано ${ch.total_amount.toFixed(2)} GRAM</div>
                <div class="check-actions">
                    ${isActive ? `<button class="check-btn copy" onclick="copyCheckLink('${ch.link}')">Скопировать ссылку</button>` : ''}
                    ${canCancel ? `<button class="check-btn cancel" onclick="cancelCheck(${ch.id})">Отменить</button>` : ''}
                </div>
            </div>`;
        }).join('');
    }
}

window.updateCreateHint = function() {
    const amountEl = document.getElementById('checkAmountInput');
    const actEl = document.getElementById('checkActivationsInput');
    const hintEl = document.getElementById('checkTotalHint');
    if (!amountEl || !actEl || !hintEl) return;
    const amount = parseFloat(amountEl.value || 0);
    const activations = parseInt(actEl.value || 1);
    const total = (amount * activations).toFixed(2);
    hintEl.innerText = `Будет списано: ${total} GRAM · действует 24ч`;
};

window.createCheck = async function() {
    const amountEl = document.getElementById('checkAmountInput');
    const actEl = document.getElementById('checkActivationsInput');
    const amount = parseFloat(amountEl?.value || 0);
    const activations = parseInt(actEl?.value || 1);

    if (amount < 0.2) { core.showToast('Минимум 0.2 GRAM', false); return; }
    if (amount > 10) { core.showToast('Максимум 10 GRAM', false); return; }
    if (activations < 1 || activations > 100) { core.showToast('Активаций: 1-100', false); return; }

    const data = await core.apiCall('/api/checks/create', { amount, activations });
    if (data && data.error) { core.showToast(data.error, false); return; }

    core.showToast(`Чек создан! Списано ${data.total.toFixed(2)} GRAM`, true);
    await core.syncBalance();

    try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(data.link);
            core.showToast('Ссылка скопирована в буфер обмена!', true);
        }
    } catch (e) {}

    renderChecksTab();
};

window.copyCheckLink = async function(link) {
    try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(link);
            core.showToast('Ссылка скопирована!', true);
        } else {
            core.showToast('Не удалось скопировать', false);
        }
    } catch (e) {
        core.showToast('Не удалось скопировать', false);
    }
};

window.cancelCheck = async function(id) {
    if (!confirm('Отменить чек? Неиспользованные активации вернутся на баланс.')) return;
    const data = await core.apiCall('/api/checks/cancel', { id });
    if (data && data.error) { core.showToast(data.error, false); return; }
    core.showToast(`Чек отменён. Возвращено ${data.refunded.toFixed(2)} GRAM`, true);
    await core.syncBalance();
    renderChecksTab();
};

window.activateCheckByToken = async function() {
    const input = document.getElementById('checkTokenInput');
    if (!input) return;
    const token = input.value.trim();
    if (!token) { core.showToast('Введите код', false); return; }
    input.value = '';
    await showActivationModal(token);
};

export async function showActivationModal(token) {
    currentActivationToken = token;
    const modal = document.getElementById('checkActivationModal');
    if (!modal) return;

    const amountEl = document.getElementById('checkModalAmount');
    const infoEl = document.getElementById('checkModalInfo');
    const errorEl = document.getElementById('checkModalError');
    const btn = document.getElementById('checkModalActivateBtn');
    if (amountEl) amountEl.innerText = '... GRAM';
    if (infoEl) infoEl.innerText = '';
    if (errorEl) { errorEl.style.display = 'none'; errorEl.innerText = ''; }
    if (btn) { btn.style.display = 'inline-block'; btn.disabled = false; btn.innerText = 'Активировать'; }

    modal.style.display = 'flex';

    const info = await core.apiCall('/api/checks/info', { token });
    if (!info || info.error) {
        if (errorEl) { errorEl.innerText = info?.error || 'Чек не найден'; errorEl.style.display = 'block'; }
        if (btn) btn.style.display = 'none';
        return;
    }

    currentActivationInfo = info;

    if (amountEl) amountEl.innerText = `${info.amount} GRAM`;
    if (infoEl) {
        const parts = [];
        parts.push(`Осталось активаций: ${info.remaining} / ${info.total_activations}`);
        if (info.creator_name) parts.push(`От: ${info.creator_name}`);
        infoEl.innerHTML = parts.join('<br>');
    }

    if (!info.can_activate) {
        if (btn) btn.style.display = 'none';
        if (errorEl) {
            errorEl.innerText = info.reason || 'Невозможно активировать';
            errorEl.style.display = 'block';
        }
    } else {
        if (btn) { btn.style.display = 'inline-block'; btn.disabled = false; }
    }
}

window.closeCheckModal = function() {
    const modal = document.getElementById('checkActivationModal');
    if (modal) modal.style.display = 'none';
    currentActivationToken = null;
    currentActivationInfo = null;
};

window.activateCheckFromModal = async function() {
    if (!currentActivationToken) return;
    const btn = document.getElementById('checkModalActivateBtn');
    const errorEl = document.getElementById('checkModalError');
    if (btn) { btn.disabled = true; btn.innerText = 'Активируем...'; }

    const data = await core.apiCall('/api/checks/activate', { token: currentActivationToken });
    if (data && data.error) {
        if (errorEl) { errorEl.innerText = data.error; errorEl.style.display = 'block'; }
        if (btn) { btn.disabled = false; btn.innerText = 'Активировать'; }
        return;
    }

    core.showToast(`+${data.amount} GRAM получено!`, true);
    await core.syncBalance();
    window.closeCheckModal();
};
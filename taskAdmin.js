// --- START OF FILE taskAdmin.js ---
// Админ-панель заданий (вкладка «Задания»). Доступна только при window.ADMIN_UNLOCKED === true.
import { apiCall, showToast, syncBalance } from './core.js';

const STYLE_ID = 'taskAdminStyles';
let modalEl = null;
let editingId = null;
let tasksCache = [];

function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
        #taskAdminModal {
            position: fixed; inset: 0; z-index: 15000;
            background: rgba(5,8,18,.9);
            -webkit-backdrop-filter: blur(12px); backdrop-filter: blur(12px);
            display: flex; align-items: flex-end; justify-content: center; padding: 0;
        }
        @media (min-width: 560px) { #taskAdminModal { align-items: center; padding: 20px; } }
        #taskAdminModal .ta-sheet {
            width: 100%; max-width: 560px; max-height: 92vh; overflow-y: auto;
            background: rgba(17,23,38,.94);
            border: 1px solid rgba(255,255,255,.09);
            border-radius: 22px 22px 0 0;
            padding: 18px 16px calc(18px + env(safe-area-inset-bottom));
            box-shadow: 0 24px 80px rgba(0,0,0,.7);
            color: #f1f5fb;
            font-family: -apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Inter', 'Segoe UI', Roboto, sans-serif;
        }
        @media (min-width: 560px) { #taskAdminModal .ta-sheet { border-radius: 22px; } }
        #taskAdminModal .ta-head {
            display: flex; align-items: center; justify-content: space-between;
            margin-bottom: 14px;
        }
        #taskAdminModal .ta-title { font-size: 17px; font-weight: 800; letter-spacing: -.2px; }
        #taskAdminModal .ta-close {
            width: 32px; height: 32px; border-radius: 50%;
            background: rgba(255,255,255,.06); border: 1px solid rgba(255,255,255,.12);
            color: #9aa6bd; font-size: 14px; cursor: pointer;
        }
        #taskAdminModal .ta-btn {
            height: 44px; padding: 0 16px; border-radius: 12px;
            font: inherit; font-size: 14px; font-weight: 800; cursor: pointer;
            border: 1px solid rgba(255,255,255,.12);
            background: rgba(255,255,255,.06); color: #f1f5fb;
        }
        #taskAdminModal .ta-btn.primary {
            background: linear-gradient(180deg, #60a5fa, #3b82f6);
            border-color: transparent; color: #fff;
        }
        #taskAdminModal .ta-btn.danger { color: #fca5a5; border-color: rgba(248,113,113,.35); }
        #taskAdminModal .ta-btn:active { transform: scale(.97); }
        #taskAdminModal .ta-list { display: flex; flex-direction: column; gap: 8px; margin-top: 12px; }
        #taskAdminModal .ta-row {
            background: rgba(255,255,255,.045);
            border: 1px solid rgba(255,255,255,.08);
            border-radius: 14px; padding: 12px;
            display: flex; flex-direction: column; gap: 8px;
        }
        #taskAdminModal .ta-row.inactive { opacity: .55; }
        #taskAdminModal .ta-row-top {
            display: flex; align-items: center; justify-content: space-between; gap: 10px;
        }
        #taskAdminModal .ta-row-title { font-size: 14px; font-weight: 800; line-height: 1.25; }
        #taskAdminModal .ta-row-reward { font-size: 12px; font-weight: 800; color: #34d399; white-space: nowrap; }
        #taskAdminModal .ta-row-meta {
            font-size: 11px; color: #9aa6bd; line-height: 1.4; word-break: break-word;
        }
        #taskAdminModal .ta-row-actions { display: flex; gap: 6px; flex-wrap: wrap; }
        #taskAdminModal .ta-row-actions .ta-btn { height: 36px; padding: 0 12px; font-size: 12px; }
        #taskAdminModal .ta-empty {
            text-align: center; color: #9aa6bd; padding: 24px 8px; font-size: 13px;
        }
        #taskAdminModal .ta-form { display: flex; flex-direction: column; gap: 10px; margin-top: 12px; }
        #taskAdminModal .ta-field { display: flex; flex-direction: column; gap: 5px; }
        #taskAdminModal .ta-label { font-size: 11px; font-weight: 800; letter-spacing: .08em; color: #9aa6bd; text-transform: uppercase; }
        #taskAdminModal .ta-input, #taskAdminModal .ta-select {
            width: 100%; box-sizing: border-box;
            background: rgba(0,0,0,.3); border: 1px solid rgba(255,255,255,.12);
            border-radius: 12px; padding: 11px 12px;
            color: #f1f5fb; font: inherit; font-size: 14px; outline: none;
        }
        #taskAdminModal .ta-input:focus, #taskAdminModal .ta-select:focus { border-color: #3b82f6; }
        #taskAdminModal .ta-checkbox-row {
            display: flex; align-items: center; gap: 10px; font-size: 13px; font-weight: 700;
        }
        #taskAdminModal .ta-checkbox-row input { width: 18px; height: 18px; accent-color: #3b82f6; }
        #taskAdminModal .ta-form-actions { display: flex; gap: 8px; margin-top: 4px; }
        #taskAdminModal .ta-form-actions .ta-btn { flex: 1; }
        #tasksAdminTrigger {
            display: flex; align-items: center; justify-content: center; gap: 8px;
            width: 100%; margin: 0 0 12px; padding: 12px;
            border-radius: 14px; cursor: pointer;
            background: linear-gradient(180deg, rgba(96,165,250,.22), rgba(59,130,246,.16));
            border: 1px solid rgba(96,165,250,.45);
            color: #bfe0ff; font: inherit; font-size: 13px; font-weight: 800;
        }
        #tasksAdminTrigger:active { transform: scale(.98); }
    `;
    document.head.appendChild(style);
}

function esc(s) {
    if (s === null || s === undefined) return '';
    return String(s).replace(/[&<>"']/g, c => (
        { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
    ));
}

// ===== ТРИГГЕР ВО ВКЛАДКЕ ЗАДАНИЙ =====

export function maybeRenderAdminTrigger() {
    const container = document.getElementById('tasksList');
    if (!container) return;
    const old = document.getElementById('tasksAdminTrigger');
    if (old) old.remove();
    if (window.ADMIN_UNLOCKED !== true) return;

    const btn = document.createElement('button');
    btn.id = 'tasksAdminTrigger';
    btn.type = 'button';
    btn.innerHTML = '⚙️ Управление заданиями (админ)';
    btn.addEventListener('click', () => openTaskAdmin());
    container.parentNode.insertBefore(btn, container);
}

// ===== МОДАЛКА =====

export function openTaskAdmin() {
    if (window.ADMIN_UNLOCKED !== true) {
        showToast('Админ-режим не активирован', false);
        return;
    }
    injectStyles();
    if (modalEl) modalEl.remove();

    modalEl = document.createElement('div');
    modalEl.id = 'taskAdminModal';
    modalEl.innerHTML = `
        <div class="ta-sheet">
            <div class="ta-head">
                <div class="ta-title">⚙️ Задания (админ)</div>
                <button class="ta-close" id="taClose" type="button">✕</button>
            </div>
            <div id="taBody">
                <div class="ta-empty">Загрузка…</div>
            </div>
            <div style="margin-top:12px;">
                <button class="ta-btn primary" id="taCreateBtn" type="button" style="width:100%;">+ Создать задание</button>
            </div>
        </div>`;
    document.body.appendChild(modalEl);

    modalEl.addEventListener('click', (e) => {
        if (e.target === modalEl) closeTaskAdmin();
    });
    document.getElementById('taClose').onclick = closeTaskAdmin;
    document.getElementById('taCreateBtn').onclick = () => openForm(null);

    loadList();
}

export function closeTaskAdmin() {
    if (modalEl) { modalEl.remove(); modalEl = null; }
    editingId = null;
    tasksCache = [];
}

// ===== СПИСОК =====

async function loadList() {
    const body = document.getElementById('taBody');
    if (!body) return;
    body.innerHTML = '<div class="ta-empty">Загрузка…</div>';

    const res = await apiCall('/api/admin/tasks_list', {}, 'POST');
    if (!res || res.error) {
        body.innerHTML = `<div class="ta-empty" style="color:#fca5a5;">${esc(res?.error || 'Ошибка загрузки')}</div>`;
        return;
    }
    tasksCache = res.tasks || [];
    renderList();
}

function renderList() {
    const body = document.getElementById('taBody');
    if (!body) return;
    if (!tasksCache.length) {
        body.innerHTML = '<div class="ta-empty">Заданий пока нет</div>';
        return;
    }

    body.innerHTML = `<div class="ta-list">${tasksCache.map(t => {
        const active = !!t.is_active;
        const link = t.link ? esc(t.link) : '—';
        return `
            <div class="ta-row ${active ? '' : 'inactive'}" data-id="${t.id}">
                <div class="ta-row-top">
                    <div class="ta-row-title">#${t.id} · ${esc(t.title)}</div>
                    <div class="ta-row-reward">+${Number(t.reward).toFixed(2)} GRAM</div>
                </div>
                <div class="ta-row-meta">
                    тип: <b>${esc(t.task_type)}</b> · ${active ? '🟢 активн' : '🔴 скрыт'}<br>
                    ссылка: ${link}<br>
                    ${t.description ? esc(t.description) : ''}
                </div>
                <div class="ta-row-actions">
                    <button class="ta-btn" data-act="edit">Редактировать</button>
                    <button class="ta-btn" data-act="toggle">${active ? 'Выключить' : 'Включить'}</button>
                    <button class="ta-btn danger" data-act="delete">Удалить</button>
                </div>
            </div>`;
    }).join('')}</div>`;

    body.querySelectorAll('.ta-row').forEach(row => {
        const id = Number(row.dataset.id);
        row.querySelectorAll('button[data-act]').forEach(btn => {
            btn.addEventListener('click', () => handleAction(btn.dataset.act, id));
        });
    });
}

async function handleAction(act, id) {
    const task = tasksCache.find(t => Number(t.id) === Number(id));
    if (!task) return;

    if (act === 'edit') {
        openForm(task);
        return;
    }
    if (act === 'toggle') {
        const res = await apiCall('/api/admin/tasks_toggle', { id, is_active: !task.is_active }, 'POST');
        if (res && res.error) { showToast(res.error, false); return; }
        showToast(`Задание #${id} ${!task.is_active ? 'включено' : 'выключено'}`, true);
        await loadList();
        return;
    }
    if (act === 'delete') {
        if (!confirm(`Удалить задание #${id} «${task.title}»? Клики и выполнения тоже удалятся.`)) return;
        const res = await apiCall('/api/admin/tasks_delete', { id }, 'POST');
        if (res && res.error) { showToast(res.error, false); return; }
        showToast(`Задание #${id} удалено`, true);
        await loadList();
    }
}

// ===== ФОРМА =====

function openForm(task) {
    editingId = task ? Number(task.id) : null;
    const body = document.getElementById('taBody');
    if (!body) return;

    const t = task || {
        title: '', description: '', reward: 0.01, link: '',
        task_type: 'simple', is_active: true,
    };

    body.innerHTML = `
        <div class="ta-form">
            <div class="ta-field">
                <label class="ta-label">Название *</label>
                <input class="ta-input" id="taTitle" type="text" value="${esc(t.title)}" placeholder="Например: Подпишись на канал">
            </div>
            <div class="ta-field">
                <label class="ta-label">Описание</label>
                <textarea class="ta-input" id="taDesc" rows="2" placeholder="Короткое описание">${esc(t.description)}</textarea>
            </div>
            <div class="ta-field">
                <label class="ta-label">Награда (GRAM) *</label>
                <input class="ta-input" id="taReward" type="number" step="0.01" min="0.01" value="${esc(t.reward)}">
            </div>
            <div class="ta-field">
                <label class="ta-label">Ссылка (можно пусто)</label>
                <input class="ta-input" id="taLink" type="text" value="${esc(t.link || '')}" placeholder="https://t.me/...">
            </div>
            <div class="ta-field">
                <label class="ta-label">Тип задания</label>
                <select class="ta-select" id="taType">
                    <option value="simple">simple</option>
                    <option value="link">link</option>
                    <option value="channel">channel</option>
                    <option value="bot">bot</option>
                </select>
            </div>
            <label class="ta-checkbox-row">
                <input type="checkbox" id="taActive" ${t.is_active ? 'checked' : ''}>
                Активно (показывать игрокам)
            </label>
            <div class="ta-form-actions">
                <button class="ta-btn" id="taCancel" type="button">Отмена</button>
                <button class="ta-btn primary" id="taSave" type="button">${editingId ? 'Сохранить' : 'Создать'}</button>
            </div>
        </div>`;

    document.getElementById('taType').value = t.task_type || 'simple';
    document.getElementById('taCancel').onclick = () => { editingId = null; renderList(); };
    document.getElementById('taSave').onclick = saveForm;
}

async function saveForm() {
    const title = (document.getElementById('taTitle').value || '').trim();
    const description = (document.getElementById('taDesc').value || '').trim();
    const reward = parseFloat(document.getElementById('taReward').value || '0');
    const link = (document.getElementById('taLink').value || '').trim();
    const task_type = document.getElementById('taType').value;
    const is_active = !!document.getElementById('taActive').checked;

    if (!title) { showToast('Введите название', false); return; }
    if (!(reward > 0)) { showToast('Награда должна быть > 0', false); return; }

    const payload = { title, description, reward, link: link || null, task_type, is_active };

    let res;
    if (editingId) {
        payload.id = editingId;
        res = await apiCall('/api/admin/tasks_update', payload, 'POST');
    } else {
        res = await apiCall('/api/admin/tasks_create', payload, 'POST');
    }

    if (res && res.error) { showToast(res.error, false); return; }
    showToast(editingId ? 'Задание обновлено' : 'Задание создано', true);
    editingId = null;
    await loadList();
    // обновляем юзерский список, если он открыт
    try {
        const mod = await import('./promoTasks.js');
        if (mod.renderTasksScreen) mod.renderTasksScreen();
    } catch (e) {}
}
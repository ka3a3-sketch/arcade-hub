import { apiCall, MOCK_MODE, showToast } from './core.js';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const NAMES = { deposit: 'депозиту', turnover: 'обороту', refs: 'рефералам' };
const demo = { boards: [{ id: 1, metric: 'deposit', prizes: [10, 5, 2], ends_at: Date.now() + 3e8, me: { place: 4, score: 3 },
    top: ['Алекс', 'Мария', 'Иван', 'Вы'].map((name, i) => ({ name, score: 40 - i * 12, me: i === 3 })) }] };
const seen = new Set();
let pick = 0;

const ava = p => p?.photo ? `<img class="lb-ava" src="${esc(p.photo)}" alt="">` : `<span class="lb-ava">${esc(p ? p.name[0] : '?')}</span>`;
const podium = top => `<div class="lb-pod">${[1, 0, 2].map(i => `<div class="lb-col c${i}">${ava(top[i])}<b>${esc(top[i]?.name || 'Свободно')}</b>
    <small>${top[i]?.score ?? ''}</small><div class="lb-block">${i + 1}</div></div>`).join('')}</div>`;

function cutscene(b) {
    if (seen.has(b.id)) return;
    seen.add(b.id);
    const o = document.createElement('div');
    o.className = 'lb-cs';
    o.innerHTML = `<div class="lb-cup">🏆</div><h1>${b.finished ? 'ИТОГИ' : 'БИТВА'} по ${NAMES[b.metric]}</h1>${podium(b.top)}<small>Нажмите, чтобы пропустить</small>`
        + Array.from({ length: 30 }, (_, i) => `<i style="left:${Math.random() * 100}%;animation-delay:${1 + Math.random()}s;background:hsl(${i * 47} 90% 60%)"></i>`).join('');
    o.onclick = () => o.remove();
    document.body.append(o);
    setTimeout(() => o.remove(), 4500);
}

async function leaders() {
    const s = $('screen-leaders');
    const d = MOCK_MODE ? demo : await apiCall('/api/leaders', null, 'GET');
    const list = d.boards || [];
    const b = list[pick] || list[0];
    s.innerHTML = `<div class="menu-title">Лидеры</div>` + (!b ? `<div class="lb-card">🏆<br>${d.error ? esc(d.error) : 'Сейчас нет активных лидербордов'}</div>` :
        `<div class="lb-tabs">${list.map((x, i) => `<button data-i="${i}" class="${x === b ? 'on' : ''}">По ${NAMES[x.metric]}${x.finished ? ' ✓' : ''}</button>`).join('')}</div>
        <div class="lb-card">${b.finished ? 'Завершён' : 'До ' + new Date(b.ends_at).toLocaleString('ru')}
        ${b.prizes.length ? '<br>Призы: ' + b.prizes.map((p, i) => `${i + 1}) ${p} GRAM`).join(' ') : ''}
        ${b.me ? `<br><b>Вы на ${b.me.place} месте: ${b.me.score}</b>` : ''}</div>${podium(b.top)}
        ${b.top.slice(3).map((p, i) => `<div class="lb-line${p.me ? ' me' : ''}" style="animation-delay:${i * .06}s"><span>${i + 4}</span>${ava(p)}<b>${esc(p.name)}</b><span>${p.score}</span></div>`).join('')}`);
    s.querySelectorAll('[data-i]').forEach(t => t.onclick = () => { pick = +t.dataset.i; leaders(); });
    if (b) cutscene(b);
}

async function nfts() {
    let box = $('nft-dep');
    if (!box) { box = document.createElement('div'); box.id = 'nft-dep'; $('inventoryList').before(box); }
    const items = MOCK_MODE ? [] : (await apiCall('/api/nft/list', {})).items || [];
    box.innerHTML = items.length ? `<div class="lb-card"><b>Депозитные NFT</b>${items.map(n =>
        `<div class="lb-line"><b>${esc(n.gift_name)}</b><button data-w="${n.id}">Вывести</button></div>`).join('')}</div>` : '';
    box.querySelectorAll('[data-w]').forEach(btn => btn.onclick = async () => {
        if (!btn.dataset.sure) { btn.dataset.sure = 1; btn.textContent = 'Точно вывести?'; return; }
        btn.disabled = true;
        const r = await apiCall('/api/nft/withdraw', { id: +btn.dataset.w });
        showToast(r.error || 'Заявка отправлена', !r.error);
        nfts();
        import('./inventory.js').then(m => m.renderInventoryScreen?.());
    });
}

const open = window.openScreen;
window.openScreen = name => { open(name); if (name === 'leaders') leaders(); if (name === 'inventory') nfts(); };

/* ---------- Правило вывода: видно в окнах пополнения и вывода ---------- */
for (const id of ['depositModal', 'withdrawModal']) {
    const el = document.createElement('div');
    el.style.cssText = 'padding:12px;border:1px solid #ffd76a;border-radius:12px;color:#fff;font-size:13px;line-height:1.5;margin:8px 0;text-align:left';
    el.innerHTML = 'ℹ️ <b>Перед выводом</b> пополнение нужно прокрутить в играх 1.5 раза. Пример: пополнили 10 GRAM, сделайте ставок на 15. Вывод также ограничен лимитом вашего уровня.';
    $(id)?.firstElementChild?.children[0]?.after(el);
}

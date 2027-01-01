import { apiCall, MOCK_MODE, showToast, syncBalance, userName } from './core.js';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const rnd = a => a[Math.random() * a.length | 0];

/* ---------- ТЕСТОВЫЙ РЕЖИМ (вне Telegram). В Telegram всё решает сервер ---------- */
const read = (k, d) => JSON.parse(localStorage.getItem(k)) || d;
function mock(url, p) {
    const st = read('arcade_mock_state', { balance: 0, inventory: [] });
    const ev = read('arcade_events', { free: {}, paid: {}, dep: {}, raffles: [] });
    const now = new Date();
    const today = now.getFullYear() === 2027 && now.getMonth() === 0 && now.getDate() <= 7 ? now.getDate() : 0;
    const save = () => { localStorage.setItem('arcade_mock_state', JSON.stringify(st)); localStorage.setItem('arcade_events', JSON.stringify(ev)); };
    let out = { status: 'success' };
    const r = ev.raffles.find(x => x.id === p?.id);
    if (url === '/api/advent/status') out = { today, free: ev.free, paid: ev.paid, deposited_today: ev.dep[today] || 0 };
    if (url === '/api/advent/testdeposit') { ev.dep[today] = 0.5; st.balance += 0.5; }
    if (url === '/api/advent/open') {
        const box = p.paid ? ev.paid : ev.free;
        if (p.day !== today || box[p.day]) return { error: 'Этот подарок сейчас недоступен' };
        if (p.paid && !(ev.dep[today] >= 0.5)) return { error: 'Сначала депозит от 0.5' };
        let prize = { type: 'pct', value: 10 + (Math.random() * 91 | 0) };
        if (p.paid) {
            const x = Math.random();
            if (x < 0.1) prize = { type: 'none', value: 0 };
            else if (x < 0.55) prize = { type: 'pct', value: rnd([10, 25, 50]) };
            else { prize = { type: 'gram', value: rnd([0.05, 0.1, 0.2, 0.3]) }; st.balance += prize.value; }
        }
        box[p.day] = prize; out = { prize };
    }
    if (url === '/api/raffle/list') out = { raffles: ev.raffles };
    if (url === '/api/raffle/create') {
        const sum = p.grams.reduce((a, b) => a + b, 0);
        if (sum > st.balance) return { error: 'Недостаточно средств' };
        const nft = (st.inventory || []).filter(i => p.nft_uids.includes(String(i.uid)));
        st.balance -= sum;
        st.inventory = (st.inventory || []).filter(i => !nft.includes(i));
        ev.raffles.unshift({ id: Date.now(), owner_name: userName, mine: true, channels: p.channels, price: p.price,
            prizes: [...p.grams.map(g => ({ name: g + ' GRAM' })), ...nft.map(n => ({ name: n.name }))],
            ends_at: Date.now() + p.days * 864e5, participants: [], winners: [] });
    }
    if (url === '/api/raffle/join') {
        if (st.balance < r.price) return { error: 'Недостаточно средств' };
        st.balance -= r.price; r.joined = true; r.participants.push(userName);
        if (r.mine && r.price) st.balance += r.price - 0.05;
    }
    if (url === '/api/raffle/testfinish') {
        for (let i = 1; r.participants.length < 8; i++) r.participants.push('Тест ' + i);
        const pool = [...r.participants];
        r.winners = r.prizes.slice(0, pool.length).map(() => pool.splice(Math.random() * pool.length | 0, 1)[0]);
        r.finished = true;
    }
    save(); return out;
}
async function api(url, body, method = 'POST') {
    const d = MOCK_MODE ? mock(url, body) : await apiCall(url, body, method);
    if (d.error) showToast(d.error); else if (method === 'POST') syncBalance();
    return d;
}

/* ---------- 3D КОЛЕСО ---------- */
function overlay(html) {
    const o = document.createElement('div');
    o.className = 'ev-ov'; o.innerHTML = html + '<div class="ev" style="padding:0"><button>Закрыть</button></div>';
    o.querySelector('button').onclick = () => o.remove();
    document.body.append(o); return o;
}
function makeWheel(o, labels) {
    const c = o.querySelector('canvas'), x = c.getContext('2d'), a = Math.PI * 2 / labels.length;
    c.width = c.height = 700; x.translate(350, 350);
    labels.forEach((t, i) => {
        const s = -Math.PI / 2 + i * a;
        x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, 340, s, s + a); x.closePath();
        x.fillStyle = `hsl(${i * 360 / labels.length} 70% ${i % 2 ? 42 : 52}%)`; x.fill();
        x.strokeStyle = '#ffd76a'; x.lineWidth = labels.length > 60 ? 1 : 4; x.stroke();
        x.save(); x.rotate(s + a / 2); x.fillStyle = '#fff'; x.textAlign = 'right';
        x.font = `800 ${Math.max(8, Math.min(34, 260 * a))}px sans-serif`;
        x.fillText(String(t).slice(0, 14), 315, 8); x.restore();
    });
}
function spin(o, i, n, turn) {
    o.querySelector('canvas').style.transform = `rotate(${360 * 6 * turn - (i + .5) * 360 / n}deg)`;
    return new Promise(ok => setTimeout(ok, 5200));
}
const WHEEL = '<div class="ev-stage"><div class="ev-pin"></div><div class="ev-disc"><canvas></canvas></div></div><div class="res"></div>';

/* ---------- АДВЕНТ ---------- */
let paid = false, busy = false;
const text = p => p.type === 'pct' ? `+${p.value}% к депозиту` : p.type === 'gram' ? `+${p.value} GRAM` : 'Пусто';

async function advent() {
    const d = await api('/api/advent/status', null, 'GET');
    if (d.error) return;
    const box = (paid ? d.paid : d.free) || {};
    const colors = ['#e5484d', '#10b981', '#7b61ff', '#f59e0b', '#0ea5e9', '#ec4899', '#ef4444'];
    $('screen-advent').innerHTML = `<div class="ev-row"><button data-back>← В меню</button></div><h2>Адвент-календарь</h2>
    <div class="ev-row"><button data-tab="0" class="${paid ? '' : 'on'}">Бесплатный</button><button data-tab="1" class="${paid ? 'on' : ''}">Платный</button></div>
    <p>${paid ? 'Депозит от 0.5 TON в этот день открывает подарок с колесом.' : 'Один подарок в день: от +10% до +100% к депозиту на 24 часа.'} 1–7 января.</p>
    <div class="ev-days">${colors.map((c, i) => {
        const n = i + 1, p = box[n], now = n === d.today && !p;
        return `<div class="ev-day ${now ? 'now' : p ? '' : 'lock'}" data-day="${n}">
        <div class="ev-gift" style="--c:${c}"><i style="--r:0deg"></i><i style="--r:90deg"></i><i style="--r:180deg"></i><i style="--r:270deg"></i><i class="top"></i><b></b></div>
        <div>${n} января</div><div>${p ? text(p) : now ? 'Открыть' : n < d.today ? 'Пропущен' : 'Закрыт'}</div></div>`;
    }).join('')}</div>`;
    const s = $('screen-advent');
    s.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { paid = b.dataset.tab === '1'; advent(); });
    s.querySelectorAll('.ev-day.now').forEach(el => el.onclick = () => openGift(+el.dataset.day, d));
}
async function openGift(day, d) {
    if (busy) return;
    if (paid && !(d.deposited_today >= 0.5)) {
        if (!MOCK_MODE) { showToast('Пополните от 0.5 TON сегодня'); return window.openDepositModal(); }
        await api('/api/advent/testdeposit'); showToast('Тестовый депозит 0.5 зачислен', true); return advent();
    }
    busy = true;
    const res = await api('/api/advent/open', { day, paid });
    if (res.prize) {
        const p = res.prize;
        if (paid) {
            const seg = [['pct', 10], ['gram', .05], ['pct', 25], ['gram', .1], ['none', 0], ['gram', .2], ['pct', 50], ['gram', .3]];
            let i = seg.findIndex(s => s[0] === p.type && s[1] === p.value);
            if (i < 0) { seg.push([p.type, p.value]); i = seg.length - 1; }
            const o = overlay(WHEEL);
            makeWheel(o, seg.map(([type, value]) => type === 'pct' ? `+${value}%` : type === 'gram' ? `${value} GRAM` : 'Пусто'));
            o.offsetWidth; await spin(o, i, seg.length, 1);
            o.querySelector('.res').innerHTML = `<div class="ev-big">${text(p)}</div>`;
        } else overlay(`<div class="ev-big">🎁<br>${text(p)}</div><div>Действует 24 часа</div>`);
        advent();
    }
    busy = false;
}

/* ---------- РОЗЫГРЫШИ ---------- */
async function raffles() {
    const d = await api('/api/raffle/list', null, 'GET');
    if (d.error) d.raffles = [];
    const s = $('screen-raffle');
    s.innerHTML = `<div class="ev-row"><button data-back>← В меню</button></div><h2>Розыгрыши</h2>
    <button class="go" id="rf-new">＋ Создать свой розыгрыш</button>
    <div class="box rf-how"><p>Добавьте бота админом в свой канал</p><p>Укажите канал, призы, цену и срок</p><p>По окончании колесо выберет победителей</p></div>
    ${d.raffles.length ? '' : '<p>Пока пусто. Создайте первый розыгрыш.</p>'}` + d.raffles.map((r, k) => {
        const over = r.finished || Date.now() >= r.ends_at;
        return `<div class="ev-box"><b>${r.official ? '⭐ ' : ''}${esc(r.owner_name)}: призов ${r.prizes.length}</b>
        <p>${r.prizes.map((p, i) => `${i + 1}) ${esc(p.name)}`).join(', ')}</p>
        <div class="ev-row">${r.channels.map(c => `<a style="color:#7cc4ff" target="_blank" href="https://t.me/${esc(c.slice(1))}">${esc(c)}</a>`).join('')}</div>
        <p>${r.price ? r.price + ' TON' : 'Бесплатно'}, участников ${r.participants.length}, ${over ? 'завершён' : 'до ' + new Date(r.ends_at).toLocaleString('ru')}</p>
        ${over ? (r.winners.length ? `<button class="on" data-show="${k}">Смотреть колесо</button>` : '<p>Победители не определены</p>')
            : `<button class="go" data-join="${k}" ${r.joined ? 'disabled' : ''}>${r.joined ? 'Вы участвуете' : 'Участвовать'}</button>`}
        ${MOCK_MODE && !over ? `<button data-end="${k}">Тест: завершить сейчас</button>` : ''}</div>`;
    }).join('');
    $('rf-new').onclick = form;
    const on = (a, fn) => s.querySelectorAll(`[data-${a}]`).forEach(b => b.onclick = async () => { b.disabled = true; await fn(d.raffles[b.dataset[a]]); });
    on('join', async r => { await api('/api/raffle/join', { id: r.id }); raffles(); });
    on('end', async r => { await api('/api/raffle/testfinish', { id: r.id }); raffles(); });
    on('show', async r => { await draw(r); raffles(); });
}
async function draw(r) {
    const o = overlay(WHEEL);
    let pool = [...r.participants];
    for (let k = 0; k < r.winners.length && o.isConnected; k++) {
        const c = o.querySelector('canvas');
        c.style.transition = 'none'; c.style.transform = 'none';
        makeWheel(o, pool); c.offsetWidth; c.style.transition = '';
        const i = pool.indexOf(r.winners[k]);
        if (i < 0) break;
        await spin(o, i, pool.length, 1);
        o.querySelector('.res').innerHTML += `<div>${k + 1} место: <b>${esc(pool[i])}</b>, приз ${esc(r.prizes[k].name)}</div>`;
        pool.splice(i, 1);
        await new Promise(ok => setTimeout(ok, 900));
    }
}
async function form() {
    const inv = (await api('/api/giftwheel/inventory', {})).inventory?.filter(i => !i.is_demo) || [];
    const s = $('screen-raffle');
    s.innerHTML = `<div class="ev-row"><button id="rf-back">← Назад</button></div><h2>Новый розыгрыш</h2><div class="ev-box">
    <p><b>1.</b> Сначала добавьте бота админом в канал. Каналы через пробел (до 5), первый ваш</p><input id="rf-ch" placeholder="@mychannel @second">
    <p><b>2.</b> Призы в GRAM через пробел: 1 место, 2 место и т.д. (спишутся с баланса)</p><input id="rf-gr" placeholder="1 0.5 0.2">
    ${inv.length ? '<p>NFT из инвентаря</p>' : ''}${inv.map(n => `<label><input type="checkbox" style="width:auto" value="${esc(n.uid)}"> ${esc(n.name)}</label>`).join('')}
    <p><b>3.</b> Участие, TON (комиссия 0.05 с каждого)</p><select id="rf-price"><option value="0">Бесплатно</option><option>0.1</option><option>0.15</option><option>0.2</option><option>0.25</option><option>0.3</option></select>
    <p><b>4.</b> Длительность, дней</p><input id="rf-days" type="number" min="1" max="30" value="3">
    <button class="go" id="rf-ok">Создать и заблокировать призы</button></div>`;
    $('rf-back').onclick = raffles;
    $('rf-ok').onclick = async () => {
        const channels = $('rf-ch').value.trim().split(/[\s,]+/);
        const grams = $('rf-gr').value.trim().split(/\s+/).filter(Boolean).map(Number);
        const nft_uids = [...s.querySelectorAll('[type=checkbox]:checked')].map(c => c.value);
        const days = +$('rf-days').value, total = grams.length + nft_uids.length;
        if (channels.length > 5 || !channels.every(c => /^@\w{4,32}$/.test(c))) return showToast('Укажите каналы в виде @name');
        if (!total || total > 15 || !grams.every(g => g > 0)) return showToast('Нужно от 1 до 15 призов');
        if (!(Number.isInteger(days) && days >= 1 && days <= 30)) return showToast('Срок от 1 до 30 дней');
        $('rf-ok').disabled = true;
        const res = await api('/api/raffle/create', { channels, grams, nft_uids, days, price: +$('rf-price').value });
        if (res.error) $('rf-ok').disabled = false; else raffles();
    };
}

window.openAdvent = () => { window.openScreen('advent'); advent(); };
window.openRaffle = () => { window.openScreen('raffle'); raffles(); };
document.addEventListener('click', e => { if (e.target.closest('[data-back]')) window.openScreen('games'); });

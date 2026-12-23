// --- START OF FILE dice.js ---
import * as core from './core.js';
import { showResult } from './core.js';

const $ = id => document.getElementById(id);

let currentMode = 'v1';
let v2BetType = 'evenodd';
let v2Value = 'even';
let v2LadderChoice = 'even';
let ladderState = null;

const EDGE = 0.94;
const LADDER_STEP = 1.88;

const fmt = n => Number(n).toFixed(2);
const hap = (k = 'light') => { try { window.Telegram.WebApp.HapticFeedback.impactOccurred(k); } catch (e) {} };
const toast = (t, ok = false) => core.showToast(t, ok);

function v1Stats() {
    const t = +$('dice-threshold').value;
    const c = (100 - t) / 100;
    const m = EDGE / c;
    const b = Math.max(0, +$('dice-bet').value || 0);
    return { t, c, m, b };
}

function updateV1UI() {
    const s = v1Stats();
    const red = $('dice-red'); if (red) red.style.width = s.t + '%';
    const marker = $('dice-marker'); if (marker) marker.style.left = s.t + '%';
    const thrTxt = $('dice-threshold-text'); if (thrTxt) thrTxt.textContent = fmt(s.t);
    const chanceEl = $('dice-chance'); if (chanceEl) chanceEl.textContent = (s.c * 100).toFixed(2) + '%';
    const multEl = $('dice-mult'); if (multEl) multEl.textContent = 'x' + s.m.toFixed(2);
    const returnEl = $('dice-return'); if (returnEl) returnEl.textContent = fmt(s.b * s.m);
    const possibleEl = $('dice-possible');
    if (possibleEl && currentMode === 'v1') possibleEl.textContent = fmt(s.b * s.m) + ' GRAM';
    const payoutLabel = $('dice-payout-label');
    if (payoutLabel && currentMode === 'v1') payoutLabel.textContent = 'Возможная выплата';
}

function setV1ResultMarker(v, opts = {}) {
    const m = $('dice-result-marker');
    if (!m) return;
    m.style.left = Math.max(0, Math.min(100, v)) + '%';
    const tag = $('dice-result-tag');
    if (tag) tag.textContent = fmt(v);
    if (opts.active !== undefined) m.classList.toggle('active', opts.active);
    if (opts.state !== undefined) {
        m.classList.remove('win', 'loss');
        if (opts.state) m.classList.add(opts.state);
    }
}

function addHistory(text, type) {
    const hist = $('dice-history');
    if (!hist) return;
    const el = document.createElement('div');
    el.className = 'dice-chip ' + (type === 'win' ? 'win' : 'loss');
    el.textContent = text;
    hist.prepend(el);
    while (hist.children.length > 12) hist.lastChild.remove();
}

function clearResultUI() {
    const res = $('dice-result');
    if (res) { res.textContent = '— — . — —'; res.className = 'dice-result'; }
    const st = $('dice-status');
    if (st) st.textContent = 'Выбери вероятность и нажми «Играть»';
    const dist = $('dice-distance');
    if (dist) dist.classList.remove('show', 'win', 'loss');
}

function clearResultUIv2() {
    const res = $('dice-v2-result');
    if (res) { res.textContent = '—'; res.className = 'dice-result'; }
    const st = $('dice-v2-status');
    if (st) st.textContent = 'Выбери тип ставки и нажми «Играть»';
    const cubeRes = $('dice-cube-result');
    if (cubeRes) { cubeRes.textContent = ''; cubeRes.classList.remove('show'); }
    document.querySelectorAll('.dice-v2-seg').forEach(s => s.classList.remove('hit'));
}

async function playV1() {
    const s = v1Stats();
    if (s.b <= 0 || !Number.isFinite(s.b)) { toast('Введи корректную ставку'); return; }
    if (s.b > core.score) { toast('Недостаточно GRAM'); return; }

    const btn = $('dice-play'); if (btn) { btn.disabled = true; btn.textContent = 'БРОСАЕМ…'; }
    if ($('dice-toast')) { $('dice-toast').textContent = ''; $('dice-toast').className = 'dice-toast'; }
    clearResultUI();
    if ($('dice-status')) $('dice-status').textContent = 'Кости летят…';

    let i = 0;
    const interval = setInterval(() => {
        const v = Math.random() * 100;
        const res = $('dice-result'); if (res) res.textContent = fmt(v);
        setV1ResultMarker(v, { active: false, state: null });
        if (++i >= 10) {
            clearInterval(interval);
            sendV1(s);
        }
    }, 70);
}

async function sendV1(s) {
    const res = await core.apiCall('/api/dice/play', {
        mode: 'v1', threshold: s.t, bet: s.b, is_demo: core.isDemoMode
    });
    const btn = $('dice-play'); if (btn) { btn.disabled = false; btn.textContent = 'ИГРАТЬ'; }

    if (res && res.error) { toast(res.error); return; }

    core.updateBalance(res.new_balance);

    const resultEl = $('dice-result');
    if (resultEl) {
        resultEl.textContent = fmt(res.roll);
        resultEl.className = 'dice-result pop ' + (res.is_win ? 'win' : 'loss');
    }
    setV1ResultMarker(res.roll, { active: true, state: res.is_win ? 'win' : 'loss' });

    const dist = $('dice-distance');
    if (dist) {
        const lo = Math.min(res.roll, res.threshold);
        const hi = Math.max(res.roll, res.threshold);
        const w = hi - lo;
        if (w >= 0.6) {
            dist.style.left = lo + '%';
            dist.style.width = w + '%';
            dist.classList.remove('win', 'loss');
            dist.classList.add('show', res.is_win ? 'win' : 'loss');
        } else {
            dist.classList.remove('show');
        }
    }

    const statusEl = $('dice-status');
    if (statusEl) {
        statusEl.innerHTML = res.is_win
            ? '<b style="color:#10B981">Победа x' + res.multiplier.toFixed(2) + '</b> · ' + fmt(res.roll)
            : '<b style="color:#ef4444">Мимо</b> · ставка проиграна';
    }

    if ($('dice-toast')) {
        $('dice-toast').textContent = res.is_win
            ? 'Выплата ' + fmt(res.payout) + ' GRAM'
            : 'Потеряно ' + fmt(s.b) + ' GRAM';
        $('dice-toast').className = 'dice-toast show ' + (res.is_win ? 'good' : 'bad');
    }
    addHistory(fmt(res.roll), res.is_win ? 'win' : 'loss');
    hap(res.is_win ? 'medium' : 'light');
    updateV1UI();

    showResult({
        win: res.is_win,
        bet: s.b,
        mult: res.multiplier,
        payout: res.payout,
        name: 'DICE V.1',
        emoji: '🎲',
        sub: res.is_win ? 'Выигрыш зачислен на баланс' : '',
        btn1: res.is_win ? 'Забрать' : 'Продолжить',
        btn2: null
    });
}

const CUBE_ROTATIONS = {
    1: 'rotateX(0deg) rotateY(0deg)',
    2: 'rotateX(0deg) rotateY(-90deg)',
    3: 'rotateX(-90deg) rotateY(0deg)',
    4: 'rotateX(90deg) rotateY(0deg)',
    5: 'rotateX(0deg) rotateY(90deg)',
    6: 'rotateX(0deg) rotateY(180deg)'
};

function rollCube(result, cb) {
    const cube = $('dice-cube');
    const resEl = $('dice-cube-result');
    if (!cube) { cb(); return; }
    cube.classList.remove('rolling');
    void cube.offsetWidth;
    cube.classList.add('rolling');
    if (resEl) resEl.classList.remove('show');

    document.querySelectorAll('.dice-v2-seg').forEach(s => s.classList.remove('hit'));

    setTimeout(() => {
        cube.classList.remove('rolling');
        cube.style.transform = CUBE_ROTATIONS[result] || CUBE_ROTATIONS[1];
        if (resEl) {
            resEl.textContent = result;
            resEl.classList.add('show');
        }
        setTimeout(cb, 200);
    }, 1100);
}

function renderV2Bar() {
    const clip = $('dice-v2-clip');
    if (!clip) return;
    if (clip.children.length === 6) return;
    clip.innerHTML = '';
    for (let i = 1; i <= 6; i++) {
        const seg = document.createElement('div');
        seg.className = 'dice-v2-seg';
        seg.dataset.n = i;
        seg.textContent = i;
        clip.appendChild(seg);
    }
}

function paintV2Zones() {
    const segs = document.querySelectorAll('.dice-v2-seg');
    segs.forEach(s => s.classList.remove('loss-zone', 'win-zone', 'safe-zone'));

    if (v2BetType === 'evenodd' || v2BetType === 'ladder') {
        const choice = v2BetType === 'ladder' ? v2LadderChoice : v2Value;
        const winEven = choice === 'even';
        segs.forEach(s => {
            const n = +s.dataset.n;
            const isEven = n % 2 === 0;
            const win = winEven ? isEven : !isEven;
            s.classList.add(win ? 'win-zone' : 'loss-zone');
        });
    } else if (v2BetType === 'half') {
        const low = v2Value === 'low';
        segs.forEach(s => {
            const n = +s.dataset.n;
            s.classList.add((low ? n <= 3 : n >= 4) ? 'win-zone' : 'loss-zone');
        });
    } else if (v2BetType === 'exact') {
        const target = +v2Value;
        segs.forEach(s => {
            const n = +s.dataset.n;
            s.classList.add(n === target ? 'win-zone' : 'loss-zone');
        });
    }

    if (v2BetType === 'ladder' && ladderState && !ladderState.safe_used) {
        segs.forEach(s => {
            if (s.classList.contains('loss-zone')) s.classList.add('safe-zone');
        });
    }
}

function highlightV2Hit(n) {
    document.querySelectorAll('.dice-v2-seg').forEach(s => {
        s.classList.remove('hit');
        if (+s.dataset.n === n) s.classList.add('hit');
    });
}

function setV2Marker(n, opts = {}) {
    const m = $('dice-v2-marker');
    if (!m) return;
    const pos = ((n - 0.5) / 6) * 100;
    m.style.left = pos + '%';
    const tag = $('dice-v2-tag');
    if (tag) tag.textContent = n;
    if (opts.active !== undefined) m.classList.toggle('active', opts.active);
    if (opts.state !== undefined) {
        m.classList.remove('win', 'loss', 'safe');
        if (opts.state) m.classList.add(opts.state);
    }
}

function renderV2ValueChoices() {
    const label = $('dice-v2-value-label');
    const grid = $('dice-v2-value-grid');
    if (!grid) return;
    grid.innerHTML = '';
    grid.className = 'dice-choice-grid';

    if (v2BetType === 'evenodd' || v2BetType === 'ladder') {
        if (label) label.textContent = v2BetType === 'ladder' ? 'Чёт или нечет (лестница)' : 'Чёт или нечет';
        grid.classList.add('cols-2');
        const cur = v2BetType === 'ladder' ? v2LadderChoice : v2Value;
        const opts = [
            { v: 'even', t: 'ЧЁТ', s: '2 · 4 · 6' },
            { v: 'odd',  t: 'НЕЧЕТ', s: '1 · 3 · 5' },
        ];
        opts.forEach(o => {
            const b = document.createElement('button');
            b.className = 'dice-choice' + (cur === o.v ? ' sel' : '');
            b.innerHTML = o.t + '<small>' + o.s + '</small>';
            b.onclick = () => {
                if (v2BetType === 'ladder' && ladderState) return;
                if (v2BetType === 'ladder') v2LadderChoice = o.v;
                else v2Value = o.v;
                renderV2ValueChoices();
                paintV2Zones();
            };
            grid.appendChild(b);
        });
    } else if (v2BetType === 'half') {
        if (label) label.textContent = 'Половина';
        grid.classList.add('cols-2');
        const opts = [
            { v: 'low',  t: '1 – 3', s: 'низ' },
            { v: 'high', t: '4 – 6', s: 'верх' },
        ];
        opts.forEach(o => {
            const b = document.createElement('button');
            b.className = 'dice-choice' + (v2Value === o.v ? ' sel' : '');
            b.innerHTML = o.t + '<small>' + o.s + '</small>';
            b.onclick = () => {
                if (v2BetType === 'half' && ladderState) return;
                v2Value = o.v;
                renderV2ValueChoices();
                paintV2Zones();
            };
            grid.appendChild(b);
        });
    } else if (v2BetType === 'exact') {
        if (label) label.textContent = 'Какое число выпадет';
        grid.classList.add('cols-3');
        for (let i = 1; i <= 6; i++) {
            const b = document.createElement('button');
            b.className = 'dice-choice' + (+v2Value === i ? ' sel' : '');
            b.innerHTML = i + '<small>x5.60</small>';
            b.onclick = () => {
                v2Value = i;
                renderV2ValueChoices();
                paintV2Zones();
            };
            grid.appendChild(b);
        }
    }
}

function updateLadderUI() {
    const box = $('dice-ladder-box');
    if (!box) return;
    const isLadder = v2BetType === 'ladder';
    box.style.display = isLadder ? 'block' : 'none';
    if (!isLadder) return;

    if (ladderState) {
        const multEl = $('dice-ladder-mult'); if (multEl) multEl.textContent = 'x' + ladderState.mult.toFixed(2);
        const lblEl = $('dice-ladder-label'); if (lblEl) lblEl.textContent = 'Следующий множитель';
        const betEl = $('dice-ladder-bet'); if (betEl) betEl.textContent = fmt(ladderState.bet);
        const safeWrap = $('dice-ladder-safe-wrap'); if (safeWrap) safeWrap.style.display = 'inline';
        const safeBadge = $('dice-ladder-safe-badge');
        if (safeBadge) safeBadge.textContent = ladderState.safe_used ? 'Сейф использован' : 'Сейф доступен';
        const btnCash = $('dice-ladder-cash'); if (btnCash) btnCash.style.display = ladderState.round > 0 ? 'block' : 'none';
    } else {
        const multEl = $('dice-ladder-mult'); if (multEl) multEl.textContent = 'x' + LADDER_STEP.toFixed(2);
        const lblEl = $('dice-ladder-label'); if (lblEl) lblEl.textContent = 'Множитель первого раунда';
        const betEl = $('dice-ladder-bet'); if (betEl) betEl.textContent = fmt(+$('dice-bet').value || 0);
        const safeWrap = $('dice-ladder-safe-wrap'); if (safeWrap) safeWrap.style.display = 'none';
        const btnCash = $('dice-ladder-cash'); if (btnCash) btnCash.style.display = 'none';
    }

    if (currentMode === 'v2') {
        const b = Math.max(0, +$('dice-bet').value || 0);
        let mult = 1.88;
        if (v2BetType === 'exact') mult = 5.6;
        if (v2BetType === 'ladder') mult = ladderState ? ladderState.mult : LADDER_STEP;
        const possibleEl = $('dice-possible');
        const payoutLabel = $('dice-payout-label');
        if (v2BetType === 'ladder' && ladderState && ladderState.round > 0) {
            const actual = (ladderState.bet * ladderState.mult) / LADDER_STEP;
            if (possibleEl) possibleEl.textContent = fmt(actual) + ' GRAM';
            if (payoutLabel) payoutLabel.textContent = 'Можно забрать сейчас';
        } else {
            if (possibleEl) possibleEl.textContent = fmt(b * mult) + ' GRAM';
            if (payoutLabel) payoutLabel.textContent = 'Возможная выплата';
        }
    }
}

function updateV2UI() {
    renderV2Bar();
    renderV2ValueChoices();
    paintV2Zones();
    updateLadderUI();
}

async function playV2() {
    const b = Math.max(0, +$('dice-bet').value || 0);
    if (b <= 0 || !Number.isFinite(b)) { toast('Введи корректную ставку'); return; }
    if (b > core.score) { toast('Недостаточно GRAM'); return; }

    const btn = $('dice-play'); if (btn) { btn.disabled = true; btn.textContent = 'БРОСАЕМ…'; }
    if ($('dice-toast')) { $('dice-toast').textContent = ''; $('dice-toast').className = 'dice-toast'; }
    clearResultUIv2();
    if ($('dice-v2-status')) $('dice-v2-status').textContent = 'Кости летят…';

    if (v2BetType === 'ladder') {
        if (!ladderState) {
            const res = await core.apiCall('/api/dice/ladder/start', {
                bet: b, choice: v2LadderChoice, is_demo: core.isDemoMode
            });
            if (res && res.error) {
                if (btn) { btn.disabled = false; btn.textContent = 'ИГРАТЬ'; }
                toast(res.error);
                return;
            }
            core.updateBalance(res.new_balance);
            ladderState = { bet: b, mult: res.mult, safe_used: false, round: 0 };
            updateLadderUI();
        }
        const stepRes = await core.apiCall('/api/dice/ladder/step', {});
        if (stepRes && stepRes.error) {
            if (btn) { btn.disabled = false; btn.textContent = 'ИГРАТЬ'; }
            toast(stepRes.error);
            return;
        }
        const n = stepRes.dice;
        rollCube(n, () => {
            setV2Marker(n, { active: true, state: stepRes.status === 'lost' ? 'loss' : 'win' });
            highlightV2Hit(n);

            if (stepRes.status === 'win') {
                ladderState.mult = stepRes.mult;
                ladderState.round = stepRes.round;
                const resEl = $('dice-v2-result');
                if (resEl) { resEl.textContent = n; resEl.className = 'dice-result pop win'; }
                const st = $('dice-v2-status');
                if (st) st.innerHTML = '<b style="color:#10B981">Победа</b> · Забери x' + (stepRes.current_payout / ladderState.bet).toFixed(2) + ' (' + fmt(stepRes.current_payout) + ' GRAM) или иди дальше';
                addHistory(String(n), 'win');
                toast('Победа! Можно забрать ' + fmt(stepRes.current_payout) + ' GRAM', true);
                hap('medium');
            } else if (stepRes.status === 'safe') {
                ladderState.mult = stepRes.mult;
                ladderState.safe_used = true;
                ladderState.round = stepRes.round;
                const resEl = $('dice-v2-result');
                if (resEl) { resEl.textContent = n; resEl.className = 'dice-result pop loss'; }
                const st = $('dice-v2-status');
                if (st) st.innerHTML = '<b style="color:#fbbf24">СЕЙФ ✦</b> · Защита сработала · следующий x' + stepRes.mult.toFixed(2);
                toast('Сейф! Следующий множитель x' + stepRes.mult.toFixed(2), true);
                addHistory(String(n), 'win');
                hap('heavy');
            } else {
                ladderState = null;
                core.updateBalance(stepRes.new_balance);
                const resEl = $('dice-v2-result');
                if (resEl) { resEl.textContent = n; resEl.className = 'dice-result pop loss'; }
                const st = $('dice-v2-status');
                if (st) st.innerHTML = '<b style="color:#ef4444">Проигрыш</b> · Лестница сгорела';
                toast('Проигрыш! Потеряно ' + fmt(stepRes.lost) + ' GRAM');
                addHistory(String(n), 'loss');
                hap('heavy');
                showResult({
                    win: false,
                    bet: stepRes.lost,
                    mult: 0,
                    payout: 0,
                    emoji: '🎲',
                    title: 'Проигрыш',
                    name: 'DICE V.2 LADDER',
                    btn1: 'Продолжить'
                });
            }
            updateLadderUI();
            updateV2UI();
            if (btn) { btn.disabled = false; btn.textContent = 'ИГРАТЬ'; }
        });
        return;
    }

    const res = await core.apiCall('/api/dice/play', {
        mode: 'v2', bet_type: v2BetType, value: v2Value,
        bet: b, is_demo: core.isDemoMode
    });
    if (res && res.error) {
        if (btn) { btn.disabled = false; btn.textContent = 'ИГРАТЬ'; }
        toast(res.error);
        return;
    }

    rollCube(res.dice, () => {
        setV2Marker(res.dice, { active: true, state: res.is_win ? 'win' : 'loss' });
        highlightV2Hit(res.dice);
        core.updateBalance(res.new_balance);
        const resEl = $('dice-v2-result');
        if (resEl) { resEl.textContent = res.dice; resEl.className = 'dice-result pop ' + (res.is_win ? 'win' : 'loss'); }
        const st = $('dice-v2-status');
        if (st) st.innerHTML = res.is_win
            ? '<b style="color:#10B981">Победа x' + res.multiplier.toFixed(2) + '</b> · Выпало ' + res.dice
            : '<b style="color:#ef4444">Мимо</b> · Выпало ' + res.dice;
        addHistory(String(res.dice), res.is_win ? 'win' : 'loss');
        toast(res.is_win ? 'Выплата ' + fmt(res.payout) + ' GRAM' : 'Потеряно ' + fmt(b) + ' GRAM', res.is_win);
        hap(res.is_win ? 'medium' : 'light');
        if (btn) { btn.disabled = false; btn.textContent = 'ИГРАТЬ'; }

        showResult({
            win: res.is_win,
            bet: b,
            mult: res.multiplier,
            payout: res.payout,
            name: 'DICE V.2',
            emoji: '🎲',
            sub: res.is_win ? 'Выигрыш зачислен на баланс' : '',
            btn1: res.is_win ? 'Забрать' : 'Продолжить',
            btn2: null
        });
    });
}

async function cashoutLadder() {
    if (!ladderState) return;
    const res = await core.apiCall('/api/dice/ladder/cashout', {});
    if (res && res.error) { toast(res.error); return; }
    core.updateBalance(res.new_balance);
    toast('Забрано ' + fmt(res.payout) + ' GRAM', true);
    const bet = ladderState.bet;
    const mult = ladderState.mult / LADDER_STEP;
    ladderState = null;
    const st = $('dice-v2-status');
    if (st) st.innerHTML = '<b style="color:#10B981">Забрано ' + fmt(res.payout) + ' GRAM</b>';
    updateLadderUI();
    updateV2UI();

    showResult({
        win: true,
        bet: bet,
        mult: mult,
        payout: res.payout,
        name: 'DICE V.2 LADDER',
        emoji: '🎲',
        sub: 'Выигрыш зачислен на баланс',
        btn1: 'Забрать',
        btn2: null
    });
}

function setMode(mode) {
    currentMode = mode;
    document.querySelectorAll('.dice-mode-tab').forEach(t => t.classList.toggle('active', t.dataset.mode === mode));
    const indicator = $('dice-mode-indicator');
    if (indicator) indicator.classList.toggle('right', mode === 'v2');
    const v1Only = document.querySelectorAll('.dice-v1-only');
    const v2Only = document.querySelectorAll('.dice-v2-only');
    v1Only.forEach(el => el.style.display = mode === 'v1' ? 'block' : 'none');
    v2Only.forEach(el => el.style.display = mode === 'v2' ? 'block' : 'none');
    if (mode === 'v1') updateV1UI();
    else updateV2UI();
}

export function resetDiceVisuals() {
    if (!$('dice-threshold')) return;
    renderV2Bar();
    renderV2ValueChoices();
    paintV2Zones();

    const thr = $('dice-threshold');
    if (thr) thr.oninput = updateV1UI;

    const bet = $('dice-bet');
    if (bet) {
        bet.oninput = () => {
            document.querySelectorAll('.dice-quick button').forEach(b => b.classList.remove('sel'));
            if (currentMode === 'v1') updateV1UI();
            else updateLadderUI();
        };
    }

    document.querySelectorAll('.dice-quick button').forEach(btn => {
        btn.onclick = () => {
            const v = btn.dataset.v;
            const bEl = $('dice-bet');
            if (!bEl) return;
            bEl.value = v === 'max' ? fmt(core.score) : v;
            document.querySelectorAll('.dice-quick button').forEach(b => b.classList.remove('sel'));
            btn.classList.add('sel');
            if (currentMode === 'v1') updateV1UI();
            else updateLadderUI();
        };
    });

    document.querySelectorAll('.dice-mode-tab').forEach(tab => {
        tab.onclick = () => setMode(tab.dataset.mode);
    });

    document.querySelectorAll('.dice-bet-type-btn').forEach(btn => {
        btn.onclick = () => {
            if (ladderState) return;
            v2BetType = btn.dataset.betType;
            document.querySelectorAll('.dice-bet-type-btn').forEach(b => b.classList.remove('sel'));
            btn.classList.add('sel');
            if (v2BetType === 'evenodd') v2Value = 'even';
            if (v2BetType === 'half') v2Value = 'low';
            if (v2BetType === 'exact') v2Value = 1;
            if (v2BetType === 'ladder') v2LadderChoice = 'even';
            renderV2ValueChoices();
            paintV2Zones();
            updateLadderUI();
        };
    });

    const play = $('dice-play');
    if (play) play.onclick = () => {
        if (currentMode === 'v1') playV1();
        else playV2();
    };

    const btnCash = $('dice-ladder-cash');
    if (btnCash) btnCash.onclick = cashoutLadder;

    clearResultUI();
    clearResultUIv2();
    updateV1UI();
    updateV2UI();
    setMode('v1');
}
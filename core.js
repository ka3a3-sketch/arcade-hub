// --- START OF FILE core.js ---

export let tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
if (tg) { try { tg.expand(); } catch (e) {} }

export const API_BASE_URL = "https://arcade-hub-api-o1jd.onrender.com";

export const MOCK_MODE = !(tg && tg.initData);
const LS_KEY = 'arcade_mock_state';
function mockLoad() { try { return JSON.parse(localStorage.getItem(LS_KEY)) || {}; } catch (e) { return {}; } }
function mockSave(st) { try { localStorage.setItem(LS_KEY, JSON.stringify(st)); } catch (e) {} }

window.openScreen = window.openScreen || function(screenName) {
    document.querySelectorAll('.screen').forEach(el => el.classList.remove('active'));
    let target = document.getElementById('screen-' + screenName);
    if (target) target.classList.add('active');
};
window.openGame = window.openGame || function(gameName) {
    window.openScreen(gameName);
    const mods = { iceUpgrade: './iceUpgrade.js', escape: './escape.js', mines: './mines.js', reis: './reis.js', upgrade: './upgrade.js', plinko: './plinko.js' };
    const fns = { iceUpgrade: 'drawUpgradeFrame', escape: 'resetEscapeVisuals', mines: 'initGrid', reis: 'resetReisVisuals', upgrade: 'resetUpgradeVisuals', plinko: 'resetPlinkoVisuals' };
    if (mods[gameName]) {
        import(mods[gameName]).then(m => { if (m[fns[gameName]]) m[fns[gameName]](); }).catch(e => console.log(e));
    }
};
window.switchNav = window.switchNav || function(screenName, btnElement) {
    window.openScreen(screenName);
    document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));
    if (btnElement) btnElement.classList.add('active');
};

export async function apiCall(endpoint, payload = null, method = 'POST') {
    if (MOCK_MODE) return mockApi(endpoint, payload, method);
    if (!tg || !tg.initData) { showToast("Запустите игру внутри Telegram!", false); return { error: "Not in Telegram environment" }; }
    try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 60000);
        let options = { method, headers: { 'Authorization': tg.initData }, signal: controller.signal };
        if (payload) { options.headers['Content-Type'] = 'application/json'; options.body = JSON.stringify(payload); }
        let res = await fetch(`${API_BASE_URL}${endpoint}`, options);
        clearTimeout(timeoutId);
        if (!res.ok) {
            let errorText = `Ошибка сервера: ${res.status}`;
            try {
                let errData = await res.json();
                if (errData.error) {
                    if (errData.error === "Insufficient funds") errorText = "Недостаточно средств на балансе!";
                    else if (errData.error === "Invalid params") errorText = "Недопустимая сумма ставки!";
                    else if (errData.error === "No active game") errorText = "Игра уже завершена!";
                    else errorText = errData.error;
                }
            } catch (e) {}
            if (res.status === 401) return { error: "Сессия устарела. Перезапустите Mini App." };
            return { error: errorText };
        }
        return await res.json();
    } catch (e) {
        console.error("apiCall error:", endpoint, e && e.name, e && e.message);
        if (e.name === 'AbortError') return { error: "Сервер не отвечает (тайм-аут)" };
        return { error: "Ошибка сети или сервер недоступен" };
    }
}

/* ===== MOCK ===== */
const MOCK_PLINKO_HT = {
    8: { low: [5.6, 2.1, 1.1, 1, .5], med: [13, 3, 1.3, .7, .4], high: [29, 4, 1.5, .3, .2] },
    10: { low: [8.9, 3, 1.4, 1.1, 1, .5], med: [22, 5, 2, 1.4, .6, .4], high: [76, 10, 3, .9, .3, .2] },
    12: { low: [10, 3, 1.6, 1.4, 1.1, 1, .5], med: [33, 11, 4, 2, 1.1, .6, .3], high: [170, 24, 8.1, 2, .7, .2, .2] },
    14: { low: [7.1, 4, 1.9, 1.4, 1.3, 1.1, 1, .5], med: [58, 15, 7, 4, 1.9, 1, .5, .2], high: [420, 56, 18, 5, 1.9, .3, .2, .2] },
    16: { low: [16, 9, 2, 1.4, 1.4, 1.2, 1.1, 1, .5], med: [110, 41, 10, 5, 3, 1.5, 1, .5, .3], high: [1000, 130, 26, 9, 4, 2, .2, .2, .2] }
};
const MOCK_PLINKO_TARGET = 0.97;
function _mockPlinkoRound(v) { if (v >= 100) return Math.round(v); if (v >= 10) return Math.round(v * 10) / 10; return Math.round(v * 100) / 100; }
function _mockPlinkoTable(rows, risk) {
    const h = MOCK_PLINKO_HT[rows][risk];
    const m = h.concat(h.slice(0, -1).reverse());
    const probs = m.map((_, i) => { let r = 1; for (let k = 1; k <= i; k++) r = r * (rows - k + 1) / k; return r / Math.pow(2, rows); });
    const raw = m.reduce((a, v, i) => a + v * probs[i], 0);
    const sc = MOCK_PLINKO_TARGET / raw;
    return m.map(v => _mockPlinkoRound(v * sc));
}
const MOCK_SELL_RATE = 0.90;

// Мок-кейсы (только для MOCK_MODE — локальная разработка без Telegram)
const MOCK_CASES = [
    { id: "free", name: "Free Case", price: 0, chest: "free", bg: "linear-gradient(160deg,#1e2a4a,#070a0f)",
      prizes: [
          { type: "ton", name: "0.01 GRAM", price: 0.01, chance: 70, img: null },
          { type: "ton", name: "0.05 GRAM", price: 0.05, chance: 25, img: null },
          { type: "ton", name: "0.2 GRAM", price: 0.2, chance: 4.5, img: null },
          { type: "nft", slug: "toybear", name: "Toy Bear", price: 37, chance: 0.25, img: "https://fragment.com/file/gifts/toybear/original.webp" },
          { type: "nft", slug: "eternalrose", name: "Eternal Rose", price: 36, chance: 0.15, img: "https://fragment.com/file/gifts/eternalrose/original.webp" },
          { type: "nft", slug: "santahat", name: "Santa Hat", price: 10, chance: 0.1, img: "https://fragment.com/file/gifts/santahat/original.webp" },
      ]},
    { id: "stone", name: "Stone Case", price: 0.5, chest: "stone", bg: "linear-gradient(160deg,#2a2f3a,#070a0f)",
      prizes: [
          { type: "ton", name: "0.1 GRAM", price: 0.1, chance: 55, img: null },
          { type: "ton", name: "0.5 GRAM", price: 0.5, chance: 36, img: null },
          { type: "ton", name: "2 GRAM", price: 2, chance: 7.5, img: null },
          { type: "nft", slug: "santahat", name: "Santa Hat", price: 10, chance: 0.7, img: "https://fragment.com/file/gifts/santahat/original.webp" },
          { type: "nft", slug: "candycane", name: "Candy Cane", price: 8, chance: 0.5, img: "https://fragment.com/file/gifts/candycane/original.webp" },
      ]},
    { id: "gold", name: "Gold Case", price: 1, chest: "gold", bg: "linear-gradient(160deg,#3a2f12,#070a0f)",
      prizes: [
          { type: "ton", name: "0.3 GRAM", price: 0.3, chance: 54, img: null },
          { type: "ton", name: "1 GRAM", price: 1, chance: 37, img: null },
          { type: "ton", name: "5 GRAM", price: 5, chance: 7.5, img: null },
          { type: "nft", slug: "bigyear", name: "Big Year", price: 8, chance: 0.7, img: "https://fragment.com/file/gifts/bigyear/original.webp" },
          { type: "nft", slug: "homemadecake", name: "Homemade Cake", price: 9, chance: 0.3, img: "https://fragment.com/file/gifts/homemadecake/original.webp" },
      ]},
    { id: "legendary", name: "Legendary Case", price: 150, chest: "nether", bg: "linear-gradient(160deg,#3a1414,#070a0f)",
      prizes: [
          { type: "ton", name: "40 GRAM", price: 40, chance: 54, img: null },
          { type: "ton", name: "150 GRAM", price: 150, chance: 37, img: null },
          { type: "ton", name: "700 GRAM", price: 700, chance: 7.5, img: null },
          { type: "nft", slug: "plushpepe", name: "Plush Pepe", price: 7001, chance: 0.1, img: "https://fragment.com/file/gifts/plushpepe/original.webp" },
      ]},
        { id: "romantic", name: "Romantic Case", price: 2, chest: "romantic", bg: "linear-gradient(160deg,#4a1028,#070a0f)",
      prizes: [
          { type: "ton", name: "0.6 GRAM", price: 0.6, chance: 54, img: null },
          { type: "ton", name: "2 GRAM", price: 2, chance: 37, img: null },
          { type: "ton", name: "10 GRAM", price: 10, chance: 7.5, img: null },
          { type: "nft", slug: "cupidcharm", name: "Cupid Charm", price: 36, chance: 0.7, img: "https://fragment.com/file/gifts/cupidcharm/original.webp" },
          { type: "nft", slug: "trappedheart", name: "Trapped Heart", price: 28, chance: 0.5, img: "https://fragment.com/file/gifts/trappedheart/original.webp" },
          { type: "nft", slug: "lovepotion", name: "Love Potion", price: 17, chance: 0.2, img: "https://fragment.com/file/gifts/lovepotion/original.webp" },
          { type: "nft", slug: "eternalrose", name: "Eternal Rose", price: 36, chance: 0.1, img: "https://fragment.com/file/gifts/eternalrose/original.webp" },
      ]},
    { id: "crypto", name: "Crypto Case", price: 3, chest: "crypto", bg: "linear-gradient(160deg,#0f2440,#070a0f)",
      prizes: [
          { type: "ton", name: "1 GRAM", price: 1, chance: 54, img: null },
          { type: "ton", name: "3 GRAM", price: 3, chance: 37, img: null },
          { type: "ton", name: "15 GRAM", price: 15, chance: 7.5, img: null },
          { type: "nft", slug: "heroichelmet", name: "Heroic Helmet", price: 200, chance: 0.7, img: "https://fragment.com/file/gifts/heroichelmet/original.webp" },
          { type: "nft", slug: "signetring", name: "Signet Ring", price: 41, chance: 0.5, img: "https://fragment.com/file/gifts/signetring/original.webp" },
          { type: "nft", slug: "swisswatch", name: "Swiss Watch", price: 66, chance: 0.2, img: "https://fragment.com/file/gifts/swisswatch/original.webp" },
          { type: "nft", slug: "electricskull", name: "Electric Skull", price: 36, chance: 0.1, img: "https://fragment.com/file/gifts/electricskull/original.webp" },
      ]},
    { id: "minecraft", name: "Minecraft Case", price: 1.5, chest: "minecraft", bg: "linear-gradient(160deg,#1f3a14,#070a0f)",
      prizes: [
          { type: "ton", name: "0.5 GRAM", price: 0.5, chance: 50, img: null },
          { type: "ton", name: "1.5 GRAM", price: 1.5, chance: 38, img: null },
          { type: "ton", name: "6 GRAM", price: 6, chance: 8, img: null },
          { type: "nft", slug: "artisanbrick", name: "Artisan Brick", price: 86, chance: 0.7, img: "https://fragment.com/file/gifts/artisanbrick/original.webp" },
          { type: "nft", slug: "mightyarm", name: "Mighty Arm", price: 151, chance: 0.5, img: "https://fragment.com/file/gifts/mightyarm/original.webp" },
          { type: "nft", slug: "toybear", name: "Toy Bear", price: 37, chance: 0.2, img: "https://fragment.com/file/gifts/toybear/original.webp" },
          { type: "nft", slug: "rarebird", name: "Rare Bird", price: 31, chance: 0.1, img: "https://fragment.com/file/gifts/rarebird/original.webp" },
      ]},
    { id: "nether", name: "Nether Case", price: 5, chest: "nether", bg: "linear-gradient(160deg,#3a1414,#070a0f)",
      prizes: [
          { type: "ton", name: "1.5 GRAM", price: 1.5, chance: 54, img: null },
          { type: "ton", name: "5 GRAM", price: 5, chance: 37, img: null },
          { type: "ton", name: "25 GRAM", price: 25, chance: 7.5, img: null },
          { type: "nft", slug: "electricskull", name: "Electric Skull", price: 36, chance: 0.7, img: "https://fragment.com/file/gifts/electricskull/original.webp" },
          { type: "nft", slug: "voodoodoll", name: "Voodoo Doll", price: 44, chance: 0.5, img: "https://fragment.com/file/gifts/voodoodoll/original.webp" },
          { type: "nft", slug: "khabibspapakha", name: "Khabib's Papakha", price: 28, chance: 0.2, img: "https://fragment.com/file/gifts/khabibspapakha/original.webp" },
          { type: "nft", slug: "heroichelmet", name: "Heroic Helmet", price: 200, chance: 0.1, img: "https://fragment.com/file/gifts/heroichelmet/original.webp" },
      ]},
];

function mockApi(endpoint, payload, method) {
    const st = mockLoad();
    if (st.balance === undefined) { st.balance = 100; st.demo_balance = 1000; st.inventory = st.inventory || []; mockSave(st); }
    if (st.demo_balance === undefined) { st.demo_balance = 1000; mockSave(st); }
    if (!st.reisActive) st.reisActive = null;
    if (st.wager_needed === undefined) st.wager_needed = 0;
    if (st.ref_balance === undefined) st.ref_balance = 0;
    if (st.level === undefined) st.level = 2;
    if (st.total_wagered === undefined) st.total_wagered = 0;
    if (st.total_deposited === undefined) st.total_deposited = 0;
    if (st.refs_all === undefined) st.refs_all = 0;
    if (st.checks === undefined) st.checks = [];
    if (st.ladder === undefined) st.ladder = null;
    if (st.caseHistory === undefined) st.caseHistory = [];
    const fail = (error) => ({ error });
    const isDemo = !!payload?.is_demo;
    const getBal = () => isDemo ? st.demo_balance : st.balance;
    const setBal = (v) => { if (isDemo) st.demo_balance = v; else st.balance = v; };

    if (endpoint === '/api/balance') return Promise.resolve({
        balance: st.balance, demo_balance: st.demo_balance,
        deposit_bonus_pct: st.deposit_bonus_pct || 0,
        wager_needed: st.wager_needed || 0,
        ref_balance: st.ref_balance || 0,
        level: st.level || 1,
        is_admin: false,
        withdrawable: Math.max(0, st.balance - (st.wager_needed || 0)),
        restrictions: { withdraw_blocked: false, games_blocked: false, blocked_games: [] }
    });
    if (endpoint === '/api/deposit') { st.balance += Number(payload?.amount || 0); st.total_deposited += Number(payload?.amount || 0); mockSave(st); return Promise.resolve({ status: 'success', new_balance: st.balance }); }
    if (endpoint === '/api/withdraw') {
        const amt = Number(payload?.amount || 0);
        if (amt < 1) return Promise.resolve(fail("Минималка 1 GRAM"));
        if ((st.level || 1) < 2) return Promise.resolve(fail("Вывод средств доступен со 2 уровня"));
        if (st.balance < amt) return Promise.resolve(fail("Недостаточно средств"));
        st.balance -= amt; mockSave(st); return Promise.resolve({ status: 'success', new_balance: st.balance });
    }
    if (endpoint === '/api/ref/info') {
        return Promise.resolve({
            ref_balance: st.ref_balance || 0, wager_needed: st.wager_needed || 0,
            total_earned: st.ref_total || 0, ref_count: (st.referrals || []).length,
            can_claim: (st.ref_balance || 0) >= 3, min_claim: 3, referrals: st.referrals || []
        });
    }
    if (endpoint === '/api/ref/claim') {
        if ((st.ref_balance || 0) < 3) return Promise.resolve(fail("Минимум 3 GRAM"));
        const amt = st.ref_balance;
        st.balance += amt; st.wager_needed = (st.wager_needed || 0) + amt; st.ref_balance = 0;
        mockSave(st);
        return Promise.resolve({ status: 'success', amount: amt, new_balance: st.balance, message: `Зачислено ${amt} GRAM` });
    }
    if (endpoint === '/api/daily/info') {
        const today = new Date().toISOString().split('T')[0];
        const already = st.daily_claimed === today;
        const monthly = st.monthly_deposit || 0;
        return Promise.resolve({
            can_claim: !already && monthly >= 1.5, already_claimed: already, qualified: monthly >= 1.5,
            monthly_deposit: monthly, min_monthly_deposit: 1.5, amount: 0.05
        });
    }
    if (endpoint === '/api/daily/claim') {
        const today = new Date().toISOString().split('T')[0];
        if (st.daily_claimed === today) return Promise.resolve(fail("Бонус уже получен"));
        st.daily_claimed = today; st.balance += 0.05;
        mockSave(st);
        return Promise.resolve({ status: 'success', amount: 0.05, new_balance: st.balance });
    }
    if (endpoint === '/api/level/info') {
        const lvl = st.level || 1;
        const result = {
            level: lvl,
            total_wagered: st.total_wagered || 0, total_deposited: st.total_deposited || 0,
            balance: st.balance, refs_all: st.refs_all || 0,
            cost: 0.15, weekly_limit_used: 0,
            weekly_limit_max: lvl === 2 ? 5 : (lvl === 3 ? 15 : 0),
            can_pay: st.balance >= 0.15,
        };
        if (lvl === 1) {
            result.next_level = 2; result.req_deposit = 2; result.req_wagered = 5;
            result.can_upgrade = (st.total_deposited || 0) >= 2 && (st.total_wagered || 0) >= 5;
        } else if (lvl === 2) {
            result.next_level = 3; result.req_deposit = 10; result.req_wagered = 25; result.req_refs = 5;
            result.can_upgrade = (st.total_deposited || 0) >= 10 && (st.total_wagered || 0) >= 25 && (st.refs_all || 0) >= 5;
        } else { result.next_level = null; result.can_upgrade = false; }
        return Promise.resolve(result);
    }
    if (endpoint === '/api/level/upgrade') {
        const lvl = st.level || 1;
        if (lvl >= 3) return Promise.resolve(fail("Максимальный уровень"));
        if (st.balance < 0.15) return Promise.resolve(fail("Недостаточно средств"));
        st.balance -= 0.15; st.level = lvl + 1;
        mockSave(st);
        return Promise.resolve({ status: 'success', new_level: st.level });
    }
    if (endpoint === '/api/checks/create') {
        const amt = parseFloat(payload?.amount || 0);
        const act = parseInt(payload?.activations || 1);
        if (amt < 0.2) return Promise.resolve(fail("Минимум 0.2 GRAM"));
        if (amt > 10) return Promise.resolve(fail("Максимум 10 GRAM"));
        const total = amt * act;
        if (st.balance < total) return Promise.resolve(fail("Недостаточно средств"));
        st.balance -= total;
        const token = Math.random().toString(36).slice(2, 11);
        const id = Date.now();
        const expires = new Date(Date.now() + 24 * 3600 * 1000).toISOString();
        st.checks = st.checks || [];
        st.checks.unshift({
            id, token, creator_id: 'me',
            amount_per_activation: amt, total_activations: act,
            remaining_activations: act, total_amount: total,
            status: 'active', created_at: new Date().toISOString(),
            expires_at: expires, is_expired: false,
            link: `https://t.me/StarsPulserbot?start=check_${token}`
        });
        mockSave(st);
        return Promise.resolve({
            status: 'success', id, token, amount: amt, activations: act,
            total, link: `https://t.me/StarsPulserbot?start=check_${token}`
        });
    }
    if (endpoint === '/api/checks/list') return Promise.resolve({ checks: st.checks || [] });
    if (endpoint === '/api/checks/cancel') {
        const id = payload?.id;
        st.checks = st.checks || [];
        const ch = st.checks.find(c => c.id === id);
        if (!ch) return Promise.resolve(fail("Чек не найден"));
        if (ch.status !== 'active') return Promise.resolve(fail("Чек уже неактивен"));
        const refund = ch.remaining_activations * ch.amount_per_activation;
        ch.status = 'cancelled';
        st.balance += refund;
        mockSave(st);
        return Promise.resolve({ status: 'success', refunded: refund });
    }
    if (endpoint === '/api/checks/info') return Promise.resolve(fail("В MOCK_MODE недоступно"));
    if (endpoint === '/api/checks/activate') return Promise.resolve(fail("В MOCK_MODE недоступно"));
    if (endpoint === '/api/dice/play') {
        const mode = payload?.mode || 'v1';
        const bet = Number(payload?.bet || 0);
        if (getBal() < bet) return Promise.resolve(fail("Insufficient funds"));
        if (mode === 'v1') {
            const t = Number(payload?.threshold || 59.44);
            const chance = (100 - t) / 100;
            const mult = 0.94 / chance;
            setBal(getBal() - bet);
            if (!isDemo) st.total_wagered = (st.total_wagered || 0) + bet;
            const roll = Math.random() * 100;
            const is_win = roll > t;
            const payout = is_win ? Math.round(bet * mult * 100) / 100 : 0;
            setBal(getBal() + payout);
            mockSave(st);
            return Promise.resolve({
                status: 'success', mode: 'v1', roll: Math.round(roll * 100) / 100, threshold: t,
                is_win, multiplier: Math.round(mult * 100) / 100, payout, new_balance: getBal()
            });
        } else {
            const bt = payload?.bet_type || 'evenodd';
            const value = payload?.value;
            let mult = 1.88;
            if (bt === 'exact') mult = 5.6;
            const n = Math.floor(Math.random() * 6) + 1;
            let is_win = false;
            if (bt === 'evenodd') is_win = (value === 'even' ? n % 2 === 0 : n % 2 !== 0);
            else if (bt === 'half') is_win = (value === 'low' ? n <= 3 : n >= 4);
            else if (bt === 'exact') is_win = n === parseInt(value);
            setBal(getBal() - bet);
            if (!isDemo) st.total_wagered = (st.total_wagered || 0) + bet;
            const payout = is_win ? Math.round(bet * mult * 100) / 100 : 0;
            setBal(getBal() + payout);
            mockSave(st);
            return Promise.resolve({
                status: 'success', mode: 'v2', bet_type: bt, value: String(value),
                dice: n, is_win, multiplier: mult, payout, new_balance: getBal()
            });
        }
    }
    if (endpoint === '/api/dice/ladder/start') {
        const bet = Number(payload?.bet || 0);
        const choice = payload?.choice || 'even';
        if (getBal() < bet) return Promise.resolve(fail("Insufficient funds"));
        if (st.ladder) { setBal(getBal() + st.ladder.bet); st.ladder = null; }
        setBal(getBal() - bet);
        if (!isDemo) st.total_wagered = (st.total_wagered || 0) + bet;
        st.ladder = { bet, mult: 1.88, choice, safe_used: false, round: 0, is_demo: isDemo };
        mockSave(st);
        return Promise.resolve({ status: 'success', new_balance: getBal(), mult: 1.88, bet, choice });
    }
    if (endpoint === '/api/dice/ladder/step') {
        if (!st.ladder) return Promise.resolve(fail("Лестница не активна"));
        const n = Math.floor(Math.random() * 6) + 1;
        const is_even = n % 2 === 0;
        const is_win = st.ladder.choice === 'even' ? is_even : !is_even;
        if (is_win) {
            const current_payout = Math.round(st.ladder.bet * st.ladder.mult / 1.88 * 100) / 100;
            st.ladder.mult *= 1.88;
            st.ladder.round += 1;
            mockSave(st);
            return Promise.resolve({ status: 'win', dice: n, mult: st.ladder.mult, current_payout, round: st.ladder.round });
        }
        if (!st.ladder.safe_used && Math.random() < 0.01) {
            st.ladder.mult *= 1.88;
            st.ladder.safe_used = true;
            st.ladder.round += 1;
            mockSave(st);
            return Promise.resolve({ status: 'safe', dice: n, mult: st.ladder.mult, round: st.ladder.round });
        }
        const lost = st.ladder.bet;
        st.ladder = null;
        mockSave(st);
        return Promise.resolve({ status: 'lost', dice: n, lost, new_balance: getBal() });
    }
    if (endpoint === '/api/dice/ladder/cashout') {
        if (!st.ladder) return Promise.resolve(fail("Лестница не активна"));
        if (st.ladder.round < 1) return Promise.resolve(fail("Сначала сделайте хотя бы 1 бросок"));
        const payout = Math.round(st.ladder.bet * st.ladder.mult / 1.88 * 100) / 100;
        if (st.ladder.is_demo) st.demo_balance += payout; else st.balance += payout;
        st.ladder = null;
        mockSave(st);
        return Promise.resolve({ status: 'success', payout, new_balance: getBal() });
    }
    if (endpoint === '/api/mines/start') {
        const bet = Number(payload?.bet || 0);
        if (getBal() < bet) return Promise.resolve(fail("Insufficient funds"));
        setBal(getBal() - bet);
        if (!isDemo) st.total_wagered = (st.total_wagered || 0) + bet;
        mockSave(st);
        return Promise.resolve({ status: 'started', new_balance: getBal() });
    }
    if (endpoint === '/api/upgrade/play') {
        const bet = Number(payload?.bet || 0), chance = Number(payload?.chance || 50);
        if (getBal() < bet) return Promise.resolve(fail("Insufficient funds"));
        setBal(getBal() - bet);
        if (!isDemo) st.total_wagered = (st.total_wagered || 0) + bet;
        const win = Math.random() * 100 < chance;
        const mult = Math.round((98 / chance) * 100) / 100;
        const winAmt = win ? Math.round(bet * mult * 100) / 100 : 0;
        setBal(getBal() + winAmt);
        mockSave(st);
        return Promise.resolve({ status: 'success', is_win: win, win_amount: winAmt, new_balance: getBal() });
    }
    if (endpoint === '/api/reis/bet') {
        const cost = Number(payload?.cost ?? payload?.bet ?? 0);
        const base_bet = Number(payload?.base_bet ?? cost);
        if (getBal() < cost) return Promise.resolve(fail("Insufficient funds"));
        if (st.reisActive) return Promise.resolve(fail("У вас уже есть активный полёт"));
        setBal(getBal() - cost);
        if (!isDemo) st.total_wagered = (st.total_wagered || 0) + cost;
        st.reisActive = { cost, base_bet, is_demo: isDemo };
        mockSave(st);
        return Promise.resolve({ status: 'success', new_balance: getBal() });
    }
    if (endpoint === '/api/reis/play') {
        if (!st.reisActive) return Promise.resolve(fail("Сначала сделайте ставку"));
        const landed = !!payload?.landed;
        const mult = Math.max(0, Math.min(200, Number(payload?.collected_multiplier ?? 1)));
        const base_bet = st.reisActive.base_bet;
        const isD = st.reisActive.is_demo;
        const payout = landed ? Math.round(base_bet * mult * 100) / 100 : 0;
        if (landed && payout > 0) { if (isD) st.demo_balance += payout; else st.balance += payout; }
        st.reisActive = null;
        mockSave(st);
        return Promise.resolve({ status: 'success', is_win: payout > 0, multiplier: landed ? mult : 0, win_amount: payout, new_balance: isD ? st.demo_balance : st.balance });
    }
    if (endpoint === '/api/plinko/play') {
        const bet = Number(payload?.bet || 0), rows = Number(payload?.rows || 16), risk = payload?.risk || 'med';
        if (getBal() < bet) return Promise.resolve(fail("Insufficient funds"));
        setBal(getBal() - bet);
        if (!isDemo) st.total_wagered = (st.total_wagered || 0) + bet;
        const bits = Array.from({ length: rows }, () => Math.random() < 0.5 ? 1 : 0);
        const slot = bits.reduce((a, b) => a + b, 0);
        const table = _mockPlinkoTable(rows, risk);
        const mult = table[slot];
        const payout = Math.round(bet * mult * 100) / 100;
        setBal(getBal() + payout);
        mockSave(st);
        return Promise.resolve({ status: 'success', bits, slot, mult, payout, new_balance: getBal() });
    }
    if (endpoint === '/api/giftwheel/prices') {
        const FALLBACK = { bigyear:8, icecream:8, candycane:8, homemadecake:9, stellarrocket:9, lushbouquet:10, santahat:10, berrybox:12, hangingstar:13, crystalball:15, flyingbroom:15, lovepotion:17, trappedheart:19, skystilettos:21, cupidcharm:26, khabibspapakha:28, blingbinky:30, rarebird:31, electricskull:36, eternalrose:36, diamondring:37, toybear:37, genielamp:41, signetring:41, voodoodoll:44, nekohelmet:46, bondedring:46, swisswatch:66, gemsignet:73, minioscar:79, artisanbrick:86, westsidesign:129, lootbag:142, astralshard:148, mightyarm:151, heroichelmet:200, durovsglasses:230, preciouspeach:291, scaredcat:300, durovscap:471, resistancedog:801, heartlocket:1445, intelligencecup:3100, algorithmcup:3451, plushpepe:7001 };
        const NAMES = { bigyear:"Big Year", icecream:"Ice Cream", candycane:"Candy Cane", homemadecake:"Homemade Cake", stellarrocket:"Stellar Rocket", lushbouquet:"Lush Bouquet", santahat:"Santa Hat", berrybox:"Berry Box", hangingstar:"Hanging Star", crystalball:"Crystal Ball", flyingbroom:"Flying Broom", lovepotion:"Love Potion", trappedheart:"Trapped Heart", skystilettos:"Sky Stilettos", cupidcharm:"Cupid Charm", khabibspapakha:"Khabib’s Papakha", blingbinky:"Bling Binky", rarebird:"Rare Bird", electricskull:"Electric Skull", eternalrose:"Eternal Rose", diamondring:"Diamond Ring", toybear:"Toy Bear", genielamp:"Genie Lamp", signetring:"Signet Ring", voodoodoll:"Voodoo Doll", nekohelmet:"Neko Helmet", bondedring:"Bonded Ring", swisswatch:"Swiss Watch", gemsignet:"Gem Signet", minioscar:"Mini Oscar", artisanbrick:"Artisan Brick", westsidesign:"Westside Sign", lootbag:"Loot Bag", astralshard:"Astral Shard", mightyarm:"Mighty Arm", heroichelmet:"Heroic Helmet", durovsglasses:"Durov’s Glasses", preciouspeach:"Precious Peach", scaredcat:"Scared Cat", durovscap:"Durov’s Cap", resistancedog:"Resistance Dog", heartlocket:"Heart Locket", intelligencecup:"Intelligence Cup", algorithmcup:"Algorithm Cup", plushpepe:"Plush Pepe" };
        return Promise.resolve({ prices: Object.keys(FALLBACK).map(s => ({ slug: s, name: NAMES[s] || s, price: FALLBACK[s] })) });
    }
    if (endpoint === '/api/giftwheel/play') {
        const stake = Number(payload?.stake || 0), price = Number(payload?.price || 0);
        const chance = Math.max(0.005, Math.min(0.95, stake / price));
        if (getBal() < stake) return Promise.resolve(fail("Insufficient funds"));
        setBal(getBal() - stake);
        if (!isDemo) st.total_wagered = (st.total_wagered || 0) + stake;
        const u = new Uint32Array(1); crypto.getRandomValues(u);
        const angle = (u[0] / 4294967296) * 360;
        const w = chance * 360;
        const win = angle >= 180 - w / 2 && angle <= 180 + w / 2;
        let gift_id = null;
        if (win) {
            st.inventory = st.inventory || [];
            gift_id = Date.now() + Math.floor(Math.random() * 1000);
            st.inventory.push({ uid: gift_id, slug: payload?.slug, name: payload?.name, price, is_demo: isDemo });
        }
        mockSave(st);
        return Promise.resolve({ win, angle, chance, new_balance: getBal(), gift_id, gift: win ? { name: payload?.name, slug: payload?.slug, price } : null });
    }
    if (endpoint === '/api/giftwheel/inventory') return Promise.resolve({ inventory: st.inventory || [] });
    if (endpoint === '/api/giftwheel/sell') {
        const uids = payload?.uids || [];
        const inv = st.inventory || [];
        const sold = inv.filter(i => uids.includes(i.uid));
        const realTotal = sold.filter(i => !i.is_demo).reduce((s, i) => s + i.price * MOCK_SELL_RATE, 0);
        const demoTotal = sold.filter(i => i.is_demo).reduce((s, i) => s + i.price * MOCK_SELL_RATE, 0);
        st.inventory = inv.filter(i => !uids.includes(i.uid));
        st.balance += Math.round(realTotal * 100) / 100;
        st.demo_balance += Math.round(demoTotal * 100) / 100;
        mockSave(st);
        return Promise.resolve({ status: 'success', amount: Math.round((realTotal + demoTotal) * 100) / 100, amount_real: Math.round(realTotal * 100) / 100, amount_demo: Math.round(demoTotal * 100) / 100, new_balance: st.balance });
    }
    if (endpoint === '/api/promo/activate') {
        const code = String(payload?.code || '').toUpperCase();
        if (!code) return Promise.resolve(fail('Введите промокод'));
        st.promos = st.promos || {};
        st.promosActivated = st.promosActivated || [];
        const promo = st.promos[code];
        if (!promo) return Promise.resolve(fail('Промокод не найден'));
        if (st.promosActivated.includes(code)) return Promise.resolve(fail('Вы уже активировали этот промокод'));
        st.promosActivated.push(code);
        if (promo.type === 'balance') {
            st.balance += Number(promo.amount || 0);
            mockSave(st);
            return Promise.resolve({ status: 'success', type: 'balance', amount: promo.amount, new_balance: st.balance, message: `Зачислено ${promo.amount} GRAM` });
        } else {
            st.deposit_bonus_pct = (st.deposit_bonus_pct || 0) + Number(promo.bonus_pct || 0);
            mockSave(st);
            return Promise.resolve({ status: 'success', type: 'deposit_bonus', bonus_pct: promo.bonus_pct, message: `Бонус +${promo.bonus_pct}% на следующий депозит активирован` });
        }
    }
    if (endpoint === '/api/tasks/list') {
        const tasks = st.tasks || [];
        const done = st.tasksDone || [];
        return Promise.resolve({ tasks: tasks.map(t => ({ ...t, completed: done.includes(t.id), clicked: true, can_claim: true })) });
    }
    if (endpoint === '/api/tasks/click') return Promise.resolve({ status: 'ok' });
    if (endpoint === '/api/tasks/claim') {
        const id = Number(payload?.task_id || 0);
        st.tasks = st.tasks || []; st.tasksDone = st.tasksDone || [];
        const task = st.tasks.find(t => t.id === id);
        if (!task) return Promise.resolve(fail('Задание не найдено'));
        if (st.tasksDone.includes(id)) return Promise.resolve(fail('Вы уже получили награду за это задание'));
        st.tasksDone.push(id);
        st.balance += Number(task.reward || 0);
        mockSave(st);
        return Promise.resolve({ status: 'success', reward: task.reward, new_balance: st.balance });
    }

    // ===== CASES (MOCK) =====
    if (endpoint === '/api/cases/list') {
        return Promise.resolve({ cases: MOCK_CASES });
    }
    if (endpoint === '/api/cases/open') {
        const cid = payload?.case_id;
        const c = MOCK_CASES.find(x => x.id === cid);
        if (!c) return Promise.resolve(fail('Кейс не найден'));
        if (st.balance < (c.price || 0)) return Promise.resolve(fail('Недостаточно средств'));
        if (c.price > 0) st.balance = Math.round((st.balance - c.price) * 100) / 100;
        // нормализуем шансы
        const total = c.prizes.reduce((s, p) => s + (p.chance || 0), 0) || 100;
        let r = Math.random() * total, acc = 0, chosen = c.prizes[c.prizes.length - 1];
        for (const p of c.prizes) { acc += (p.chance || 0); if (r < acc) { chosen = p; break; } }
        let gift_id = null;
        if (chosen.type === 'nft') {
            st.inventory = st.inventory || [];
            gift_id = Date.now() + Math.floor(Math.random() * 1000);
            st.inventory.push({ uid: gift_id, slug: chosen.slug, name: chosen.name, price: chosen.price, is_demo: false });
        } else {
            st.balance = Math.round((st.balance + chosen.price) * 100) / 100;
        }
        st.caseHistory = st.caseHistory || [];
        st.caseHistory.unshift({
            case_id: c.id, case_name: c.name,
            prize_name: chosen.name, prize_price: chosen.price,
            prize_type: chosen.type, gift_slug: chosen.slug || null,
            created_at: new Date().toISOString(),
        });
        if (st.caseHistory.length > 100) st.caseHistory.length = 100;
        mockSave(st);
        return Promise.resolve({
            status: 'success', prize: chosen, gift_id,
            new_balance: st.balance,
        });
    }
    if (endpoint === '/api/cases/history') {
        return Promise.resolve({ history: st.caseHistory || [] });
    }

    return Promise.resolve({ error: 'MOCK: unknown endpoint ' + endpoint });
}

/* ===== USER STATE ===== */
export let userName = "Игрок";
export let userHandle = "@username";
export let userId = "83408";
let botUsername = "StarsPulserbot";

if (tg && tg.initDataUnsafe && tg.initDataUnsafe.user) {
    userName = tg.initDataUnsafe.user.first_name || "Игрок";
    userHandle = tg.initDataUnsafe.user.username ? "@" + tg.initDataUnsafe.user.username : "ID: " + tg.initDataUnsafe.user.id;
    userId = String(tg.initDataUnsafe.user.id || "83408");
}

function setText(id, val) { const el = document.getElementById(id); if (el) el.innerText = val; }
setText('username', userName);
setText('profile-name', userName);
setText('profile-username', userHandle);

export let initials = userName.substring(0, 2).toUpperCase();
setText('avatar-initials', initials);
setText('profile-avatar-large', initials);

let refLink = `https://t.me/${botUsername}?start=ref_${userId}`;
const refInput = document.getElementById('refLinkInput');
if (refInput) refInput.value = refLink;

export let isDemoMode = localStorage.getItem(`gram_is_demo_${userId}`) === 'true';
export let realScore = 0.0;
export let demoScore = 1000.0;
export let score = isDemoMode ? demoScore : realScore;
export let refEarned = 0.0;
export let cashbackAmount = 1.00;

const balanceEl = document.getElementById('balance');
const profileBalanceEl = document.getElementById('profile-balance');

let restrictionsCache = { withdraw_blocked: false, games_blocked: false, blocked_games: [] };

export async function syncBalance() {
    let data = await apiCall('/api/balance', null, 'GET');
    if (data && !data.error) {
        realScore = parseFloat(data.balance);
        demoScore = parseFloat(data.demo_balance);
        score = isDemoMode ? demoScore : realScore;
        updateBalanceUI();
        updateLevelBadge(data.level || 1);
        if (data.restrictions) restrictionsCache = data.restrictions;
    } else {
        console.error("Ошибка загрузки баланса:", data?.error);
    }
}

function updateLevelBadge(level) {
    const badge = document.getElementById('level-badge');
    if (!badge) return;
    badge.innerText = `L${level}`;
    badge.style.background = level >= 3
        ? 'linear-gradient(135deg,#fbbf24,#f59e0b)'
        : level === 2
            ? 'linear-gradient(135deg,#7B61FF,#5B47D6)'
            : 'linear-gradient(135deg,#3b82f6,#2563eb)';
}

export function showToast(text, isSuccess = false) {
    let container = document.getElementById('toast-container');
    if (!container) return;
    let toast = document.createElement('div');
    toast.className = `toast-msg ${isSuccess ? 'success' : ''}`;
    toast.innerText = text;
    container.appendChild(toast);
    setTimeout(() => { toast.classList.add('show'); }, 10);
    setTimeout(() => { toast.classList.remove('show'); setTimeout(() => { toast.remove(); }, 300); }, 3000);
}

export function updateBalance(newScore) {
    if (newScore !== undefined) score = newScore;
    score = parseFloat(score.toFixed(2));
    if (isDemoMode) demoScore = score; else realScore = score;
    updateBalanceUI();
}

function updateBalanceUI() {
    if (balanceEl) {
        balanceEl.innerText = score.toFixed(2);
        let currencyLabel = balanceEl.nextSibling;
        if (currencyLabel) currencyLabel.nodeValue = isDemoMode ? " DEMO" : " GRAM";
    }
    if (profileBalanceEl) profileBalanceEl.innerText = score.toFixed(2);
    let cbBal = document.getElementById('cashbackBalance');
    let cbBtn = document.getElementById('cashbackBtnVal');
    if (cbBal) cbBal.innerText = cashbackAmount.toFixed(2) + (isDemoMode ? " DEMO" : " GRAM");
    if (cbBtn) cbBtn.innerText = cashbackAmount.toFixed(2);
    updateDemoUIState();
}

export function setScore(val) { score = val; updateBalance(); }
export function addScore(val) { score += val; updateBalance(); }
export function subScore(val) { score -= val; updateBalance(); }
export function addCashback(val) { cashbackAmount += val; updateBalance(); }

function updateDemoUIState() {
    let demoBtn = document.getElementById('demoModeToggleBtn');
    if (demoBtn) {
        demoBtn.innerText = isDemoMode ? "Выключить Демо-режим" : "Включить Демо-режим (Тест 1000)";
        demoBtn.style.background = isDemoMode ? "linear-gradient(135deg, #ef4444, #dc2626)" : "linear-gradient(135deg, #3b82f6, #1d4ed8)";
    }
}

window.toggleDemoMode = function() {
    isDemoMode = !isDemoMode;
    localStorage.setItem(`gram_is_demo_${userId}`, isDemoMode);
    score = isDemoMode ? demoScore : realScore;
    if (tg && tg.HapticFeedback) tg.HapticFeedback.notificationOccurred('warning');
    updateBalanceUI();
    showToast(isDemoMode ? "Включен ДЕМО-режим!" : "Включен РЕАЛЬНЫЙ режим (GRAM).", isDemoMode);
};

window.openScreen = function(screenName) {
    document.querySelectorAll('.screen').forEach(el => el.classList.remove('active'));
    let target = document.getElementById('screen-' + screenName);
    if (target) target.classList.add('active');
    if (screenName === 'iceUpgrade') import('./iceUpgrade.js').then(m => { if (m.drawUpgradeFrame) m.drawUpgradeFrame(); }).catch(e => console.log(e));
    if (screenName === 'reis') import('./reis.js').then(m => { if (m.resetReisVisuals) m.resetReisVisuals(); }).catch(e => console.log(e));
    if (screenName === 'upgrade') import('./upgrade.js').then(m => { if (m.resetUpgradeVisuals) m.resetUpgradeVisuals(); }).catch(e => console.log(e));
    if (screenName === 'plinko') import('./plinko.js').then(m => { if (m.resetPlinkoVisuals) m.resetPlinkoVisuals(); }).catch(e => console.log(e));
    if (screenName === 'crash') import('./vescape.js?v=2').then(m => { if (m.resetVescapeVisuals) m.resetVescapeVisuals(); }).catch(e => console.log(e));
    if (screenName === 'dice') import('./dice.js?v=2').then(m => { if (m.resetDiceVisuals) m.resetDiceVisuals(); }).catch(e => console.log(e));
    if (screenName === 'cases') import('./cases.js').then(m => { if (m.renderCasesScreen) m.renderCasesScreen(); }).catch(e => console.log(e));
    if (screenName === 'tasks') import('./promoTasks.js').then(m => { if (m.renderTasksScreen) m.renderTasksScreen(); }).catch(e => console.log(e));
    if (screenName === 'profile') {
        switchProfileTab('main', document.querySelector('.profile-tab-btn[data-tab="main"]'));
    }
    if (screenName === 'inventory') import('./inventory.js').then(m => { if (m.renderInventoryScreen) m.renderInventoryScreen(); }).catch(e => console.log(e));
};

window.openGame = function(gameName) {
    if (restrictionsCache) {
        if (restrictionsCache.games_blocked || (restrictionsCache.blocked_games || []).includes(gameName)) {
            showToast('Игра временно недоступна', false);
            return;
        }
    }
    window.openScreen(gameName);
    if (gameName === 'iceUpgrade') import('./iceUpgrade.js').then(m => { if (m.drawUpgradeFrame) m.drawUpgradeFrame(); }).catch(e => console.log(e));
    else if (gameName === 'escape') import('./escape.js').then(m => { if (m.resetEscapeVisuals) m.resetEscapeVisuals(); }).catch(e => console.log(e));
    else if (gameName === 'mines') import('./mines.js').then(m => { if (m.initGrid) m.initGrid(); }).catch(e => console.log(e));
    else if (gameName === 'reis') import('./reis.js').then(m => { if (m.resetReisVisuals) m.resetReisVisuals(); }).catch(e => console.log(e));
    else if (gameName === 'upgrade') import('./upgrade.js').then(m => { if (m.resetUpgradeVisuals) m.resetUpgradeVisuals(); }).catch(e => console.log(e));
    else if (gameName === 'plinko') import('./plinko.js').then(m => { if (m.resetPlinkoVisuals) m.resetPlinkoVisuals(); }).catch(e => console.log(e));
    else if (gameName === 'crash') import('./vescape.js?v=2').then(m => { if (m.resetVescapeVisuals) m.resetVescapeVisuals(); }).catch(e => console.log(e));
    else if (gameName === 'dice') import('./dice.js?v=2').then(m => { if (m.resetDiceVisuals) m.resetDiceVisuals(); }).catch(e => console.log(e));
    else if (gameName === 'cases') import('./cases.js').then(m => { if (m.renderCasesScreen) m.renderCasesScreen(); }).catch(e => console.log(e));
};

window.switchNav = function(screenName, btnElement) {
    window.openScreen(screenName);
    document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));
    if (btnElement) btnElement.classList.add('active');
};

window.switchProfileTab = function(tabName, btn) {
    document.querySelectorAll('.profile-tab-btn').forEach(b => b.classList.remove('active'));
    if (btn) btn.classList.add('active');
    document.querySelectorAll('.profile-tab-content').forEach(el => el.classList.remove('active'));
    const target = document.getElementById('profile-tab-' + tabName);
    if (target) target.classList.add('active');

    if (tabName === 'main') {
        import('./level.js').then(m => { if (m.renderLevelCard) m.renderLevelCard(); }).catch(e => console.log(e));
        import('./promoTasks.js').then(m => { if (m.updatePromoInfo) m.updatePromoInfo(); }).catch(e => console.log(e));
        import('./rewards.js').then(m => { if (m.renderDailyCard) m.renderDailyCard(); }).catch(e => console.log(e));
    } else if (tabName === 'checks') {
        import('./checks.js?v=2').then(m => { if (m.renderChecksTab) m.renderChecksTab(); }).catch(e => console.log(e));
    } else if (tabName === 'refs') {
        import('./rewards.js').then(m => { if (m.renderRefCard) m.renderRefCard(); }).catch(e => console.log(e));
    }
};

window.shareRefLink = function() {
    let text = encodeURIComponent("Присоединяйся к Arcade Hub, играй в мини-игры и зарабатывай GRAM!");
    let shareUrl = `https://t.me/share/url?url=${encodeURIComponent(refLink)}&text=${text}`;
    if (tg && tg.openTelegramLink) tg.openTelegramLink(shareUrl);
    else { navigator.clipboard.writeText(refLink); showToast("Ссылка скопирована в буфер обмена!", true); }
};

window.claimRefRewards = function() { window.claimRefRewardsNew ? window.claimRefRewardsNew() : null; };

window.claimCashback = function() {
    if (cashbackAmount <= 0) { showToast("У вас нет доступного кешбека!", false); return; }
    addScore(cashbackAmount); cashbackAmount = 0.0;
    showToast("Кешбек успешно получен!", true);
    if (tg && tg.HapticFeedback) tg.HapticFeedback.notificationOccurred('success');
};

let soundEnabled = true;
window.toggleSound = function(checkbox) { soundEnabled = checkbox.checked; };

/* ===== RULES ===== */
const RULES_DATA = {
    iceUpgrade: { title: 'ICE UPGRADE', sub: 'Крути шайбу и умножай GRAM', rules: [
        'Выберите шанс победы (30% — 75%)', 'Множитель = 98 / шанс',
        'Крутите шайбу — результат случаен', 'При победе получаете: ставка × множитель'
    ]},
    escape: { title: 'ESCAPE', sub: 'Побег из кольца', rules: [
        'Шарик летает внутри кольца и отскакивает от стенок', 'Каждый отскок даёт +0.10x к множителю',
        'Найдите разрыв в кольце — вылетите наружу', 'Упали в зелёную зону — победа, в красную — проигрыш'
    ]},
    mines: { title: 'МИНЫ', sub: 'Найди кристаллы', rules: [
        'Выберите ставку и число мин', 'Открывайте клетки — безопасные растят множитель',
        'Попали в мину — потеряли ставку', 'Заберите выигрыш в любой момент'
    ]},
    reis: { title: 'РЕЙС', sub: 'Взлетай и умножай', rules: [
        'Самолёт летит — множитель растёт', 'Заберите выигрыш до падения',
        'Чем дольше летите — тем больше выигрыш', 'Посадка на воду — страховка при падении'
    ]},
    upgrade: { title: 'АПГРЕЙД', sub: 'Крути колесо и забирай подарки', rules: [
        'Выберите подарок из списка', 'Шанс победы = ставка / цена подарка',
        'Колесо крутится — совпал сектор = подарок ваш', 'Подарки продаются в инвентаре за 90% цены'
    ]},
    plinko: { title: 'ПЛИНКО', sub: 'Шарики и множители', rules: [
        'Выберите ряды (8 — 16) и риск', 'Шарик падает по случайной траектории',
        'Множитель зависит от позиции приземления', 'Высокий риск = больше множители, меньше шанс'
    ]},
    crash: { title: 'CRASH · V.ESCAPE', sub: 'Убеги от дрона', rules: [
        'Делайте ставку и нажимайте «Сбежать»',
        'Множитель растёт со временем',
        'Нажмите «Забрать» до того, как дрон вас догонит (или вы врежетесь в препятствие)',
        'Авто-вывод: сработает при достижении указанного множителя',
        'Максимум — x1000'
    ]},
    dice: { title: 'DICE', sub: 'Dice V.1 и Dice V.2 (кубик)', rules: [
        'V.1: выбирай порог — победа если выпавшее число больше порога',
        'Множитель V.1 = 0.94 / шанс. Шанс = (100 - порог) / 100',
        'V.2: чёт/нечет, половина (1-3 / 4-6) или конкретное число',
        'V.2 Ladder: победа × 1.88, можно забрать в любой момент или идти дальше',
        'При проигрыше в Ladder есть 1% шанс «сейфа» (один раз за каскад)',
        'Сейф: сохраняет игру и даёт следующий множитель'
    ]},
    cases: { title: 'CASES', sub: 'Открывай кейсы — забирай NFT и GRAM', rules: [
        'Выбери кейс и нажми «Открыть»',
        'Стоимость списывается с баланса GRAM',
        'Из кейса выпадает случайный приз (шансы указаны в модалке)',
        'NFT-призы попадают в инвентарь, GRAM-призы зачисляются на баланс',
        'История открытий — под сеткой кейсов'
    ]},
};

window.openRules = function(gameId) {
    const modal = document.getElementById('rulesModal');
    if (!modal) return;
    const data = RULES_DATA[gameId] || { title: 'Правила', sub: '', rules: ['Правила для этой игры пока не добавлены'] };
    const title = document.getElementById('rulesTitle');
    const sub = document.getElementById('rulesSub');
    const list = document.getElementById('rulesList');
    if (title) title.textContent = data.title;
    if (sub) sub.textContent = data.sub;
    if (list) {
        list.innerHTML = data.rules.map((rule, i) =>
            `<li><span class="dot">${i + 1}</span><span>${rule}</span></li>`
        ).join('');
    }
    modal.style.display = 'flex';
};

window.closeRules = function() {
    const modal = document.getElementById('rulesModal');
    if (modal) modal.style.display = 'none';
};

(function loadTgAvatar() {
    try {
        const tgUser = tg && tg.initDataUnsafe && tg.initDataUnsafe.user;
        if (!tgUser || !tgUser.photo_url) return;
        const url = tgUser.photo_url;
        const apply = () => {
            const profileAv = document.getElementById('profile-avatar-large');
            if (profileAv) {
                profileAv.style.backgroundImage = `url(${url})`;
                profileAv.style.backgroundSize = 'cover';
                profileAv.style.backgroundPosition = 'center';
                profileAv.innerText = '';
            }
            const smallAv = document.getElementById('avatar-initials');
            if (smallAv) {
                smallAv.style.backgroundImage = `url(${url})`;
                smallAv.style.backgroundSize = 'cover';
                smallAv.style.backgroundPosition = 'center';
                smallAv.innerText = '';
            }
        };
        const img = new Image();
        img.onload = apply;
        img.onerror = () => {};
        img.src = url;
    } catch (e) {}
})();

window.openWithdrawModal = async function() {
    const modal = document.getElementById('withdrawModal');
    if (!modal) return;
    const data = await apiCall('/api/balance', null, 'GET');
    if (data && !data.error) {
        const totalEl = document.getElementById('withdrawTotalBalance');
        const wagerEl = document.getElementById('withdrawWager');
        const wagerLine = document.getElementById('withdrawWagerLine');
        const availEl = document.getElementById('withdrawAvailable');
        if (totalEl) totalEl.innerText = parseFloat(data.balance || 0).toFixed(2);
        const w = parseFloat(data.wager_needed || 0);
        if (wagerEl && wagerLine) {
            if (w > 0) { wagerEl.innerText = w.toFixed(2); wagerLine.style.display = 'block'; }
            else { wagerLine.style.display = 'none'; }
        }
        if (availEl) availEl.innerText = Math.max(0, parseFloat(data.withdrawable || data.balance || 0)).toFixed(2);
        const levelLock = document.getElementById('withdrawLevelLock');
        if (levelLock) levelLock.style.display = (data.level || 1) < 2 ? 'block' : 'none';
        const banLock = document.getElementById('withdrawBanLock');
        if (banLock) {
            const blocked = data.restrictions && data.restrictions.withdraw_blocked;
            banLock.style.display = blocked ? 'block' : 'none';
        }
    }
    modal.style.display = 'flex';
};

window.closeWithdrawModal = function() {
    const modal = document.getElementById('withdrawModal');
    if (modal) modal.style.display = 'none';
};

window.submitWithdraw = async function() {
    const amountInput = document.getElementById('withdrawAmountInput');
    const walletInput = document.getElementById('withdrawWalletInput');
    const amount = parseFloat(amountInput?.value || 0);
    const wallet = (walletInput?.value || '').trim();
    if (isNaN(amount) || amount < 1) { showToast('Минималка 1 GRAM', false); return; }
    if (!wallet) { showToast('Введите адрес кошелька', false); return; }
    const data = await apiCall('/api/withdraw', { amount, wallet });
    if (data && data.error) { showToast(data.error, false); return; }
    showToast('Заявка на вывод создана!', true);
    window.closeWithdrawModal();
    await syncBalance();
};

(function checkUrlParam() {
    try {
        const params = new URLSearchParams(window.location.search);
        const token = params.get('check');
        if (token) {
            window.history.replaceState({}, document.title, window.location.pathname);
            setTimeout(() => {
                import('./checks.js?v=2').then(m => {
                    if (m.showActivationModal) m.showActivationModal(token);
                }).catch(e => console.log('checks.js load error:', e));
            }, 500);
        }
    } catch (e) { console.log('URL param error:', e); }
})();

try { updateBalanceUI(); syncBalance(); } catch (e) { console.error("core.js init error:", e); }

/* ===== UNIVERSAL RESULT MODAL ===== */
let _resRaysRaf = null;

function _drawResultRays(canvas, win) {
    const ctx = canvas.getContext('2d');
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = canvas.clientWidth, h = canvas.clientHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    let t = 0;
    const draw = () => {
        ctx.clearRect(0, 0, w, h);
        const cx = w / 2, cy = h * 0.42;
        const R = Math.max(w, h) * 1.1;
        const n = 24;
        for (let i = 0; i < n; i++) {
            const a0 = (i / n) * Math.PI * 2 + t;
            const a1 = a0 + (Math.PI * 2 / n) * 0.5;
            ctx.beginPath();
            ctx.moveTo(cx, cy);
            ctx.lineTo(cx + Math.cos(a0) * R, cy + Math.sin(a0) * R);
            ctx.lineTo(cx + Math.cos(a1) * R, cy + Math.sin(a1) * R);
            ctx.closePath();
            const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
            if (win) { g.addColorStop(0, 'rgba(255,190,60,.22)'); g.addColorStop(1, 'rgba(255,190,60,0)'); }
            else { g.addColorStop(0, 'rgba(255,60,70,.18)'); g.addColorStop(1, 'rgba(255,60,70,0)'); }
            ctx.fillStyle = g; ctx.fill();
        }
        t += 0.0035;
        _resRaysRaf = requestAnimationFrame(draw);
    };
    if (_resRaysRaf) cancelAnimationFrame(_resRaysRaf);
    draw();
}

function _fmtResNum(n) { return (Math.round((+n) * 100) / 100).toFixed(2).replace('.', ','); }

function _resGiftHtml(gift) {
    if (!gift) return `<div style="font-size:110px;line-height:1;">💎</div>`;
    if (gift.img) return `<img src="${gift.img}" style="width:100%;height:100%;object-fit:contain;" alt="" onerror="this.onerror=null;this.parentNode.innerHTML='<div style=&quot;font-size:120px;line-height:1;&quot;>${gift.emoji || '🎁'}</div>'">`;
    if (gift.emoji) return `<div style="font-size:110px;line-height:1;">${gift.emoji}</div>`;
    return `<div style="font-size:110px;line-height:1;">🎁</div>`;
}

export function showResult(opts) {
    const modal = document.getElementById('resultModal');
    if (!modal) return;
    const card = document.getElementById('resultCard');
    const rays = document.getElementById('resultRays');
    const img = document.getElementById('resultImg');
    const multEl = document.getElementById('resultMult');
    const title = document.getElementById('resultTitle');
    const name = document.getElementById('resultName');
    const amount = document.getElementById('resultAmount');
    const sub = document.getElementById('resultSub');
    const betEl = document.getElementById('resultBet');
    const xEl = document.getElementById('resultX');
    const payEl = document.getElementById('resultPayout');
    const btn1 = document.getElementById('resultBtn1');
    const btn2 = document.getElementById('resultBtn2');

    const win = !!opts.win;
    const bet = +opts.bet || 0;
    const mult = +opts.mult || 0;
    const payout = +opts.payout || 0;

    if (win) {
        card.style.background = '#14110d';
        img.innerHTML = _resGiftHtml(opts.gift) || (opts.emoji ? `<div style="font-size:120px;line-height:1;">${opts.emoji}</div>` : `<div style="font-size:120px;line-height:1;">🏆</div>`);
        multEl.style.display = '';
        multEl.textContent = 'x' + (mult || (bet ? payout / bet : 0)).toFixed(2);
        multEl.style.background = 'linear-gradient(180deg,#ffd76a,#f5a623)';
        multEl.style.color = '#2a1800';
        title.textContent = opts.title || 'Крупный выигрыш!';
        title.style.color = '#ffb347';
        name.textContent = opts.name || '';
        amount.textContent = '+' + _fmtResNum(payout);
        amount.style.color = '#3ee08f';
        sub.textContent = opts.sub || '';
        betEl.textContent = _fmtResNum(bet);
        xEl.textContent = (mult || (bet ? payout / bet : 0)).toFixed(2) + 'x';
        payEl.textContent = _fmtResNum(payout);
        payEl.style.color = '#3ee08f';
        btn1.textContent = opts.btn1 || 'Забрать';
        btn2.style.display = opts.btn2 === null ? 'none' : '';
        btn2.textContent = opts.btn2 || 'В инвентарь';
        _drawResultRays(rays, true);
    } else {
        card.style.background = '#120d0d';
        img.innerHTML = opts.emoji ? `<div style="font-size:120px;line-height:1;filter:drop-shadow(0 10px 24px rgba(255,60,60,.5));">${opts.emoji}</div>` : `<div style="font-size:120px;line-height:1;filter:drop-shadow(0 10px 24px rgba(255,60,60,.5));">💥</div>`;
        multEl.style.display = '';
        multEl.textContent = 'x0.00';
        multEl.style.background = 'linear-gradient(180deg,#ff6b6b,#e63946)';
        multEl.style.color = '#fff';
        title.textContent = opts.title || 'Проигрыш';
        title.style.color = '#ff5a6a';
        name.textContent = opts.name || '';
        amount.textContent = '−' + _fmtResNum(bet);
        amount.style.color = '#ff5a6a';
        sub.textContent = opts.sub || '';
        betEl.textContent = _fmtResNum(bet);
        xEl.textContent = '0.00x';
        payEl.textContent = '0.00';
        payEl.style.color = '#ff5a6a';
        btn1.textContent = opts.btn1 || 'Продолжить';
        btn2.style.display = 'none';
        _drawResultRays(rays, false);
    }

    modal.style.display = 'flex';
    if (window.Telegram && Telegram.WebApp && Telegram.WebApp.HapticFeedback) {
        Telegram.WebApp.HapticFeedback.notificationOccurred(win ? 'success' : 'error');
    }

    const close = () => {
        modal.style.display = 'none';
        if (_resRaysRaf) { cancelAnimationFrame(_resRaysRaf); _resRaysRaf = null; }
    };
    btn1.onclick = () => { if (opts.onBtn1) opts.onBtn1(); close(); };
    btn2.onclick = () => { if (opts.onBtn2) opts.onBtn2(); close(); };
    modal.onclick = (e) => { if (e.target === modal) close(); };
}

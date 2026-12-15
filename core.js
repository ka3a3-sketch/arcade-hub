// --- START OF FILE core.js ---

export let tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
if (tg) { try { tg.expand(); } catch (e) {} }

export const API_BASE_URL = "https://arcade-hub-api-o1jd.onrender.com";

// ===== MOCK-РЕЖИМ (двойной клик по index.html, без Telegram/сервера) =====
export const MOCK_MODE = !(tg && tg.initData);
const LS_KEY = 'arcade_mock_state';
function mockLoad() { try { return JSON.parse(localStorage.getItem(LS_KEY)) || {}; } catch (e) { return {}; } }
function mockSave(st) { try { localStorage.setItem(LS_KEY, JSON.stringify(st)); } catch (e) {} }

// ===== РАННИЕ ГЛОБАЛЫ =====
window.openScreen = window.openScreen || function(screenName) {
    document.querySelectorAll('.screen').forEach(el => el.classList.remove('active'));
    let target = document.getElementById('screen-' + screenName);
    if (target) target.classList.add('active');
};
window.openGame = window.openGame || function(gameName) {
    window.openScreen(gameName);
    const mods = { iceUpgrade: './iceUpgrade.js', escape: './escape.js', mines: './mines.js', reis: './reis.js', upgrade: './upgrade.js', arena: './arena.js' };
    const fns = { iceUpgrade: 'drawUpgradeFrame', escape: 'resetEscapeVisuals', mines: 'initGrid', reis: 'resetReisVisuals', upgrade: 'resetUpgradeVisuals', arena: 'initArenaOnOpen' };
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

// ===== MOCK API с поддержкой demo_balance =====
function mockApi(endpoint, payload, method) {
    const st = mockLoad();
    if (st.balance === undefined) { st.balance = 100; st.demo_balance = 1000; st.inventory = st.inventory || []; mockSave(st); }
    if (st.demo_balance === undefined) { st.demo_balance = 1000; mockSave(st); }
    const fail = (error) => ({ error });
    const isDemo = !!payload?.is_demo;
    const getBal = () => isDemo ? st.demo_balance : st.balance;
    const setBal = (v) => { if (isDemo) st.demo_balance = v; else st.balance = v; };

    if (endpoint === '/api/balance') return Promise.resolve({ balance: st.balance, demo_balance: st.demo_balance });
    if (endpoint === '/api/deposit') { st.balance += Number(payload?.amount || 0); mockSave(st); return Promise.resolve({ status: 'success', new_balance: st.balance }); }
    if (endpoint === '/api/withdraw') {
        const amt = Number(payload?.amount || 0);
        if (amt < 100) return Promise.resolve(fail("Минималка 100 GRAM"));
        if (amt > st.balance) return Promise.resolve(fail("Недостаточно средств"));
        st.balance -= amt; mockSave(st); return Promise.resolve({ status: 'success', new_balance: st.balance });
    }
    if (endpoint === '/api/mines/start') {
        const bet = Number(payload?.bet || 0);
        if (getBal() < bet) return Promise.resolve(fail("Insufficient funds"));
        setBal(getBal() - bet); mockSave(st);
        return Promise.resolve({ status: 'started', new_balance: getBal() });
    }
    if (endpoint === '/api/reis/bet') {
        const bet = Number(payload?.bet || 0);
        if (getBal() < bet) return Promise.resolve(fail("Insufficient funds"));
        setBal(getBal() - bet);
        mockSave(st);
        return Promise.resolve({ status: 'success', new_balance: getBal() });
    }
    if (endpoint === '/api/reis/play') {
        const bet = Number(payload?.bet || 0);
        const landed = !!payload?.landed;
        const collectedMult = Math.max(0, Math.min(200, Number(payload?.collected_multiplier ?? 1)));
        const payout = landed ? Math.round(bet * collectedMult * 100) / 100 : 0;
        if (landed && payout > 0) setBal(getBal() + payout);
        mockSave(st);
        return Promise.resolve({
            status: 'success',
            is_win: payout > 0,
            multiplier: landed ? collectedMult : 0,
            win_amount: payout,
            new_balance: getBal()
        });
    }
    if (endpoint === '/api/giftwheel/prices') {
        const FALLBACK = {
            bigyear:5, icecream:5, candycane:5, homemadecake:6, stellarrocket:6, lushbouquet:7, santahat:7, berrybox:10,
            hangingstar:11, crystalball:14, flyingbroom:14, lovepotion:16, trappedheart:18, skystilettos:20, cupidcharm:25,
            khabibspapakha:27, blingbinky:29, rarebird:30, electricskull:35, eternalrose:35, diamondring:36, toybear:36,
            genielamp:40, signetring:40, voodoodoll:43, nekohelmet:45, bondedring:45, swisswatch:65, gemsignet:72,
            minioscar:78, artisanbrick:85, westsidesign:128, lootbag:141, astralshard:147, mightyarm:150, heroichelmet:199,
            durovsglasses:229, preciouspeach:290, scaredcat:299, durovscap:470, resistancedog:800, heartlocket:1444,
            intelligencecup:3099, algorithmcup:3450, plushpepe:7000
        };
        return Promise.resolve({ prices: Object.keys(FALLBACK).map(s => ({ slug: s, name: s, price: FALLBACK[s] })) });
    }
    if (endpoint === '/api/giftwheel/play') {
        const stake = Number(payload?.stake || 0), price = Number(payload?.price || 0);
        const chance = Math.max(0.005, Math.min(0.95, stake / price));
        if (getBal() < stake) return Promise.resolve(fail("Insufficient funds"));
        setBal(getBal() - stake);
        const u = new Uint32Array(1); crypto.getRandomValues(u);
        const angle = (u[0] / 4294967296) * 360;
        const w = chance * 360;
        const win = angle >= 180 - w / 2 && angle <= 180 + w / 2;
        let gift_id = null;
        if (win) {
            st.inventory = st.inventory || [];
            gift_id = Date.now() + Math.floor(Math.random() * 1000);
            st.inventory.push({ uid: gift_id, slug: payload?.slug, name: payload?.name, price });
        }
        mockSave(st);
        return Promise.resolve({ win, angle, chance, new_balance: getBal(), gift_id, gift: win ? { name: payload?.name, slug: payload?.slug, price } : null });
    }
    if (endpoint === '/api/giftwheel/inventory') return Promise.resolve({ inventory: st.inventory || [] });
    if (endpoint === '/api/giftwheel/sell') {
        const uids = payload?.uids || [];
        const inv = st.inventory || [];
        const sold = inv.filter(i => uids.includes(i.uid));
        const amount = sold.reduce((s, i) => s + i.price, 0);
        st.inventory = inv.filter(i => !uids.includes(i.uid));
        st.balance += amount; mockSave(st);
        return Promise.resolve({ status: 'success', amount: Math.round(amount * 100) / 100, new_balance: st.balance });
    }
    return Promise.resolve({ error: 'MOCK: unknown endpoint ' + endpoint });
}

export let userName = "Игрок";
export let userHandle = "@username";
export let userId = "83408";
let botUsername = "GiftChase_bot";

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

export async function syncBalance() {
    let data = await apiCall('/api/balance', null, 'GET');
    if (data && !data.error) {
        realScore = parseFloat(data.balance);
        demoScore = parseFloat(data.demo_balance);
        score = isDemoMode ? demoScore : realScore;
        updateBalanceUI();
    } else {
        console.error("Ошибка загрузки баланса:", data?.error);
    }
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

// ===== WINDOW.OPENSCREEN с поддержкой arena =====
window.openScreen = function(screenName) {
    document.querySelectorAll('.screen').forEach(el => el.classList.remove('active'));
    let target = document.getElementById('screen-' + screenName);
    if (target) target.classList.add('active');
    if (screenName === 'iceUpgrade') {
        import('./iceUpgrade.js').then(m => { if (m.drawUpgradeFrame) m.drawUpgradeFrame(); }).catch(e => console.log(e));
    }
    if (screenName === 'reis') {
        import('./reis.js').then(m => { if (m.resetReisVisuals) m.resetReisVisuals(); }).catch(e => console.log(e));
    }
    if (screenName === 'upgrade') {
        import('./upgrade.js').then(m => { if (m.resetUpgradeVisuals) m.resetUpgradeVisuals(); }).catch(e => console.log(e));
    }
    if (screenName === 'arena') {
        import('./arena.js').then(m => { if (m.initArenaOnOpen) m.initArenaOnOpen(); }).catch(e => console.log(e));
    }
};

// ===== WINDOW.OPENGAME с поддержкой arena =====
window.openGame = function(gameName) {
    window.openScreen(gameName);
    if (gameName === 'iceUpgrade') {
        import('./iceUpgrade.js').then(m => { if (m.drawUpgradeFrame) m.drawUpgradeFrame(); }).catch(e => console.log(e));
    } else if (gameName === 'escape') {
        import('./escape.js').then(m => { if (m.resetEscapeVisuals) m.resetEscapeVisuals(); }).catch(e => console.log(e));
    } else if (gameName === 'mines') {
        import('./mines.js').then(m => { if (m.initGrid) m.initGrid(); }).catch(e => console.log(e));
    } else if (gameName === 'reis') {
        import('./reis.js').then(m => { if (m.resetReisVisuals) m.resetReisVisuals(); }).catch(e => console.log(e));
    } else if (gameName === 'upgrade') {
        import('./upgrade.js').then(m => { if (m.resetUpgradeVisuals) m.resetUpgradeVisuals(); }).catch(e => console.log(e));
    } else if (gameName === 'arena') {
        import('./arena.js').then(m => { if (m.initArenaOnOpen) m.initArenaOnOpen(); }).catch(e => console.log(e));
    }
};

window.switchNav = function(screenName, btnElement) {
    window.openScreen(screenName);
    document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));
    if (btnElement) btnElement.classList.add('active');
};

window.shareRefLink = function() {
    let text = encodeURIComponent("Присоединяйся к Arcade Hub, играй в мини-игры и зарабатывай GRAM!");
    let shareUrl = `https://t.me/share/url?url=${encodeURIComponent(refLink)}&text=${text}`;
    if (tg && tg.openTelegramLink) tg.openTelegramLink(shareUrl);
    else { navigator.clipboard.writeText(refLink); showToast("Ссылка скопирована в буфер обмена!", true); }
};

window.claimRefRewards = function() {
    if (refEarned <= 0) { showToast("У вас пока нет доступных наград от рефералов!", false); return; }
    addScore(refEarned); refEarned = 0.0;
    const el = document.getElementById('refEarned'); if (el) el.innerText = "0.00";
    showToast("Награды успешно зачислены!", true);
    if (tg && tg.HapticFeedback) tg.HapticFeedback.notificationOccurred('success');
};

window.claimCashback = function() {
    if (cashbackAmount <= 0) { showToast("У вас нет доступного кешбека!", false); return; }
    addScore(cashbackAmount); cashbackAmount = 0.0;
    showToast("Кешбек успешно получен!", true);
    if (tg && tg.HapticFeedback) tg.HapticFeedback.notificationOccurred('success');
};

let soundEnabled = true;
window.toggleSound = function(checkbox) { soundEnabled = checkbox.checked; };

try { updateBalanceUI(); syncBalance(); } catch (e) { console.error("core.js init error:", e); }
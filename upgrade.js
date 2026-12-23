// --- START OF FILE upgrade.js ---
import { score, isDemoMode, updateBalance, showToast, apiCall, tg, showResult } from './core.js';

const $ = id => document.getElementById(id);
const CONFIG = { sellRate: 1, minChance: 0.005, maxChance: 0.95, minStake: 0.1, spinMs: 6200, turns: 6 };
const haptic = (k, t) => { try { tg?.HapticFeedback?.[k]?.(t); } catch (e) {} };

const IMG = s => "https://fragment.com/file/gifts/" + s + "/original.webp";
const IMG_FALLBACK = s => "https://fragment.com//file/gifts/" + s + "/thumb.webp";
const gimg = g => '<img src="' + IMG(g.slug) + '" alt="" loading="lazy" onerror="if(this.src.indexOf(\'thumb.webp\')<0){this.src=\'' + IMG_FALLBACK(g.slug) + '\'}else{this.replaceWith(Object.assign(document.createElement(\'span\'),{textContent:\'🎁\'}))}">';

let GIFTS = [];

const S = { stake: 1, target: null, spinning: false, last: null, balance: 0, inited: false };
const r2 = x => Math.round(x * 100) / 100, f2 = x => r2(x).toFixed(2);

function chanceOf(stake, price) { return Math.max(Math.round((stake / price) * 10000) / 10000, CONFIG.minChance); }
const inRange = (stake, g) => stake / g.price >= CONFIG.minChance && stake / g.price <= CONFIG.maxChance;
function giftColor(price) { return price < 10 ? "#8fa3b8" : price < 50 ? "#34f5a0" : price < 200 ? "#38bdf8" : price < 1000 ? "#a78bfa" : "#fbbf24"; }

let wheel, svg; const rot = (el, a) => el.setAttribute("transform", "rotate(" + a + " 160 160)");
const C = 2 * Math.PI * 146;

function buildTicks() {
    let h = ""; for (let i = 0; i < 72; i++) { const long = i % 6 === 0; h += '<line x1="160" y1="' + (long ? 26 : 28) + '" x2="160" y2="' + (long ? 36 : 33) + '" transform="rotate(' + i * 5 + ' 160 160)"' + (long ? ' stroke="rgba(255,255,255,.5)"' : '') + '/>'; }
    $("upg-ticks").innerHTML = h;
}
function drawZone(chance) { const z = $("upg-zone"), len = chance * C; z.setAttribute("stroke-dasharray", chance ? len + " " + (C - len) : "0 1000"); rot(z, 180 - chance * 180 - 90); }
function setPointer(a, speed) {
    rot($("upg-ptr"), a);
    const tl = Math.min(50, Math.max(0, speed * 5)), t = $("upg-trail");
    t.setAttribute("stroke-dasharray", (tl / 360 * C) + " " + C); rot(t, a - tl - 90);
}
function setCenter(g, cls) {
    const c = $("upg-center"); c.className = "center " + (cls || "");
    c.innerHTML = g ? '<div class="gimg">' + gimg(g) + '</div>' : '<div class="empty">Выберите цель</div>';
    $("upg-aura").setAttribute("fill", g ? g.color : "#8b5cf6");
}
let zt;
function resetView(instant) {
    clearTimeout(zt);
    wheel.style.transition = instant ? "none" : "transform .9s cubic-bezier(.2,.8,.2,1)";
    wheel.style.transform = "scale(1)"; svg.classList.remove("lost", "won");
    $("upg-stage").classList.remove("zoomed");
}
const smooth = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t), ease = t => 1 - Math.pow(1 - t, 4);

function animate(finalAngle) {
    const total = 360 * CONFIG.turns + finalAngle;
    const spinMs = CONFIG.spinMs / (window.upgFastMode ? 2.2 : 1);
    return new Promise(res => {
        const t0 = performance.now(); let prev = 0; wheel.style.transition = "none";
        (function f(now) {
            const k = Math.min(1, (now - t0) / spinMs), a = ease(k) * total;
            setPointer(a, a - prev); prev = a;
            if (k < 1) requestAnimationFrame(f); else { setPointer(finalAngle, 0); res(); }
        })(t0);
    });
}
function burst(color) {
    const cv = $("upg-fx"), r = cv.getBoundingClientRect(), d = window.devicePixelRatio || 1;
    cv.width = r.width * d; cv.height = r.height * d; const g = cv.getContext("2d"); g.scale(d, d);
    const cols = [color, "#34f5a0", "#fff", "#ec4899"], P = [];
    for (let i = 0; i < 90; i++) { const a = Math.random() * Math.PI * 2, v = 2 + Math.random() * 6; P.push({ x: r.width / 2, y: r.height / 2, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 2, s: 2 + Math.random() * 4, c: cols[i % 4], rot: Math.random() * 6 }); }
    const t0 = performance.now();
    (function f(now) { const t = (now - t0) / 1600; g.clearRect(0, 0, r.width, r.height);
        P.forEach(p => { p.x += p.vx; p.y += p.vy; p.vy += .18; p.rot += .1; g.globalAlpha = Math.max(0, 1 - t); g.fillStyle = p.c; g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.fillRect(-p.s / 2, -p.s / 2, p.s, p.s * 1.6); g.restore(); });
        if (t < 1) requestAnimationFrame(f); else g.clearRect(0, 0, r.width, r.height); })(t0);
}

function render() {
    if (S.target && !inRange(S.stake, S.target)) S.target = null;
    const t = S.target;
    if (!S.spinning && !S.last) {
        if (t) { const c = chanceOf(S.stake, t.price); drawZone(c); $("upg-chance").className = "chance"; $("upg-chance").textContent = (c * 100).toFixed(2) + "%"; $("upg-sub").innerHTML = '<b>' + t.name + '</b> · ' + t.price; }
        else { drawZone(0); $("upg-chance").className = "chance"; $("upg-chance").textContent = "—"; $("upg-sub").textContent = "Выберите ставку и цель"; }
        setCenter(t);
    }
    const b = $("upg-go"); let txt = "Апгрейд", dis = false;
    if (S.spinning) { txt = "Крутится…"; dis = true; }
    else if (!t) { txt = "Выберите цель"; dis = true; }
    else if (S.stake > S.balance + 1e-9) { txt = "Мало GRAM"; dis = true; }
    else if (S.stake < CONFIG.minStake) { txt = "Минимальная ставка " + CONFIG.minStake; dis = true; }
    b.textContent = txt; b.disabled = dis;
    $("upg-range").textContent = "от " + Math.ceil(S.stake / CONFIG.maxChance) + " до " + Math.floor(S.stake / CONFIG.minChance);
    $("upg-grid").innerHTML = GIFTS.map((x, i) => {
        const ok = inRange(S.stake, x) && !S.spinning;
        return '<button class="card' + (t === x ? " sel" : "") + '" style="--t:' + x.color + '" data-i="' + i + '"' + (ok ? "" : " disabled") + '><div class="gi">' + gimg(x) + '</div><div class="nm">' + x.name + '</div><div class="pr">' + x.price + '</div></button>';
    }).join("");
}

function setStake(v) {
    v = r2(Math.max(CONFIG.minStake, Math.min(v, Math.max(S.balance, CONFIG.minStake))));
    S.stake = v; $("upg-stake").value = f2(v); S.last = null; resetView(false); rot($("upg-ptr"), 0); rot($("upg-trail"), 0); render();
}

async function start() {
    const g = S.target; if (!g || S.spinning || S.stake > S.balance || !inRange(S.stake, g)) return;
    S.spinning = true; S.last = null; haptic("impactOccurred", "medium");
    resetView(true);
    const stake = S.stake;
    drawZone(chanceOf(stake, g.price)); setCenter(g);
    $("upg-chance").className = "chance"; $("upg-chance").textContent = (chanceOf(stake, g.price) * 100).toFixed(2) + "%";
    $("upg-sub").innerHTML = 'Ставка ' + f2(stake); render();
    rot($("upg-ptr"), 0);
    const res = await apiCall('/api/giftwheel/play', { stake, price: g.price, name: g.name, slug: g.slug, is_demo: isDemoMode });
    if (res && res.error) { S.spinning = false; showToast(res.error, false); render(); return; }
    updateBalance(res.new_balance); S.balance = res.new_balance;
    await animate(res.angle);
    S.spinning = false; S.last = res;
    if (res.win) {
        haptic("notificationOccurred", "success");
        svg.classList.add("won"); setCenter(g, "won"); burst(g.color);
        $("upg-chance").className = "chance win"; $("upg-chance").textContent = "Победа!";
        $("upg-sub").innerHTML = '<b>' + g.name + '</b> в инвентаре бота';
        showResult({
            win: true,
            bet: stake,
            mult: g.price / stake,
            payout: res.win_amount || res.payout || g.price * 0.9,
            name: g.name,
            gift: { img: IMG(g.slug) },
            sub: 'Подарок в инвентаре',
            btn1: 'Забрать',
            btn2: 'В инвентарь',
            onBtn2: () => { if (window.openScreen) window.openScreen('inventory'); }
        });
    } else {
        haptic("notificationOccurred", "error");
        svg.classList.add("lost"); setCenter(g, "lost");
        $("upg-chance").className = "chance lose"; $("upg-chance").textContent = "Мимо";
        $("upg-sub").innerHTML = 'Ставка ' + f2(stake) + ' сгорела';
        showResult({
            win: false,
            bet: stake,
            mult: 0,
            payout: 0,
            emoji: '💥',
            title: 'Проигрыш',
            btn1: 'Продолжить'
        });
    }
    if (S.stake > S.balance) S.stake = Math.max(CONFIG.minStake, r2(S.balance));
    $("upg-stake").value = f2(S.stake); render();
    zt = setTimeout(() => resetView(false), 1900);
}

async function loadPrices() {
    const res = await apiCall('/api/giftwheel/prices', null, 'GET');
    const prices = (res && res.prices) || [];
    if (prices.length) {
        GIFTS = prices.map(p => ({ name: p.name, slug: p.slug, price: p.price, color: giftColor(p.price) }));
    } else {
        GIFTS = [
            ["Big Year","bigyear",5],["Ice Cream","icecream",5],["Candy Cane","candycane",5],["Homemade Cake","homemadecake",6],
            ["Stellar Rocket","stellarrocket",6],["Lush Bouquet","lushbouquet",7],["Santa Hat","santahat",7],["Berry Box","berrybox",10],
            ["Hanging Star","hangingstar",11],["Crystal Ball","crystalball",14],["Flying Broom","flyingbroom",14],["Love Potion","lovepotion",16],
            ["Trapped Heart","trappedheart",18],["Sky Stilettos","skystilettos",20],["Cupid Charm","cupidcharm",25],["Khabib’s Papakha","khabibspapakha",27],
            ["Bling Binky","blingbinky",29],["Rare Bird","rarebird",30],["Electric Skull","electricskull",35],["Eternal Rose","eternalrose",35],
            ["Diamond Ring","diamondring",36],["Toy Bear","toybear",36],["Genie Lamp","genielamp",40],["Signet Ring","signetring",40],
            ["Voodoo Doll","voodoodoll",43],["Neko Helmet","nekohelmet",45],["Bonded Ring","bondedring",45],["Swiss Watch","swisswatch",65],
            ["Gem Signet","gemsignet",72],["Mini Oscar","minioscar",78],["Artisan Brick","artisanbrick",85],["Westside Sign","westsidesign",128],
            ["Loot Bag","lootbag",141],["Astral Shard","astralshard",147],["Mighty Arm","mightyarm",150],["Heroic Helmet","heroichelmet",199],
            ["Durov’s Glasses","durovsglasses",229],["Precious Peach","preciouspeach",290],["Scared Cat","scaredcat",299],["Durov’s Cap","durovscap",470],
            ["Resistance Dog","resistancedog",800],["Heart Locket","heartlocket",1444],["Intelligence Cup","intelligencecup",3099],
            ["Algorithm Cup","algorithmcup",3450],["Plush Pepe","plushpepe",7000]
        ].map(([name, slug, price]) => ({ name, slug, price, color: giftColor(price) }));
    }
}

export function resetUpgradeVisuals() {
    wheel = $("upg-wheel"); svg = $("upg-svg"); if (!wheel) return;
    S.balance = score; S.stake = Math.max(CONFIG.minStake, r2(Math.min(score || 1, 1)));
    $("upg-stake").value = f2(S.stake);
    buildTicks();
    const doRender = () => { resetView(true); rot($("upg-ptr"), 0); rot($("upg-trail"), 0); render(); };
    if (!S.inited) {
        loadPrices().then(() => { S.inited = true; doRender(); });
    } else {
        loadPrices().then(() => { doRender(); });
    }
}

window.upgSetStake = function(v) { if (!S.spinning) setStake(v); };
window.upgStep = function(d) { if (!S.spinning) setStake(S.stake + d); };
window.upgStart = start;
window.upgSelectGift = function(i) { if (S.spinning) return; S.target = GIFTS[i]; S.last = null; resetView(false); rot($("upg-ptr"), 0); rot($("upg-trail"), 0); render(); haptic("selectionChanged", undefined); };
window.upgStakeInput = function() { const v = parseFloat(String($("upg-stake").value).replace(",", ".")) || CONFIG.minStake; setStake(v); };
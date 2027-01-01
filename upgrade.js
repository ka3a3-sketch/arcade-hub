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
const ease = t => 1 - Math.pow(1 - t, 4);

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
    let res;
    try { res = await apiCall('/api/giftwheel/play', { stake, price: g.price, name: g.name, slug: g.slug, is_demo: isDemoMode }); } catch (e) { res = null; }
    if (!res || res.error) { S.spinning = false; showToast(res?.error || 'Нет связи с сервером', false); render(); return; }
    // баланс обновляем после сцены, чтобы он не выдавал результат заранее
    try {
        const played = await cutscene(g, chanceOf(stake, g.price), res).catch(e => (console.warn(e), false));
        if (!played) await animate(res.angle);
    } finally { updateBalance(res.new_balance); S.balance = res.new_balance; }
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
            gift: { img: IMG(g.slug), emoji: '🎁' },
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
    init3D();
    const doRender = () => { resetView(true); rot($("upg-ptr"), 0); rot($("upg-trail"), 0); render(); };
    if (!S.inited) { loadPrices().then(() => { S.inited = true; doRender(); }); }
    else { loadPrices().then(() => { doRender(); }); }
}

window.upgSetStake = function(v) { if (!S.spinning) setStake(v); };
window.upgStep = function(d) { if (!S.spinning) setStake(S.stake + d); };
window.upgStart = start;
window.upgSelectGift = function(i) { if (S.spinning) return; S.target = GIFTS[i]; S.last = null; resetView(false); rot($("upg-ptr"), 0); rot($("upg-trail"), 0); render(); haptic("selectionChanged", undefined); };
window.upgStakeInput = function() { const v = parseFloat(String($("upg-stake").value).replace(",", ".")) || CONFIG.minStake; setStake(v); };

/* ===================== 3D-СЦЕНА И КАТ-СЦЕНЫ ===================== */
const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';
let W = null, loading = null;

const CSS = `
#upg-stage{position:relative}
#upg-stage.has3d #upg-svg{opacity:0}
#upg-stage>canvas{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
#upg-grid .card{background:linear-gradient(160deg,color-mix(in srgb,var(--t) 24%,#141a33),#0c1022);border:1px solid color-mix(in srgb,var(--t) 40%,transparent);border-radius:18px;transition:transform .2s,box-shadow .2s}
#upg-grid .card.sel{transform:translateY(-4px) scale(1.04);box-shadow:0 0 0 2px var(--t),0 10px 26px color-mix(in srgb,var(--t) 55%,transparent)}
#upg-grid .card:disabled{opacity:.3;filter:grayscale(1)}
#upg-go:not(:disabled){background:linear-gradient(180deg,#ffe08a,#f5a524);color:#2a1700;box-shadow:0 5px 0 #a4650c,0 12px 30px #f5a52466}
#upg-go:not(:disabled):active{transform:translateY(4px);box-shadow:0 1px 0 #a4650c}
.cs{position:fixed;inset:0;z-index:99999;overflow:hidden;background:radial-gradient(circle at 50% 45%,#26215c,#070918 65%,#02030a);color:#fff;text-align:center;animation:csIn .35s}
.cs canvas{position:absolute;inset:0;width:100%;height:100%}
.cs::before,.cs::after{content:'';position:absolute;left:0;right:0;height:9%;background:#000;z-index:2;animation:csBar .6s}
.cs::before{top:0}.cs::after{bottom:0}
.cs p{position:absolute;left:16px;right:16px;bottom:13%;margin:0;font:800 30px/1.2 system-ui,sans-serif;text-shadow:0 0 24px currentColor}
.cs small{position:absolute;left:0;right:0;bottom:3%;z-index:3;opacity:.5;font:13px system-ui,sans-serif}
.cs img{position:absolute;width:min(48vw,230px);aspect-ratio:1;border-radius:28px;left:50%;top:45%;transform:translate(-50%,-50%) scale(0);filter:drop-shadow(0 0 34px #ffd76a)}
@keyframes csIn{from{opacity:0}}@keyframes csBar{from{height:0}}`;

function init3D() {
    if (loading) return loading;
    document.head.appendChild(Object.assign(document.createElement('style'), { textContent: CSS }));
    return loading = import(THREE_URL).then(build).catch(e => { console.warn('3D недоступно', e); loading = null; });
}

function build(T) {
    const renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    const scene = new T.Scene(), cam = new T.PerspectiveCamera(45, 1, .1, 100);
    const mat = (color, o = {}) => new T.MeshStandardMaterial({ color, metalness: .65, roughness: .28, ...o });
    const mesh = (geo, m, parent = scene, x = 0, y = 0, z = 0) => { const o = new T.Mesh(geo, m); o.position.set(x, y, z); parent.add(o); return o; };

    scene.add(new T.HemisphereLight(0xbfd4ff, 0x1a0f2e, 1.6));
    const sun = new T.DirectionalLight(0xffffff, 2.2); sun.position.set(3, 5, 6); scene.add(sun);
    const glow = new T.PointLight(0x8b5cf6, 30, 14); glow.position.set(0, 0, 2); scene.add(glow);

    // колесо
    const R = 2.6, wheel3 = new T.Group(); scene.add(wheel3);
    const gold = mat(0xf5b942, { metalness: .9 });
    mesh(new T.TorusGeometry(R, .2, 24, 128), mat(0x252b55), wheel3);
    mesh(new T.TorusGeometry(R + .28, .06, 12, 128), gold, wheel3);
    mesh(new T.TorusGeometry(R - .28, .04, 12, 128), gold, wheel3);
    const bulbs = [];
    for (let i = 0; i < 36; i++) { const a = i / 36 * Math.PI * 2; bulbs.push(mesh(new T.SphereGeometry(.055, 10, 10), mat(0xfff2c4, { emissive: 0xffc94d }), wheel3, Math.sin(a) * (R + .28), Math.cos(a) * (R + .28), .1)); }
    const zone = mesh(new T.BufferGeometry(), mat(0x34f5a0, { emissive: 0x16c77a, emissiveIntensity: .9 }), wheel3, 0, 0, .08);

    // стрелка-кристалл
    const ptr = new T.Group(); wheel3.add(ptr);
    const tip = mesh(new T.ConeGeometry(.24, .75, 6), mat(0xff4fa3, { emissive: 0x8a1450, flatShading: true }), ptr, 0, R + .5, .3); tip.rotation.z = Math.PI;
    mesh(new T.OctahedronGeometry(.17), gold, ptr, 0, R + .98, .3);
    const setA = deg => ptr.rotation.z = -deg * Math.PI / 180;

    // подарочная коробка
    const box = new T.Group(); scene.add(box);
    const paper = mat(0x7c4dff, { metalness: .3 }), ribbon = mat(0xffd76a, { metalness: .85 });
    const base = new T.Group(), lid = new T.Group(); box.add(base, lid);
    mesh(new T.BoxGeometry(1.5, 1.15, 1.5), paper, base);
    mesh(new T.BoxGeometry(.26, 1.17, 1.53), ribbon, base); mesh(new T.BoxGeometry(1.53, 1.17, .26), ribbon, base);
    lid.position.y = .72;
    mesh(new T.BoxGeometry(1.68, .32, 1.68), paper, lid);
    mesh(new T.BoxGeometry(.28, .34, 1.71), ribbon, lid); mesh(new T.BoxGeometry(1.71, .34, .28), ribbon, lid);
    [-1, 1].forEach(d => { const b = mesh(new T.TorusGeometry(.27, .09, 12, 32), ribbon, lid, d * .25, .36, 0); b.rotation.y = d * .5; b.rotation.z = -d * .45; });

    // пьедестал, звёзды, частицы
    mesh(new T.CylinderGeometry(2.2, 2.6, .4, 48), mat(0x1b2045), scene, 0, -3.55, -.3);
    mesh(new T.TorusGeometry(2.2, .05, 8, 96), gold, scene, 0, -3.34, -.3).rotation.x = Math.PI / 2;
    const pos = new Float32Array(900).map(() => (Math.random() - .5) * 30);
    const sg = new T.BufferGeometry(); sg.setAttribute('position', new T.BufferAttribute(pos, 3));
    const stars = new T.Points(sg, new T.PointsMaterial({ color: 0xaab8ff, size: .06 })); scene.add(stars);
    const shardGeo = new T.TetrahedronGeometry(.13);
    const shards = Array.from({ length: 110 }, () => { const o = mesh(shardGeo, mat(0xffffff)); o.visible = false; o.userData.v = new T.Vector3(); return o; });

    const host = () => renderer.domElement.parentElement;
    let last = performance.now();
    (function loop(now) {
        requestAnimationFrame(loop);
        const h = host(), dt = Math.min(.05, (now - last) / 1000); last = now;
        if (!h || !h.clientWidth) return;
        const w = h.clientWidth, hh = h.clientHeight, el = renderer.domElement;
        if (el.width !== Math.floor(w * renderer.getPixelRatio()) || el.height !== Math.floor(hh * renderer.getPixelRatio())) {
            renderer.setSize(w, hh, false); cam.aspect = w / hh; cam.updateProjectionMatrix();
        }
        stars.rotation.y += dt * .03;
        bulbs.forEach((b, i) => b.material.emissiveIntensity = .4 + Math.max(0, Math.sin(now / 180 - i * .7)) * 1.8);
        box.rotation.y += dt * .7;
        shards.forEach(p => { if (!p.visible) return; const v = p.userData.v; v.y -= 7 * dt; p.position.addScaledVector(v, dt); p.rotation.x += dt * 6; p.rotation.y += dt * 4; });
        if (!W.busy) {
            const c = S.target ? chanceOf(S.stake, S.target.price) : 0; W.arc(c);
            wheel3.rotation.y = Math.sin(now / 1400) * .12; box.visible = !S.target;
            cam.position.set(0, 0, 8 * Math.max(1, 1 / cam.aspect)); cam.lookAt(0, 0, 0);
            if (!S.last) setA(0);
        }
        renderer.render(scene, cam);
    })(last);

    let shown = -1;
    W = {
        T, renderer, cam, wheel3, box, lid, base, glow, shards, setA, busy: false,
        arc(c) {
            if (c === shown) return; shown = c; zone.geometry.dispose();
            zone.visible = c > 0; if (!c) return;
            const len = c * Math.PI * 2;
            zone.geometry = new T.TorusGeometry(R, .22, 20, 128, len); zone.rotation.z = -Math.PI / 2 - len / 2;
        }
    };
    const stage = $("upg-stage");
    if (stage) { stage.appendChild(renderer.domElement); stage.classList.add('has3d'); }
}

async function cutscene(g, chance, res) {
    await Promise.race([init3D(), new Promise(r => setTimeout(r, 4000))]);
    if (!W) return false;
    const { cam, wheel3, box, lid, base, glow, shards, setA, renderer } = W;
    const home = renderer.domElement.parentElement;
    const ui = document.createElement('div'); ui.className = 'cs';
    ui.innerHTML = '<p></p><small>Нажми, чтобы ускорить</small><img alt="">';
    const text = ui.querySelector('p'), img = ui.querySelector('img');
    img.onerror = () => { img.onerror = null; img.src = IMG_FALLBACK(g.slug); }; img.src = IMG(g.slug);
    let speed = window.upgFastMode ? 2.2 : 1;
    ui.onclick = () => speed = 5;
    ui.prepend(renderer.domElement); document.body.appendChild(ui);
    W.busy = true; W.arc(chance); setA(0); box.visible = true; lid.visible = base.visible = true;

    const play = (ms, fn) => new Promise(done => {
        let k = 0, prev = performance.now();
        requestAnimationFrame(function f(now) {
            k = Math.min(1, k + Math.max(0, now - prev) * speed / ms); prev = now; fn(k);
            k < 1 ? requestAnimationFrame(f) : done();
        });
    });
    const far = () => Math.max(1, .95 / cam.aspect);
    const view = (x, y, z) => { cam.position.set(x, y, z * far()); cam.lookAt(0, 0, 0); };
    const io = k => k * k * (3 - 2 * k);

    const coins = [];
    try {
        // показ цели
        text.textContent = 'Твоя цель: ' + g.name; box.visible = false;
        await play(1500, k => {
            view(0, 0, 10 - k * 2);
            const z = Math.min(1, k * 3) * (1 - io(Math.max(0, (k - .75) * 4)));
            img.style.transform = 'translate(-50%,-50%) scale(' + z + ') rotate(' + (1 - Math.min(1, k * 3)) * -25 + 'deg)';
        });
        box.visible = true;
        // ставка заряжает коробку
        const { T } = W, coinGeo = new T.CylinderGeometry(.22, .22, .07, 24);
        const coinMat = new T.MeshStandardMaterial({ color: 0xffd76a, metalness: .9, roughness: .25, emissive: 0x6b4300 });
        for (let i = 0; i < 28; i++) { const c = new T.Mesh(coinGeo, coinMat), a = i * 2.4; c.userData.from = new T.Vector3(Math.cos(a) * 6, Math.sin(a) * 6, 2); wheel3.parent.add(c); coins.push(c); }
        text.textContent = 'Ставка заряжает колесо';
        await play(1600, k => {
            view(0, -1, 9);
            coins.forEach((c, i) => {
                const t = Math.min(1, Math.max(0, k * 1.7 - i / 40));
                c.position.copy(c.userData.from).multiplyScalar(1 - io(t)); c.rotation.set(t * 9, t * 6 + i, 0); c.visible = t > 0 && t < 1;
            });
            glow.intensity = 30 + k * 90; box.scale.setScalar(1 + Math.sin(k * 40) * .08 * k);
        });
        box.scale.setScalar(1); glow.intensity = 30;
        // 1. пролёт камеры, коробка падает на арену
        text.textContent = g.name;
        await play(1700, k => {
            const e = io(k); view(7 * (1 - e), 3 * (1 - e) - 1, 15 - 6 * e);
            box.position.y = 6 * Math.pow(1 - Math.min(1, k * 1.5), 2);
            wheel3.rotation.y = (1 - e) * 1.6;
        });
        // 2. вращение с наездом и замедлением
        const total = 360 * CONFIG.turns + res.angle;
        let tick = 0;
        text.textContent = 'Шанс ' + (chance * 100).toFixed(2) + '%';
        await play(CONFIG.spinMs, k => {
            const a = ease(k) * total, near = io(Math.max(0, (k - .55) / .45));
            setA(a);
            view(Math.sin(k * Math.PI * 2) * 1.6 * (1 - near), -1 + near * .4, 9 - near * 1.4);
            box.scale.setScalar(1 + near * Math.sin(k * 90) * .05);
            if (Math.floor(a / 30) !== tick) { tick = Math.floor(a / 30); if (near) haptic('impactOccurred', 'light'); }
        });
        // момент истины: крупный план стрелки
        text.textContent = 'Момент истины…';
        const rad = res.angle * Math.PI / 180, px = Math.sin(rad) * 2.6, py = Math.cos(rad) * 2.6;
        await play(1400, k => {
            const e = io(Math.min(1, k * 1.8));
            cam.position.set(px * e * .9, -1 + (py + 1) * e * .9, (7.6 - 3.8 * e) * far()); cam.lookAt(px * e, py * e, 0);
            glow.intensity = 30 - 26 * e;
        });
        // 3. развязка
        const color = res.win ? [0xffd76a, 0x34f5a0, 0xffffff, 0xff4fa3] : [0xff3b4e, 0x7c4dff, 0x431020];
        shards.forEach((p, i) => {
            p.visible = true; p.position.set(0, .3, 0); p.material.color.setHex(color[i % color.length]);
            p.userData.v.set((Math.random() - .5) * 8, Math.random() * 7 - (res.win ? 0 : 3), (Math.random() - .5) * 6);
        });
        glow.color.setHex(res.win ? 0xffd76a : 0xff2244);
        haptic('notificationOccurred', res.win ? 'success' : 'error');
        if (!res.win) base.visible = lid.visible = false;
        text.textContent = res.win ? g.name + ' твой!' : 'Мимо';
        text.style.color = res.win ? '#ffd76a' : '#ff5c6c';
        let wave = 0;
        await play(res.win ? 4200 : 2800, k => {
            // салют при победе
            if (res.win && k > (wave + 1) * .25 && wave < 3) {
                wave++; const x = (wave - 2) * 1.8;
                shards.forEach(p => { p.position.set(x, 1.5, 0); p.userData.v.set((Math.random() - .5) * 6, Math.random() * 6 - 1, (Math.random() - .5) * 6); });
                haptic('impactOccurred', 'heavy');
            }
            if (!res.win) {
                img.style.filter = 'grayscale(1) brightness(.6)';
                img.style.transform = 'translate(-50%,' + (-50 + k * k * 260) + '%) scale(' + (1 - k * .4) + ') rotate(' + k * 50 + 'deg)';
            }
            const e = io(Math.min(1, k * 2));
            const shake = res.win ? 0 : Math.sin(k * 80) * .35 * Math.max(0, 1 - k * 2.5);
            view(shake + (res.win ? Math.sin(k * Math.PI * 2) * 2.2 : 0), -.6 + e * .6, 7.6 - (res.win ? e * .6 : -e));
            glow.intensity = 30 + 120 * Math.max(0, 1 - k * 1.4);
            if (res.win) {
                lid.position.set(e * 1.6, .72 + e * 3.2, 0); lid.rotation.z = -e * 2.4;
                img.style.transform = 'translate(-50%,' + (-50 - Math.sin(k * 9) * 3) + '%) scale(' + e * (1 + .25 * Math.sin(e * Math.PI)) + ')';
            }
        });
    } finally {
        coins.forEach(c => c.removeFromParent());
        ui.remove(); home?.appendChild(renderer.domElement);
        lid.position.set(0, .72, 0); lid.rotation.set(0, 0, 0); lid.visible = base.visible = true;
        box.position.y = 0; box.scale.setScalar(1);
        glow.color.setHex(0x8b5cf6); glow.intensity = 30;
        shards.forEach(p => p.visible = false);
        setA(res.angle); W.busy = false;
    }
    return true;
}

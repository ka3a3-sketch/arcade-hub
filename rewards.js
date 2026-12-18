// rewards.js — реферальная система + ежедневный бонус (карточка в профиле)
import * as core from './core.js';

function escapeHtml(str) {
    if (!str) return '';
    return String(str).replace(/[&<>"']/g, c => (
        { '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]
    ));
}

// ===== РЕФЕРАЛЬНАЯ СИСТЕМА =====
export async function renderRefCard() {
    const data = await core.apiCall('/api/ref/info', {});
    if (!data || data.error) return;

    const refCountEl = document.getElementById('refCount');
    const refBalanceEl = document.getElementById('refBalance');
    const refTotalEl = document.getElementById('refTotalEarned');
    const wagerInfoEl = document.getElementById('refWagerInfo');
    const claimBtn = document.getElementById('refClaimBtn');
    const listBox = document.getElementById('refListBox');

    if (refCountEl) refCountEl.innerText = data.ref_count || 0;
    if (refBalanceEl) refBalanceEl.innerText = (data.ref_balance || 0).toFixed(2);
    if (refTotalEl) refTotalEl.innerText = (data.total_earned || 0).toFixed(2);

    if (wagerInfoEl) {
        if (data.wager_needed > 0) {
            wagerInfoEl.innerText = `⚠️ Отыграйте ${data.wager_needed.toFixed(2)} GRAM перед выводом реф-наград`;
            wagerInfoEl.style.display = 'block';
        } else {
            wagerInfoEl.style.display = 'none';
        }
    }

    if (claimBtn) {
        if (data.can_claim) {
            claimBtn.innerText = `Забрать ${data.ref_balance.toFixed(2)} GRAM`;
            claimBtn.disabled = false;
            claimBtn.style.opacity = '1';
        } else {
            const need = (data.min_claim || 3) - (data.ref_balance || 0);
            claimBtn.innerText = `Ещё ${need.toFixed(2)} GRAM до вывода (мин ${data.min_claim})`;
            claimBtn.disabled = true;
            claimBtn.style.opacity = '0.5';
        }
    }

    if (listBox) {
        const refs = data.referrals || [];
        if (refs.length === 0) {
            listBox.innerHTML = '<div style="text-align:center; color:#5A6070; font-size:12px; padding:8px;">Пока никого не пригласили</div>';
        } else {
            listBox.innerHTML = refs.map(r => renderReferralRow(r)).join('');
        }
    }
}

function renderReferralRow(ref) {
    let avatarHtml;
    if (ref.photo_url) {
        avatarHtml = `<div style="width:32px; height:32px; border-radius:50%; background-image:url(${escapeHtml(ref.photo_url)}); background-size:cover; background-position:center; flex-shrink:0; border:1px solid rgba(255,255,255,.08);"></div>`;
    } else {
        const initial = (ref.first_name || "U").substring(0, 1).toUpperCase();
        avatarHtml = `<div style="width:32px; height:32px; border-radius:50%; background:#7B61FF; display:flex; align-items:center; justify-content:center; color:#fff; font-weight:600; font-size:13px; flex-shrink:0;">${initial}</div>`;
    }
    const name = ref.first_name || `ID ${ref.user_id}`;
    const earned = parseFloat(ref.earned || 0).toFixed(2);
    return `<div style="display:flex; align-items:center; gap:10px; padding:8px 10px; background:rgba(255,255,255,.02); border:1px solid rgba(255,255,255,.05); border-radius:10px; margin-bottom:6px;">
        ${avatarHtml}
        <div style="flex:1; min-width:0;">
            <div style="font-weight:600; font-size:13px; color:#fff; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(name)}</div>
            <div style="font-size:11px; color:#8E9299;">ID: ${ref.user_id}</div>
        </div>
        <div style="font-weight:600; font-size:12px; color:#10B981; flex-shrink:0;">+${earned}</div>
    </div>`;
}

window.claimRefRewardsNew = async function() {
    const data = await core.apiCall('/api/ref/claim', {});
    if (data && data.error) { core.showToast(data.error, false); return; }
    core.showToast(data.message || `Зачислено ${data.amount} GRAM`, true);
    await core.syncBalance();
    renderRefCard();
};

// ===== ЕЖЕДНЕВНЫЙ БОНУС (карточка в профиле) =====
export async function renderDailyCard() {
    const data = await core.apiCall('/api/daily/info', {});
    if (!data || data.error) return;

    const container = document.getElementById('dailyCard');
    if (!container) return;

    const amount = data.amount || 0.05;
    const qualified = !!data.qualified;
    const already = !!data.already_claimed;
    const monthly = data.monthly_deposit || 0;
    const minMonthly = data.min_monthly_deposit || 1.5;

    let btnHtml;
    if (already) {
        btnHtml = `<button disabled style="width:100%; padding:12px; border:none; border-radius:12px; background:rgba(255,255,255,.04); color:#5A6070; font-weight:700; font-size:13px; font-family:inherit;">✅ Сегодня уже получено</button>`;
    } else {
        btnHtml = `<button id="dailyClaimBtn" onclick="claimDailyBonusCard()" style="width:100%; padding:12px; border:none; border-radius:12px; background:linear-gradient(135deg,#10B981,#059669); color:#fff; font-weight:800; font-size:13px; font-family:inherit; cursor:pointer; box-shadow:0 6px 18px rgba(16,185,129,.3);">Забрать +${amount} GRAM</button>`;
    }

    let hintHtml = '';
    if (!qualified && !already) {
        const need = Math.max(0, minMonthly - monthly);
        hintHtml = `<div style="font-size:11px; color:#fbbf24; margin-bottom:10px; padding:8px 10px; background:rgba(251,191,36,.08); border-radius:8px; text-align:center;">
            ⚠️ Нужно пополнить от ${minMonthly} GRAM за 30 дней<br>Осталось: <b>${need.toFixed(2)} GRAM</b>
        </div>`;
    }

    container.innerHTML = `
        <div style="display:flex; align-items:center; gap:12px; margin-bottom:12px;">
            <div style="font-size:36px;">🎁</div>
            <div style="flex:1;">
                <div style="font-size:15px; font-weight:700; color:#fff;">Ежедневный бонус</div>
                <div style="font-size:12px; color:#8E9299;">${already ? 'Возвращайтесь завтра' : 'Раз в день · 00:00 МСК'}</div>
            </div>
            <div style="font-size:22px; font-weight:800; color:#10B981;">+${amount}</div>
        </div>
        ${hintHtml}
        ${btnHtml}
    `;
}

window.claimDailyBonusCard = async function() {
    const data = await core.apiCall('/api/daily/claim', {});
    if (data && data.error) {
        core.showToast(data.error, false);
        renderDailyCard();
        return;
    }
    core.showToast(`+${data.amount} GRAM получено!`, true);
    await core.syncBalance();
    renderDailyCard();
};

// Старое — оставляем для совместимости (если где-то вызывается)
export async function checkDailyBonus() {
    // больше не показываем модалку при входе — показываем в профиле
}
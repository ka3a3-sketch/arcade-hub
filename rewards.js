// rewards.js — реферальная система + ежедневный бонус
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

// ===== ЕЖЕДНЕВНЫЙ БОНУС =====
let dailyShownThisSession = false;

export async function checkDailyBonus() {
    console.log('[DAILY] checkDailyBonus called, shownThisSession =', dailyShownThisSession);
    if (dailyShownThisSession) {
        console.log('[DAILY] уже показано в этой сессии — выходим');
        return;
    }
    const data = await core.apiCall('/api/daily/info', {});
    console.log('[DAILY] /api/daily/info response:', data);
    if (!data || data.error) {
        console.log('[DAILY] ошибка запроса:', data && data.error);
        return;
    }
    if (data.already_claimed) {
        console.log('[DAILY] уже забирал сегодня (already_claimed=true) — модалка не показывается');
        return;
    }
    dailyShownThisSession = true;
    console.log('[DAILY] показываем модалку. qualified =', data.qualified, 'monthly =', data.monthly_deposit);
    showDailyModal(data.amount || 0.05, !!data.qualified, data.monthly_deposit || 0, data.min_monthly_deposit || 1.5);
}

function showDailyModal(amount, qualified, monthlyDeposit, minMonthlyDeposit) {
    console.log('[DAILY] showDailyModal called');
    const modal = document.getElementById('dailyModal');
    if (!modal) {
        console.log('[DAILY] #dailyModal НЕ НАЙДЕН В DOM!');
        return;
    }
    const amountEl = document.getElementById('dailyAmount');
    if (amountEl) amountEl.innerText = `+${amount} GRAM`;

    let hintEl = document.getElementById('dailyHint');
    if (!hintEl) {
        hintEl = document.createElement('div');
        hintEl.id = 'dailyHint';
        hintEl.style.cssText = 'font-size:12px; color:#fbbf24; margin:-10px 0 16px 0; line-height:1.4; padding:8px 10px; background:rgba(251,191,36,0.08); border-radius:8px; display:none;';
        if (amountEl && amountEl.parentNode) {
            amountEl.parentNode.insertBefore(hintEl, amountEl.nextSibling);
        } else {
            modal.appendChild(hintEl);
        }
    }

    if (!qualified) {
        const need = Math.max(0, minMonthlyDeposit - monthlyDeposit);
        hintEl.innerHTML = `⚠️ Нужно пополнить от <b>${minMonthlyDeposit} GRAM</b> за последние 30 дней<br>Осталось: <b>${need.toFixed(2)} GRAM</b>`;
        hintEl.style.display = 'block';
    } else {
        hintEl.style.display = 'none';
    }

    modal.style.display = 'flex';
    console.log('[DAILY] modal.style.display = flex set');
}

window.closeDailyModal = function() {
    const modal = document.getElementById('dailyModal');
    if (modal) modal.style.display = 'none';
};

window.claimDailyBonus = async function() {
    const data = await core.apiCall('/api/daily/claim', {});
    if (data && data.error) {
        core.showToast(data.error, false);
        window.closeDailyModal();
        return;
    }
    core.showToast(`+${data.amount} GRAM получено!`, true);
    window.closeDailyModal();
    await core.syncBalance();
};

export function resetDailyForSession() {
    dailyShownThisSession = false;
}
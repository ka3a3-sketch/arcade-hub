// rewards.js — реферальная система + ежедневный бонус
import * as core from './core.js';

function escapeHtml(str) {
    if (!str) return '';
    return String(str).replace(/[&<>"']/g, c => (
        { '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]
    ));
}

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
            listBox.innerHTML = '<div style="text-align:center; color:var(--txt-dim); font-size:12px; padding:8px;">Пока никого не пригласили</div>';
        } else {
            listBox.innerHTML = refs.map(r => renderReferralRow(r)).join('');
        }
    }
}

function renderReferralRow(ref) {
    let avatarStyle = '';
    let initials = (ref.first_name || 'U').substring(0, 1).toUpperCase();
    if (ref.photo_url) {
        avatarStyle = `background-image:url(${escapeHtml(ref.photo_url)});`;
        initials = '';
    }
    const name = ref.first_name || `ID ${ref.user_id}`;
    const earned = parseFloat(ref.earned || 0).toFixed(2);
    return `<div class="ref-row">
        <div class="ref-row-avatar" style="${avatarStyle}">${initials}</div>
        <div style="flex:1;min-width:0;">
            <div class="ref-row-name">${escapeHtml(name)}</div>
            <div class="ref-row-id">ID: ${ref.user_id}</div>
        </div>
        <div class="ref-row-earned">+${earned}</div>
    </div>`;
}

window.claimRefRewardsNew = async function() {
    const data = await core.apiCall('/api/ref/claim', {});
    if (data && data.error) { core.showToast(data.error, false); return; }
    core.showToast(data.message || `Зачислено ${data.amount} GRAM`, true);
    await core.syncBalance();
    renderRefCard();
};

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
        btnHtml = `<button class="daily-claim-btn" disabled>✅ Сегодня уже получено</button>`;
    } else {
        btnHtml = `<button class="daily-claim-btn" onclick="claimDailyBonusCard()">Забрать +${amount} GRAM</button>`;
    }

    let hintHtml = '';
    if (!qualified && !already) {
        const need = Math.max(0, minMonthly - monthly);
        hintHtml = `<div class="daily-hint">⚠️ Нужно пополнить от ${minMonthly} GRAM за 30 дней<br>Осталось: <b>${need.toFixed(2)} GRAM</b></div>`;
    }

    container.innerHTML = `
        <div class="daily-head">
            <div class="daily-icon">🎁</div>
            <div>
                <div class="daily-title">Ежедневный бонус</div>
                <div class="daily-sub">${already ? 'Возвращайтесь завтра' : 'Раз в день · 00:00 МСК'}</div>
            </div>
            <div class="daily-amount">+${amount}</div>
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

export async function checkDailyBonus() {}
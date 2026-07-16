'use client';

import { useTranslations } from 'next-intl';

import { CoinList } from '@/launch/hooks/globalVars';
import { checkboxBase } from '@/launch/components/inputStyles';
import { writeBoolPref, USE_PERMIT_KEY } from '@/launch/lib/uiPrefs';
import { cn } from '@/lib/cn';

// Shared "use permit" toggle. Lets the payer choose EIP-2612 permit (no separate
// approve tx) vs a plain ERC20 approve. Bound to `payCoin.isPermit`:
//   checked   → isPermit=true  → payExecute takes the *WithSign (permit) path
//   unchecked → isPermit=false → payExecute does increaseAllowance + a plain transfer
//
// Visibility is gated on the COIN'S capability (CoinList[name].isPermit), NOT on the
// current toggle value — otherwise unchecking would hide the control and you could never
// re-enable permit (the bug in the old inline PayCoin toggle). Both GLC and USDC are
// permit-capable, so the toggle shows for any selected pay coin.
//
// Reuses the existing Lottery.buyTicket.pay.usePermit i18n string across all pages
// (lottery buy / scratchcard issue+buy) so copy stays consistent in all 7 locales.
export default function PermitToggle({ payCoin, setPayCoin, className }) {
    const t = useTranslations('Lottery.buyTicket.pay');
    if (!payCoin?.name || !CoinList[payCoin.name]?.isPermit) return null;
    return (
        <label
            className={cn(
                'inline-flex items-center gap-2 cursor-pointer text-sm text-fg-secondary select-none',
                className,
            )}
        >
            <input
                type="checkbox"
                checked={payCoin?.isPermit ?? false}
                onChange={(e) => {
                    // Persist the choice so every PayCoin site (and next visit) opens with it.
                    // Read back by PayCoin.changeCoin to seed isPermit on coin select.
                    writeBoolPref(USE_PERMIT_KEY, e.target.checked);
                    setPayCoin({ ...payCoin, isPermit: e.target.checked });
                }}
                className={checkboxBase}
            />
            <span>{t('usePermit')}</span>
        </label>
    );
}

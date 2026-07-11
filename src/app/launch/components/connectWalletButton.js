'use client';

import { useTranslations } from 'next-intl'
import { ConnectButton } from '@rainbow-me/rainbowkit';

import ConnectWalletCta from './connectWalletCta'
import useHydratedIsConnected from '@/launch/hooks/useHydratedIsConnected'

// 未连接：复用站点自有定制按钮 <ConnectWalletCta>（与购买页内的连接 CTA 同一 Button(primary) 观感，
//   仅收成 sm、不占满宽），使 header 连接按钮与页内连接按钮风格拉齐。
// 已连接：沿用 RainbowKit 官方 ConnectButton —— chain 段（切链 modal）+ account 段（头像 + 地址，
//   e2e connect helper 依赖桌面地址 chip 判定）。.rk-connect 把官方按钮压到 secondary/sm 观感，
//   作用域限定此 div，不波及 body 上的 RainbowKit 弹窗。
//
// isConnected 用 useHydratedIsConnected（mounted 门控）而非裸 useAccount —— 否则 server 出
// 「未连接」分支、client 首帧 wagmi 从 localStorage 恢复连接出「已连接」分支，DOM 不一致 →
// React "Hydration failed"（详见该 hook）。
export default function ConnectWalletButton() {

    const t = useTranslations('Common');
    const isConnected = useHydratedIsConnected();

    if (!isConnected) {
        return <ConnectWalletCta size="sm" fullWidth={false} iconSize={15} />;
    }

    return (
        <div className="rk-connect">
            <ConnectButton
                accountStatus={{ largeScreen: 'full', smallScreen: 'avatar' }}
                chainStatus={{ largeScreen: 'full', smallScreen: 'icon' }}
                showBalance={false}
                label={t('connectWallet')}
            />
        </div>
    )
}

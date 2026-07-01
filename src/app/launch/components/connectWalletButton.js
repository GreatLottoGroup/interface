'use client';

import { useTranslations } from 'next-intl'
import { ConnectButton } from '@rainbow-me/rainbowkit';

// 直接用 RainbowKit 官方 ConnectButton，一次满足两件事：
//  - chain 段 = 官方链切换入口（icon + 名 + openChainModal 切链 modal）
//  - account 段 = 自带 RainbowKit 默认渐变头像（无 ENS 也有图）+ 地址
// 放弃自有 Button 样式（换官方按钮外观，颜色已被 greatLottoTheme token 对齐）。
// accountStatus/chainStatus 用响应式对象：桌面显示全（头像+地址 / icon+名），窄屏收成头像 / icon 省空间。
// 桌面保留地址文字，使 e2e connect helper 的地址 chip 判定仍有效。
export default function ConnectWalletButton() {

    const t = useTranslations('Common');

    // .rk-connect 包裹：把 header 钱包按钮的 CSS 覆盖（globals.css）限定在这里，不波及
    // RainbowKit 弹窗（弹窗 portal 挂到 body，在此 div 之外）。样式向自有 Button(secondary/sm) 拉齐。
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

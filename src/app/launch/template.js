'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useAccount } from 'wagmi'
import { useTranslations } from 'next-intl'

import Header from "@/components/header"
import Footer from "./components/footer"
import BottomNav from "./components/bottomNav";
import TransactionBar from './components/transactionBar'
import ConnectWalletButton from './components/connectWalletButton'

import { isOwner } from '@/launch/hooks/globalVars'

import { useTransactions } from "./hooks/transactions";
import { SetTransactionContext } from './hooks/transactionsContext';

import { GlobalToast, useGlobalToast } from './hooks/globalToast'
import { SetGlobalToastContext } from './hooks/globalToastContext'

// 双产品 + 共享区导航。`name` 对应 /launch 下一级 route segment，
// `Header` 使用 useSelectedLayoutSegment() 匹配它来高亮当前项。
const productNav = [
    { key: 'lottery',     name: 'lottery',     href: '/launch/lottery/buy-ticket' },
    { key: 'scratchcard', name: 'scratchcard', href: '/launch/scratchcard/buy-card' },
];
const sharedNav = [
    { key: 'mine',     name: 'mine',     href: '/launch/mine' },
    { key: 'channel',  name: 'channel',  href: '/launch/channel' },
];
// 金库入口暂时仅管理员可见（随 ownerNav 一同追加），与 management 同级门控。
const vaultNav = { key: 'vault', name: 'vault', href: '/launch/vault' };
const ownerNav = { key: 'management', name: 'management', href: '/launch/management/benefit-vault' };

const baseNavList = [...productNav, ...sharedNav];

// Routes that stay browsable WITHOUT a connected wallet. The buy flows render their own
// in-page "connect wallet" CTA in place of the payment area (see connectWalletCta), so a
// visitor can view prize pools / the card catalog / a card's odds before connecting.
// Every other /launch route still hard-gates on connection (centered connect button).
const publicPaths = [
    '/launch/lottery/buy-ticket',   // 购买彩票
    '/launch/scratchcard/buy-card', // 浏览/购买刮刮卡（列表）
    '/launch/scratchcard/card',     // 单张刮刮卡详情（购买）
];

export default function Template({ children }) {

    const t = useTranslations('Nav');

    const [connectedStatus, setConnectedStatus] = useState(false);
    const [navList, setNavList] = useState(baseNavList);

    const { isConnected, address: accountAddress } = useAccount();

    // trailingSlash:true 下浏览器 URL 带尾斜杠；usePathname 的返回口径按需归一，去尾斜杠再匹配。
    const pathname = usePathname();
    const normalizedPath = (pathname || '').replace(/\/+$/, '');
    const isPublicPage = publicPaths.some(
        (p) => normalizedPath === p || normalizedPath.startsWith(p + '/'),
    );

    const { transactions, setTransaction, checkTransactions, hasPendingTrans, delTransaction } = useTransactions();
    const { globalToast, setGlobalToast } = useGlobalToast();

    useEffect(() => {
        setConnectedStatus(isConnected);
        if (isConnected && isOwner(accountAddress)) {
            setNavList([...baseNavList, vaultNav, ownerNav])
        } else {
            setNavList([...baseNavList])
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isConnected, accountAddress])

    const localizedNavList = navList.map((item) => ({ ...item, title: t(item.key) }));

    const walletReady = connectedStatus && accountAddress;

    // Render full page content when the wallet is connected OR the route is a public buy page
    // (browsable while disconnected). Toast/transaction context providers are always present so
    // the buy pages' in-page CTAs work; the TransactionBar chip only shows once connected.
    if (walletReady || isPublicPage) {
        return (
            <SetTransactionContext.Provider value={setTransaction}>
                <SetGlobalToastContext.Provider value={setGlobalToast}>
                    <Header navList={localizedNavList}>
                        <ConnectWalletButton />
                        {walletReady && (
                            <TransactionBar
                                transactions={transactions}
                                checkTransactions={checkTransactions}
                                hasPendingTrans={hasPendingTrans}
                                delTransaction={delTransaction}
                            />
                        )}
                    </Header>
                    <BottomNav />
                    <main className="mx-auto max-w-7xl px-4 md:px-8">{children}</main>
                    <GlobalToast globalToast={globalToast} setGlobalToast={setGlobalToast} />
                    <Footer />
                </SetGlobalToastContext.Provider>
            </SetTransactionContext.Provider>
        )
    }

    return (
        <>
            <Header navList={localizedNavList}>
                <ConnectWalletButton />
            </Header>
            <BottomNav />
            <main className="mx-auto max-w-7xl px-4 md:px-8 grid place-items-center min-h-[60vh]">
                <ConnectWalletButton />
            </main>
            <Footer />
        </>
    )
}

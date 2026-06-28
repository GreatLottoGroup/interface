'use client';

import { useEffect, useState } from 'react';
import { useAccount } from 'wagmi'
import { useTranslations } from 'next-intl'

import Header from "@/components/header"
import Footer from "./components/footer"
import BottomNav from "./components/bottomNav";
import TransactionBar from './components/transactionBar'
import ConnectKitButtonCustom from './components/connectKitButtonCustom'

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

export default function Template({ children }) {

    const t = useTranslations('Nav');

    const [connectedStatus, setConnectedStatus] = useState(false);
    const [navList, setNavList] = useState(baseNavList);

    const { isConnected, address: accountAddress } = useAccount();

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

    if (connectedStatus && accountAddress) {
        return (
            <SetTransactionContext.Provider value={setTransaction}>
                <SetGlobalToastContext.Provider value={setGlobalToast}>
                    <Header navList={localizedNavList}>
                        <ConnectKitButtonCustom />
                        <TransactionBar
                            transactions={transactions}
                            checkTransactions={checkTransactions}
                            hasPendingTrans={hasPendingTrans}
                            delTransaction={delTransaction}
                        />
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
                <ConnectKitButtonCustom />
            </Header>
            <BottomNav />
            <main className="mx-auto max-w-7xl px-4 md:px-8 grid place-items-center min-h-[60vh]">
                <ConnectKitButtonCustom />
            </main>
            <Footer />
        </>
    )
}

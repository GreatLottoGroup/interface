'use client';

import { useEffect, useState } from 'react';
import { useAccount } from 'wagmi'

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

const _navList = [
    { title: 'Issue',        name: 'issue',      href: '/launch/issue' },
    { title: 'Explore',      name: 'explore',    href: '/launch/explore' },
    { title: 'Mine',         name: 'mine',       href: '/launch/mine' },
    { title: 'Draw',         name: 'draw',       href: '/launch/draw' },
    { title: 'Investment',   name: 'investment', href: '/launch/investment' },
    { title: 'DAO',          name: 'dao',        href: '/launch/dao' },
    { title: 'SalesChannel', name: 'channel',    href: '/launch/channel' },
];
const ownerNav = { title: 'Management', name: 'management', href: '/launch/management' };

export default function Template({ children }) {

    const [connectedStatus, setConnectedStatus] = useState(false);
    const [navList, setNavList] = useState(_navList);

    const { isConnected, address: accountAddress } = useAccount();

    const { transactions, setTransaction, checkTransactions, hasPendingTrans, delTransaction } = useTransactions();
    const { globalToast, setGlobalToast } = useGlobalToast();

    useEffect(() => {
        setConnectedStatus(isConnected);
        if (isConnected && isOwner(accountAddress)) {
            setNavList([..._navList, ownerNav])
        } else {
            setNavList([..._navList])
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isConnected, accountAddress])

    if (connectedStatus && accountAddress) {
        return (
            <SetTransactionContext.Provider value={setTransaction}>
                <SetGlobalToastContext.Provider value={setGlobalToast}>
                    <Header navList={navList}>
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
            <Header navList={navList}>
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

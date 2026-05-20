'use client';

import { useContext } from 'react';

import { WagmiProvider, createConfig } from 'wagmi'
import { mainnet, holesky, sepolia, hardhat } from 'wagmi/chains'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { getDefaultConfig, ConnectKitProvider  } from 'connectkit';

import Image from 'next/image'
import { blo } from "blo";

import { LocaleContext } from '@/hooks/localeContext'
 
hardhat.name = "Localhost 8545";

holesky.rpcUrls.default.http = [
    'https://eth-holesky.g.alchemy.com/v2/' + process.env.NEXT_PUBLIC_ALCHEMY_API_KEY,
    //'https://holesky.infura.io/v3/' + process.env.NEXT_PUBLIC_INFURA_API_KEY,
];
sepolia.rpcUrls.default.http = [
    'https://eth-sepolia.g.alchemy.com/v2/' + process.env.NEXT_PUBLIC_ALCHEMY_API_KEY,
    //'https://sepolia.infura.io/v3/' + process.env.NEXT_PUBLIC_INFURA_API_KEY,
];
mainnet.rpcUrls.default.http = [
    'https://eth-mainnet.g.alchemy.com/v2/' + process.env.NEXT_PUBLIC_ALCHEMY_API_KEY,
    //'https://mainnet.infura.io/v3/' + process.env.NEXT_PUBLIC_INFURA_API_KEY,
];

const cnf = getDefaultConfig({
    appName: 'GreatLotto',
    infuraId: process.env.NEXT_PUBLIC_INFURA_ID,
    alchemyId:  process.env.NEXT_PUBLIC_ALCHEMY_ID,
    chains: [
        //holesky, 
        //sepolia,
        hardhat, 
        //mainnet
    ],
    walletConnectProjectId: process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID,
})

const config = createConfig(cnf)

const queryClient = new QueryClient()

const MyAvatar = ({ address, ensImage, ensName, size, radius }) => {
    return (
        <Image src={ensImage || blo(address)} alt={ensName || address} style={{
            overflow: "hidden",
            borderRadius: radius,
        }} width={size} height={size} />
    )
}

const connectKitLanguage = {
    en: 'en-US',
    fr: 'fr-FR',
    es: 'es-ES',
    pt: 'pt-BR',
    ja: 'ja-JP',
    'zh-CN': 'zh-CN',
    'zh-HK': 'zh-CN',
}

const ckCustomTheme = {
    '--ck-body-background':           'var(--bg-elevated)',
    '--ck-body-background-secondary': 'var(--bg-base)',
    '--ck-body-color':                'var(--text-primary)',
    '--ck-body-color-muted':          'var(--text-secondary)',
    '--ck-primary-button-background': 'var(--bg-overlay)',
    '--ck-primary-button-color':      'var(--text-primary)',
    '--ck-primary-button-hover-background': 'rgba(0, 229, 255, 0.08)',
    '--ck-secondary-button-background': 'var(--bg-overlay)',
    '--ck-secondary-button-color':      'var(--text-primary)',
    '--ck-focus-color':               'var(--accent-cyan)',
    '--ck-border-radius':             'var(--radius-md)',
}

export default function AppLayout({ children }) {

    const locale = useContext(LocaleContext)

  return (
    <WagmiProvider config={config}>
        <QueryClientProvider client={queryClient}>
            <ConnectKitProvider mode="dark" customTheme={ckCustomTheme} options={{
                customAvatar: MyAvatar,
                language: connectKitLanguage[locale]
            }}
            >
                { children }
            </ConnectKitProvider>
        </QueryClientProvider>
    </WagmiProvider>
  )
}
